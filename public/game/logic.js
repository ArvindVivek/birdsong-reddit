/* Birdsong: the rules, the day's tune, the shape dots and the stand-in flock.
 * Rules only: no page, no clock, no dice that are not seeded.
 * A tune is five wires, one for each column, left to right. Wire 0 is the lowest.
 */
var BirdsongLogic = (function () {
  'use strict';

  // ---------------------------------------------------------------- constants
  var COLS = 5, WIRES = 6, TRIES = 6, DAYS = 30;
  // Three levels a day, each with its own tune: the level is how many notes the tune has. Medium (5) is the game as
  // it was first made, so its id is the shell's default variant '' and its tunes are the ones it always had.
  // par is the range a level's par (below) must fall in. Note count alone barely moves par (a longer tune gives the
  // dots more to show), so Easy keeps tunes the dots nearly give away and Hard keeps those they hardly help with.
  var LEVELS = [{ id: 'easy', name: 'Easy', notes: 4, par: [1, 3] }, { id: '', name: 'Medium', notes: 5, par: [1, 5] },
                { id: 'hard', name: 'Hard', notes: 6, par: [4, 5] }];
  var BEAT = 300;                                       // ms from one note of a tune to the next
  var NOTES = ['C5', 'D5', 'E5', 'G5', 'A5', 'C6'];     // wire 0 to wire 5: a five-note scale, so any tune is sweet
  var MIDI = [72, 74, 76, 79, 81, 84];
  // The one recorded pluck. Measured with tools/pitch.py: 625.5 Hz, the D sharp above C5, nine cents sharp.
  var SAMPLE = { note: 'D#5', midi: 75, cents: 9 };
  // How far to move the sample for each wire, in semitones, with the nine cents taken off.
  var SEMI = MIDI.map(function (m) { return Math.round((m - SAMPLE.midi - SAMPLE.cents / 100) * 100) / 100; });
  var TUNE_VOL = 0.55;
  // One engraved songbird a day. The tune is the game's own: it is never what that bird sings.
  var BIRDS = [
    { file: 'song-sparrow.jpg', name: 'song sparrow' },
    { file: 'marsh-wren.jpg', name: 'marsh wren' },
    { file: 'gray-catbird.jpg', name: 'gray catbird' },
    { file: 'hooded-warbler.jpg', name: 'hooded warbler' },
    { file: 'hermit-thrush.jpg', name: 'hermit thrush' },
    { file: 'chipping-sparrow.jpg', name: 'chipping sparrow' },
    { file: 'bay-breasted-warbler.jpg', name: 'bay-breasted warbler' }
  ];
  // What makes a tune fit for a day.
  var DIFFERENT_LEAST = 3;      // wires used, so it is never one note five times
  var HOP_MOST = 3;             // wires between one note and the next, so it can be sung
  var LEVEL_MOST = 1;           // notes that repeat the one before
  var SHARE_LEAST = 50;         // tunes with the same shape, so the dots never give the tune away
  var DEAF_MOST = 5;            // tries a player who cannot hear needs, with a try to spare
  var CROWD = 40;               // sample players a day
  // The practice board of the tutorial: three wires, three notes, low then high then the middle.
  var PRACTICE = { tune: [0, 2, 1], wires: 3, scale: [0, 2, 3], tries: 99 };

  // ---------------------------------------------------------------- seeded dice (carried over from the earlier game)
  function hashString(str) {
    var h = 1779033703 ^ str.length;
    for (var i = 0; i < str.length; i++) {
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^ (h >>> 16)) >>> 0;
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // One stream for each day, attempt or player, and purpose.
  function rngFor(day, k, purpose) { return mulberry32(hashString('birdsong/day-' + day + '/' + k + '/' + purpose)); }

  // ---------------------------------------------------------------- small helpers
  // The level of a tune n notes long, or of a level id; Medium for anything else.
  function level(n) {
    for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].notes === n || LEVELS[i].id === n) return LEVELS[i];
    return LEVELS[1];
  }
  function notesOf(n) { return level(n).notes; }
  // A dice purpose for a level: Medium keeps the plain one, so its days never change.
  function per(purpose, n) { return n === COLS ? purpose : purpose + '-' + n; }
  function clampDay(day) {
    var d = Math.floor(Number(day));
    if (!isFinite(d)) d = 1;
    return Math.max(1, Math.min(DAYS, d));
  }
  function sign(n) { return n > 0 ? 1 : n < 0 ? -1 : 0; }
  function sameList(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }
  function blankCols(n, wires) {
    var cols = [], c, w, struck;
    for (c = 0; c < n; c++) {
      struck = [];
      for (w = 0; w < wires; w++) struck.push(false);
      cols.push({ wire: null, locked: false, struck: struck });
    }
    return cols;
  }

  // ---------------------------------------------------------------- the shape dots
  // The shape of a tune: for each note after the first, whether it is higher (1), lower (-1) or level (0).
  function shape(tune) {
    var out = [];
    for (var i = 1; i < tune.length; i++) out.push(sign(tune[i] - tune[i - 1]));
    return out;
  }
  // Where the dots sit: each is one step up, one step down or level with the one before, and the lowest is at 0.
  // A hop of three wires and a hop of one are drawn the same, so the dots show the shape and never the wires.
  function dots(tune) {
    var s = shape(tune), at = [0], low = 0, i;
    for (i = 0; i < s.length; i++) { at.push(at[i] + s[i]); low = Math.min(low, at[i + 1]); }
    return at.map(function (v) { return v - low; });
  }

  // ---------------------------------------------------------------- a player who cannot hear
  // What such a player has to go on: the shape the dots show and the marks on the board. No tune in it.
  function viewOf(state) {
    return {
      wires: state.wires,
      shape: shape(state.tune),
      cols: state.cols.map(function (c) { return { locked: c.locked ? c.wire : null, struck: c.struck.slice() }; })
    };
  }
  // Every tune still possible: it has the shape, keeps each locked bird and uses no struck wire.
  function candidates(view) {
    var out = [], n = view.cols.length;
    (function walk(c, path) {
      if (c === n) { out.push(path.slice()); return; }
      var col = view.cols[c];
      for (var w = 0; w < view.wires; w++) {
        if (col.locked !== null ? col.locked !== w : col.struck[w]) continue;
        if (c > 0 && sign(w - path[c - 1]) !== view.shape[c - 1]) continue;
        path.push(w); walk(c + 1, path); path.pop();
      }
    })(0, []);
    return out;
  }
  // The next guess: the possible tune whose wires are the commonest, column by column, among all that are possible.
  function deafGuess(view) {
    var list = candidates(view), n = view.cols.length, seen = [], c, i, best = null, most = -1, sum;
    for (c = 0; c < n; c++) { seen.push([]); for (i = 0; i < view.wires; i++) seen[c].push(0); }
    for (i = 0; i < list.length; i++) for (c = 0; c < n; c++) seen[c][list[i][c]]++;
    for (i = 0; i < list.length; i++) {
      for (sum = 0, c = 0; c < n; c++) sum += seen[c][list[i][c]];
      if (sum > most) { most = sum; best = list[i]; }
    }
    return best ? best.slice() : null;
  }
  // Plays a board through with a list of wires for each try, chosen by pick(state). Gives the tries used.
  function playWith(state, pick) {
    while (!state.over) {
      var g = pick(state), c;
      for (c = 0; c < g.length; c++) if (!state.cols[c].locked) state = perch(state, c, g[c]).state;
      state = sing(state).state;
    }
    return state;
  }
  function deafTries(tune, wires) {
    var end = playWith(create({ tune: tune, wires: wires || WIRES, tries: 99 }), function (s) { return deafGuess(viewOf(s)); });
    return end.tries;
  }
  // The unluckiest player there can be: a wrong wire in every column for as long as one is left to try.
  function worstTries(tune, wires) {
    var end = playWith(create({ tune: tune, wires: wires || WIRES, tries: 99 }), function (s) {
      return s.cols.map(function (col, c) {
        if (col.locked) return col.wire;
        for (var w = 0; w < s.wires; w++) if (!col.struck[w] && w !== s.tune[c]) return w;
        return s.tune[c];
      });
    });
    return end.tries;
  }

  // ---------------------------------------------------------------- the day's tune
  function shapeShare(tune, wires) {
    return candidates({ wires: wires || WIRES, shape: shape(tune), cols: blankCols(tune.length, wires || WIRES).map(function (c) { return { locked: null, struck: c.struck }; }) }).length;
  }
  // Why a tune will not do for a day, or null when it will.
  // len is the level's length, 5 notes when left out.
  function unfit(tune, len) {
    var used = {}, n = 0, flat = 0, i;
    len = len || COLS;
    if (!tune || tune.length !== len) return 'length';
    for (i = 0; i < len; i++) {
      if (Math.floor(tune[i]) !== tune[i] || tune[i] < 0 || tune[i] >= WIRES) return 'range';
      if (!used[tune[i]]) { used[tune[i]] = true; n++; }
      if (i && Math.abs(tune[i] - tune[i - 1]) > HOP_MOST) return 'hop';
      if (i && tune[i] === tune[i - 1]) flat++;
    }
    if (n < DIFFERENT_LEAST) return 'flat';
    if (flat > LEVEL_MOST) return 'level';
    if (shapeShare(tune) < SHARE_LEAST) return 'shape';
    var p = deafTries(tune), range = level(len).par;
    if (p > DEAF_MOST) return 'deaf';
    if (p < range[0] || p > range[1]) return 'par';
    return null;
  }
  function roll(day, k, n) {
    var R = rngFor(day, k, per('tune', n)), t = [];
    for (var i = 0; i < n; i++) t.push(Math.floor(R() * WIRES));
    return t;
  }
  // All thirty of a level at once, since each must differ from every day before it, and in shape from the day before.
  function buildTunes(n) {
    var tunes = [], d, k, t, taken;
    for (d = 1; d <= DAYS; d++) {
      for (k = 0, t = null; k < 5000 && !t; k++) {
        t = roll(d, k, n);
        taken = tunes.some(function (u) { return sameList(u, t); });
        if (unfit(t, n) || taken || (d > 1 && sameList(shape(t), shape(tunes[d - 2]))) || (d === DAYS && sameList(shape(t), shape(tunes[0])))) t = null;
      }
      if (!t) throw new Error('Birdsong: no tune for day ' + d);
      tunes.push(t);
    }
    return tunes;
  }
  var tuneCache = {};
  // The day's tune at a level: n is its notes (4, 5 or 6) or its id; Medium when left out.
  function tuneFor(day, n) {
    n = notesOf(n);
    if (!tuneCache[n]) tuneCache[n] = buildTunes(n);
    return tuneCache[n][clampDay(day) - 1].slice();
  }
  // Par: the exact tries a player who cannot hear needs, going only by the dots and the marks. Never over DEAF_MOST,
  // so every level's tune is certain by the sixth try with the sound off.
  function par(day, n) { return deafTries(tuneFor(day, n)); }
  function birdFor(day) { return BIRDS[(clampDay(day) - 1) % BIRDS.length]; }

  // ---------------------------------------------------------------- the board
  // o: tune, and for a board that is not a day's: wires, scale (which note each wire rings), tries.
  function create(o) {
    var wires = o.wires || WIRES, scale = o.scale ? o.scale.slice() : [], w;
    if (!o.scale) for (w = 0; w < wires; w++) scale.push(w);
    return { day: o.day || 0, tune: o.tune.slice(), wires: wires, scale: scale, most: o.tries || TRIES,
             cols: blankCols(o.tune.length, wires), tries: 0, history: [], won: false, over: false };
  }
  function newGame(day, n) { day = clampDay(day); return create({ day: day, tune: tuneFor(day, n) }); }
  function practice() { return create(PRACTICE); }
  function clone(s) {
    return { day: s.day, tune: s.tune.slice(), wires: s.wires, scale: s.scale.slice(), most: s.most,
             cols: s.cols.map(function (c) { return { wire: c.wire, locked: c.locked, struck: c.struck.slice() }; }),
             tries: s.tries, history: s.history.map(function (m) { return m.slice(); }), won: s.won, over: s.over };
  }
  // Why a bird may not perch on this wire in this column: 'over', 'range', 'locked', 'struck', or null when it may.
  function whyNot(state, col, wire) {
    if (state.over) return 'over';
    if (Math.floor(col) !== col || Math.floor(wire) !== wire || col < 0 || col >= state.cols.length || wire < 0 || wire >= state.wires) return 'range';
    if (state.cols[col].locked) return 'locked';
    if (state.cols[col].struck[wire]) return 'struck';
    return null;
  }
  // Perches the column's bird on a wire. A move that is refused hands back the same state.
  function perch(state, col, wire) {
    var why = whyNot(state, col, wire);
    if (why) return { state: state, ok: false, why: why };
    var next = clone(state);
    next.cols[col].wire = wire;
    return { state: next, ok: true, why: null };
  }
  function ready(state) {
    if (state.over) return false;
    for (var c = 0; c < state.cols.length; c++) if (state.cols[c].wire === null) return false;
    return true;
  }
  function firstEmpty(state) {
    for (var c = 0; c < state.cols.length; c++) if (state.cols[c].wire === null) return c;
    return -1;
  }
  // The wires the birds sit on now, column by column: what Sing plays.
  function perched(state) { return state.cols.map(function (c) { return c.wire; }); }
  // Sings the try. Each note comes back right (true) or wrong (false) and nothing more.
  // A right bird is locked. A wrong wire is struck out in its column and its bird is sent off.
  function sing(state) {
    if (state.over) return { state: state, ok: false, why: 'over', marks: null, right: 0, won: state.won, over: true };
    if (!ready(state)) return { state: state, ok: false, why: 'empty', marks: null, right: 0, won: false, over: false };
    var next = clone(state), marks = [], right = 0, c, col, hit;
    for (c = 0; c < next.cols.length; c++) {
      col = next.cols[c];
      hit = col.wire === next.tune[c];
      marks.push(hit);
      if (hit) { col.locked = true; right++; } else { col.struck[col.wire] = true; col.wire = null; }
    }
    next.tries++;
    next.history.push(marks);
    next.won = right === marks.length;
    next.over = next.won || next.tries >= next.most;
    return { state: next, ok: true, why: null, marks: marks.slice(), right: right, won: next.won, over: next.over };
  }

  // ---------------------------------------------------------------- sound, as a list of notes laid out up front
  // One pluck for each wire, BEAT apart, each with its time from the start. Nothing is layered and nothing waits on a timer.
  function schedule(wires, scale) {
    var out = [];
    for (var i = 0; i < wires.length; i++) {
      if (wires[i] === null || wires[i] === undefined) continue;
      out.push({ name: 'note', at: i * BEAT, semi: SEMI[scale ? scale[wires[i]] : wires[i]], vol: TUNE_VOL, col: i, wire: wires[i] });
    }
    return out;
  }
  function semiOf(state, wire) { return SEMI[state.scale[wire]]; }

  // ---------------------------------------------------------------- the result
  // Three pips for three tries or fewer, two for four to six, one when the tune was not found.
  function mark(state) { return !state.won ? 1 : state.tries <= 3 ? 3 : 2; }
  function headline(state) {
    if (!state.won) return 'Flown away';
    return state.tries === 1 ? 'Note perfect' : state.tries <= 3 ? 'Sweetly sung' : 'Tune caught';
  }
  // A line to share that gives nothing away: a note for each right bird and a cross for each struck wire, try by try.
  function shareLine(state) {
    var rows = state.history.map(function (m) { return m.map(function (hit) { return hit ? '♪' : '×'; }).join(''); });
    var n = state.tune.length;
    return 'Birdsong #' + state.day + (n === COLS ? '' : ' ' + level(n).name) + ': ' + (state.won ? state.tries : 'X') + '/' + state.most + ' ' + rows.join(' ');
  }

  // ---------------------------------------------------------------- the stand-in flock
  // One sample player: an ear that is right some of the time, and a near miss when it is not.
  function samplePlayer(day, i, n) {
    n = notesOf(n);
    var R = rngFor(day, i, per('player', n)), ear = 0.3 + R() * 0.5;
    var end = playWith(newGame(day, n), function (s) {
      return s.cols.map(function (col, c) {
        var open = [], w, want = s.tune[c];
        if (col.locked) return col.wire;
        for (w = 0; w < s.wires; w++) if (!col.struck[w] && w !== want) open.push(w);
        if (!open.length || R() < ear) return want;
        open.sort(function (a, b) { return Math.abs(a - want) - Math.abs(b - want) || a - b; });
        return open[Math.floor(R() * Math.min(2, open.length))];
      });
    });
    return end.tries;
  }
  var crowdCache = {};
  // How the sample players did: how many took each number of tries, and the share who had it in three or fewer.
  function crowd(day, n) {
    day = clampDay(day); n = notesOf(n);
    var key = day + '/' + n;
    if (!crowdCache[key]) {
      var tries = [], i, t, quick = 0;
      for (i = 0; i < TRIES; i++) tries.push(0);
      for (i = 0; i < CROWD; i++) { t = samplePlayer(day, i, n); tries[t - 1]++; if (t <= 3) quick++; }
      crowdCache[key] = { size: CROWD, tries: tries, quick: quick, share: Math.round(quick * 100 / CROWD) };
    }
    var c = crowdCache[key];
    return { size: c.size, tries: c.tries.slice(), quick: c.quick, share: c.share };
  }

  return {
    COLS: COLS, LEVELS: LEVELS, level: level, par: par, WIRES: WIRES, TRIES: TRIES, DAYS: DAYS, BEAT: BEAT, NOTES: NOTES, MIDI: MIDI, SAMPLE: SAMPLE, SEMI: SEMI,
    TUNE_VOL: TUNE_VOL, BIRDS: BIRDS, PRACTICE: PRACTICE, CROWD: CROWD,
    DIFFERENT_LEAST: DIFFERENT_LEAST, HOP_MOST: HOP_MOST, LEVEL_MOST: LEVEL_MOST, SHARE_LEAST: SHARE_LEAST, DEAF_MOST: DEAF_MOST,
    hashString: hashString, mulberry32: mulberry32, rngFor: rngFor, clampDay: clampDay, sameList: sameList,
    shape: shape, dots: dots, viewOf: viewOf, candidates: candidates, deafGuess: deafGuess, deafTries: deafTries, worstTries: worstTries,
    shapeShare: shapeShare, unfit: unfit, tuneFor: tuneFor, birdFor: birdFor,
    create: create, newGame: newGame, practice: practice, whyNot: whyNot, perch: perch, ready: ready, firstEmpty: firstEmpty,
    perched: perched, sing: sing, schedule: schedule, semiOf: semiOf,
    mark: mark, headline: headline, shareLine: shareLine, samplePlayer: samplePlayer, crowd: crowd
  };
})();

if (typeof module !== 'undefined') module.exports = BirdsongLogic;
