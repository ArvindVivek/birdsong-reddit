/* Birdsong: checks on the rules. Run with: npm run test:game (node tests/game/birdsong.test.cjs)
 * Ends with one line that starts PASS or FAIL.
 * The prototype's test.js, moved into the Devvit repo: the game files live in public/game, the page in
 * src/client/index.html, the notes in docs/BIRDSONG-NOTES.md. Only the paths changed.
 */
'use strict';
var fs = require('fs'), path = require('path');
var ROOT = path.join(__dirname, '..', '..'), GAME = path.join(ROOT, 'public', 'game'), LOGIC = path.join(GAME, 'logic.js');
// The repo's package.json says "type": "module", so require() would read logic.js as an ES module and
// miss its module.exports line. Run the file as the page does, as a plain script, and take what it exports.
function loadLogic() { var m = { exports: {} }; require('vm').runInNewContext(fs.readFileSync(LOGIC, 'utf8'), { module: m }, { filename: LOGIC }); return m.exports; }
var L = loadLogic();

var fails = [], checks = 0;
function ok(cond, what) { checks++; if (!cond) fails.push(what); }
function eq(got, want, what) { ok(JSON.stringify(got) === JSON.stringify(want), what + ': got ' + JSON.stringify(got) + ', wanted ' + JSON.stringify(want)); }
function days(fn) { for (var d = 1; d <= L.DAYS; d++) fn(d); }
// Every tune there could be on six wires: 7776 of them.
function everyTune() {
  var out = [], t = [0, 0, 0, 0, 0], i;
  for (;;) {
    out.push(t.slice());
    for (i = 4; i >= 0 && ++t[i] === L.WIRES; i--) t[i] = 0;
    if (i < 0) return out;
  }
}
// Plays the right wire in every open column and sings.
function singRight(s) {
  s.cols.forEach(function (col, c) { if (!col.locked) s = L.perch(s, c, s.tune[c]).state; });
  return L.sing(s);
}
// Plays a wrong wire wherever one is left and sings.
function singWrong(s) {
  s.cols.forEach(function (col, c) {
    if (col.locked) return;
    var w = 0;
    while (w < s.wires && (col.struck[w] || w === s.tune[c])) w++;
    s = L.perch(s, c, w < s.wires ? w : s.tune[c]).state;
  });
  return L.sing(s);
}

// ---------------------------------------------------------------- the sound: one pluck, moved exactly
(function () {
  eq([L.COLS, L.WIRES, L.TRIES, L.DAYS, L.BEAT], [5, 6, 6, 30, 300], 'the size of the game');
  eq(L.NOTES, ['C5', 'D5', 'E5', 'G5', 'A5', 'C6'], 'the notes of the wires, low to high');
  eq(L.SEMI, [-3.09, -1.09, 0.91, 3.91, 5.91, 8.91], 'how far the pluck is moved for each wire');
  eq(L.SAMPLE, { note: 'D#5', midi: 75, cents: 9 }, 'the measured pitch of the pluck');
  var measured = 625.5;                                    // Hz, as tools/pitch.py gave it
  L.SEMI.forEach(function (semi, w) {
    ok(Math.abs(semi) <= 9, 'wire ' + w + ' moves the pluck over nine semitones');
    eq(semi, Math.round((L.MIDI[w] - L.SAMPLE.midi - L.SAMPLE.cents / 100) * 100) / 100, 'wire ' + w + ' takes the nine cents off');
    var heard = measured * Math.pow(2, semi / 12), wanted = 440 * Math.pow(2, (L.MIDI[w] - 69) / 12);
    var cents = 1200 * Math.log(heard / wanted) / Math.log(2);
    ok(Math.abs(cents) < 2, 'wire ' + w + ' (' + L.NOTES[w] + ') is ' + cents.toFixed(1) + ' cents out');
    if (w) ok(semi > L.SEMI[w - 1], 'wire ' + w + ' is not higher than the wire below it');
  });
  ok(L.TUNE_VOL > 0.35 && L.TUNE_VOL < 0.7, 'a tune note sits between a tap and a right move in loudness');
})();

// ---------------------------------------------------------------- thirty tunes
var TUNES = [];
days(function (d) { TUNES.push(L.tuneFor(d)); });
(function () {
  var seen = {};
  days(function (d) {
    var t = TUNES[d - 1], prev = TUNES[(d + L.DAYS - 2) % L.DAYS], used = {}, n = 0, i;
    eq(t.length, 5, 'day ' + d + ' has five notes');
    for (i = 0; i < t.length; i++) {
      ok(t[i] === Math.floor(t[i]) && t[i] >= 0 && t[i] < L.WIRES, 'day ' + d + ' note ' + i + ' is not on a wire');
      if (!used[t[i]]) { used[t[i]] = 1; n++; }
      if (i) ok(Math.abs(t[i] - t[i - 1]) <= L.HOP_MOST, 'day ' + d + ' hops more than ' + L.HOP_MOST + ' wires');
    }
    ok(n >= 3, 'day ' + d + ' uses fewer than three wires');
    ok(n > 1, 'day ' + d + ' is one note five times');
    eq(L.unfit(t), null, 'day ' + d + ' is fit for a day');
    ok(!L.sameList(t, prev), 'day ' + d + ' is the same tune as the day before');
    ok(!L.sameList(L.shape(t), L.shape(prev)), 'day ' + d + ' has the same shape as the day before');
    ok(!seen[t.join('')], 'day ' + d + ' repeats the tune of day ' + seen[t.join('')]);
    seen[t.join('')] = d;
    ok(L.shapeShare(t) >= L.SHARE_LEAST, 'day ' + d + ' shares its shape with only ' + L.shapeShare(t) + ' tunes');
    var copy = L.tuneFor(d); copy[0] = 99;
    eq(L.tuneFor(d), t, 'day ' + d + ' is not changed by a caller');
  });
  eq(L.tuneFor(0), TUNES[0], 'a day under 1 is day 1');
  eq(L.tuneFor(31), TUNES[29], 'a day over 30 is day 30');
  // The same thirty on a fresh load: the dice is seeded and nothing else is read.
  var again = loadLogic();
  days(function (d) { eq(again.tuneFor(d), TUNES[d - 1], 'day ' + d + ' is the same on a fresh load'); });
  eq(L.unfit([2, 2, 2, 2, 2]), 'flat', 'one note five times is turned away');
  eq(L.unfit([0, 5, 0, 5, 0]), 'hop', 'a tune of wide hops is turned away');
  eq(L.unfit([0, 1, 2, 3, 4]), 'shape', 'a tune whose dots would give it away is turned away');
  eq(L.unfit([0, 1, 2]), 'length', 'a short tune is turned away');
})();

// ---------------------------------------------------------------- three levels: Easy, Medium and Hard
(function () {
  eq(L.LEVELS.map(function (v) { return [v.id, v.name, v.notes]; }), [['easy', 'Easy', 4], ['', 'Medium', 5], ['hard', 'Hard', 6]], 'the three levels');
  eq([L.level(4).name, L.level('hard').name, L.level(9).name, L.level().name], ['Easy', 'Hard', 'Medium', 'Medium'], 'a level by its notes or its id, Medium otherwise');
  // Medium is the game as it was: the same thirty tunes with or without the level named.
  days(function (d) { eq(L.tuneFor(d, 5), TUNES[d - 1], 'Medium day ' + d + ' is the day as it was'); eq(L.tuneFor(d, ''), TUNES[d - 1], 'Medium by id, day ' + d); });
  var again = loadLogic();
  L.LEVELS.forEach(function (v) {
    var seen = {}, prev = null;
    days(function (d) {
      var t = L.tuneFor(d, v.notes), what = v.name + ' day ' + d, p = L.par(d, v.notes), k, s, r;
      eq(t.length, v.notes, what + ' has ' + v.notes + ' notes');
      eq(L.unfit(t, v.notes), null, what + ' is fit for a day');
      ok(!seen[t.join('')], what + ' repeats day ' + seen[t.join('')]);
      seen[t.join('')] = d;
      if (prev) ok(!L.sameList(L.shape(t), L.shape(prev)), what + ' has the shape of the day before');
      prev = t;
      eq(again.tuneFor(d, v.notes), t, what + ' is the same on a fresh load');
      eq(L.tuneFor(d, v.id), t, what + ' is the same by id');
      // Par is exact: the tries a player who cannot hear needs, inside the level's range.
      eq(p, L.deafTries(t), what + ': par is the deaf tries');
      ok(p >= v.par[0] && p <= v.par[1], what + ': par ' + p + ' is outside ' + v.par.join('-'));
      s = L.newGame(d, v.notes);
      eq([s.cols.length, s.tune], [v.notes, t], what + ': the board has a column for each note');
      r = singRight(s);
      eq([r.won, r.state.tries], [true, 1], what + ': the tune sung right wins on the first try');
      ok(new RegExp('^Birdsong #' + d + (v.id ? ' ' + v.name : '') + ': 1/6 [♪]{' + v.notes + '}$').test(L.shareLine(r.state)), what + ': the line to share is ' + L.shareLine(r.state));
      for (k = 1, s = L.newGame(d, v.notes); k <= 2; k++) s = singWrong(s).state;
      r = singRight(s);
      eq([r.won, r.state.tries], [true, 3], what + ': solved on the third try');
      ok(new RegExp('^Birdsong #' + d + (v.id ? ' ' + v.name : '') + ': 3/6( [♪×]{' + v.notes + '}){3}$').test(L.shareLine(r.state)), what + ': the line to share after three is ' + L.shareLine(r.state));
      var c = L.crowd(d, v.notes);
      eq([c.size, c.tries.length, c.tries.reduce(function (a, b) { return a + b; }, 0)], [40, 6, 40], what + ': forty sample players');
      eq(L.crowd(d, v.notes), c, what + ': the same sample players every time');
    });
  });
  // The levels are told apart by more than their length: Easy's par sits under Hard's on every day.
  days(function (d) { ok(L.par(d, 4) < L.par(d, 6), 'day ' + d + ': Easy par ' + L.par(d, 4) + ' is not under Hard par ' + L.par(d, 6)); });
  eq(L.crowd(1, 5), L.crowd(1), 'Medium sample players are the day as it was');
  eq(L.unfit([0, 1, 2, 3, 4], 4), 'length', 'a five-note tune is turned away at Easy');
})();

// ---------------------------------------------------------------- the shape dots
var ALL = everyTune();
(function () {
  eq(ALL.length, 7776, 'every tune there could be');
  var byShape = {};
  ALL.forEach(function (t) {
    var key = L.shape(t).join(','), d = L.dots(t), i, low = 9;
    for (i = 0; i < d.length; i++) {
      low = Math.min(low, d[i]);
      if (i) ok(d[i] - d[i - 1] === Math.sign(t[i] - t[i - 1]), 'the dots of ' + t.join('') + ' do not follow the tune at note ' + i);
    }
    ok(low === 0 && d.length === 5, 'the dots of ' + t.join('') + ' do not start from the foot');
    if (!byShape[key]) byShape[key] = { dots: d.join(''), n: 0 };
    ok(byShape[key].dots === d.join(''), 'two tunes of one shape have different dots: ' + t.join(''));
    byShape[key].n++;
  });
  eq(Object.keys(byShape).length, 81, 'the shapes there are');
  eq(L.dots([0, 3, 2, 2, 5]), [0, 1, 0, 0, 1], 'a wide hop and a narrow one are drawn the same');
  days(function (d) {
    var t = TUNES[d - 1];
    ok(byShape[L.shape(t).join(',')].n >= 50, 'day ' + d + ': the dots leave fewer than fifty tunes');
    ok(L.dots(t).join('') !== t.join(''), 'day ' + d + ': the dots are the wires themselves');
  });
})();

// ---------------------------------------------------------------- a try: right or wrong and nothing more
(function () {
  days(function (d) {
    var s = L.newGame(d), tune = s.tune, guess = tune.map(function (w, c) { return c % 2 ? w : (w + 1) % L.WIRES; }), r, c;
    eq([s.tries, s.won, s.over, s.most, s.wires, s.cols.length], [0, false, false, 6, 6, 5], 'day ' + d + ' opens clean');
    r = L.sing(s);
    eq([r.ok, r.why, r.marks, r.state === s], [false, 'empty', null, true], 'day ' + d + ': a try with no birds is refused');
    for (c = 0; c < 4; c++) s = L.perch(s, c, guess[c]).state;
    ok(!L.ready(s) && L.firstEmpty(s) === 4, 'day ' + d + ': four birds are not a try');
    r = L.sing(s);
    eq([r.ok, r.why, s.tries], [false, 'empty', 0], 'day ' + d + ': a try with an empty column is refused and not counted');
    s = L.perch(s, 4, guess[4]).state;
    // A bird may be moved as often as the player likes before Sing.
    s = L.perch(s, 4, (guess[4] + 2) % L.WIRES).state; s = L.perch(s, 4, guess[4]).state;
    eq(L.perched(s), guess, 'day ' + d + ': the birds sit where they were put');
    ok(L.ready(s), 'day ' + d + ': five birds are a try');
    r = L.sing(s);
    eq(Object.keys(r).sort(), ['marks', 'ok', 'over', 'right', 'state', 'why', 'won'], 'day ' + d + ': what a try gives back');
    eq(r.marks.length, 5, 'day ' + d + ': a mark for each note');
    r.marks.forEach(function (m, i) {
      ok(m === true || m === false, 'day ' + d + ': mark ' + i + ' is not right or wrong');
      eq(m, guess[i] === tune[i], 'day ' + d + ': mark ' + i);
    });
    eq(r.right, 2, 'day ' + d + ': two right');
    s = r.state;
    eq([s.tries, s.history.length, s.won, s.over], [1, 1, false, false], 'day ' + d + ': one try used');
    s.cols.forEach(function (col, i) {
      var hit = guess[i] === tune[i], back, w;
      eq(Object.keys(col).sort(), ['locked', 'struck', 'wire'], 'day ' + d + ': a column carries no hint of high or low');
      if (hit) {
        ok(col.locked && col.wire === tune[i] && col.struck.indexOf(true) < 0, 'day ' + d + ': a right bird is locked where it sat');
        for (w = 0; w < L.WIRES; w++) {
          back = L.perch(s, i, w);
          eq([back.ok, back.why, back.state === s], [false, 'locked', true], 'day ' + d + ': a locked bird cannot be moved to wire ' + w);
        }
      } else {
        ok(!col.locked && col.wire === null && col.struck[guess[i]] === true, 'day ' + d + ': a wrong wire is struck out and its bird sent off');
        eq(col.struck.filter(Boolean).length, 1, 'day ' + d + ': one wire struck in column ' + i);
        back = L.perch(s, i, guess[i]);
        eq([back.ok, back.why, back.state === s], [false, 'struck', true], 'day ' + d + ': a struck wire cannot be chosen again');
        eq(L.whyNot(s, i, tune[i]), null, 'day ' + d + ': the right wire is still open');
      }
    });
    eq(L.perch(s, 5, 0).why, 'range', 'day ' + d + ': no sixth column');
    eq(L.perch(s, 0, 6).why, 'range', 'day ' + d + ': no seventh wire');
    eq(L.perch(s, 0, 1.5).why, 'range', 'day ' + d + ': no wire between wires');
    // Earlier tries stay: the history only grows.
    r = singWrong(s);
    eq(r.state.history[0], s.history[0], 'day ' + d + ': the first try is still on the board');
    eq(r.state.history.length, 2, 'day ' + d + ': two tries on the board');
  });
})();

// ---------------------------------------------------------------- every day can be solved, and is scored
(function () {
  days(function (d) {
    var s = L.newGame(d), r = singRight(s), k, deaf, worst, n;
    eq([r.won, r.over, r.right, r.state.tries], [true, true, 5, 1], 'day ' + d + ' is solved by its tune');
    eq([L.mark(r.state), L.headline(r.state)], [3, 'Note perfect'], 'day ' + d + ': the score of a first try');
    eq(L.sing(r.state).why, 'over', 'day ' + d + ': no try after the day is over');
    eq(L.perch(r.state, 0, 0).why, 'over', 'day ' + d + ': no bird moves after the day is over');
    // k wrong tries, then the tune.
    for (k = 1; k <= 5; k++) {
      s = L.newGame(d);
      for (n = 0; n < k; n++) s = singWrong(s).state;
      ok(!s.over, 'day ' + d + ': ' + k + ' wrong tries end the day');
      r = singRight(s);
      eq([r.won, r.state.tries], [true, k + 1], 'day ' + d + ': solved on try ' + (k + 1));
      eq(L.mark(r.state), k + 1 <= 3 ? 3 : 2, 'day ' + d + ': the mark for ' + (k + 1) + ' tries');
      eq(L.headline(r.state), k + 1 <= 3 ? 'Sweetly sung' : 'Tune caught', 'day ' + d + ': the headline for ' + (k + 1) + ' tries');
      ok(new RegExp('^Birdsong #' + d + ': ' + (k + 1) + '/6( [♪×]{5}){' + (k + 1) + '}$').test(L.shareLine(r.state)), 'day ' + d + ': the line to share is ' + L.shareLine(r.state));
      ok(/♪♪♪♪♪$/.test(L.shareLine(r.state)), 'day ' + d + ': the line to share does not end on the tune found');
    }
    deaf = L.deafTries(TUNES[d - 1]); worst = L.worstTries(TUNES[d - 1]);
    ok(deaf >= 1 && deaf <= L.DEAF_MOST, 'day ' + d + ': a player who cannot hear needs ' + deaf + ' tries');
    eq(worst, 6, 'day ' + d + ': the unluckiest player there can be');
  });
  // A board with fewer tries than wires can be lost: that is where the mark of 1 comes from.
  var s = L.create({ tune: [1, 2, 3, 4, 5], tries: 2, day: 3 });
  s = singWrong(singWrong(s).state).state;
  eq([s.won, s.over, s.tries], [false, true, 2], 'a board of two tries can be lost');
  eq([L.mark(s), L.headline(s)], [1, 'Flown away'], 'the score of a tune not found');
  ok(/^Birdsong #3: X\/2 ×××××( ×××××)$/.test(L.shareLine(s)), 'the line to share for a tune not found: ' + L.shareLine(s));
})();

// ---------------------------------------------------------------- certain by the sixth try, with the sound off
(function () {
  var worstMost = 0, deafMost = 0, deafSum = 0, open = 0;
  ALL.forEach(function (t) {
    var w = L.worstTries(t), n = L.deafTries(t), s, k, c, left;
    worstMost = Math.max(worstMost, w); deafMost = Math.max(deafMost, n); deafSum += n;
    ok(w <= 6, 'the tune ' + t.join('') + ' can take ' + w + ' tries');
    ok(n <= 6, 'the tune ' + t.join('') + ' takes a player who cannot hear ' + n + ' tries');
    // Five wrong tries leave one wire in every column: the sixth try is certain.
    s = L.create({ tune: t });
    for (k = 0; k < 5; k++) s = singWrong(s).state;
    for (c = 0; c < 5; c++) {
      left = s.cols[c].struck.filter(function (x) { return !x; }).length;
      if (!s.cols[c].locked && left !== 1) open++;
    }
  });
  eq(worstMost, 6, 'the most tries any player can need');
  ok(deafMost <= 6, 'the most tries a player who cannot hear needs: ' + deafMost);
  eq(open, 0, 'columns with more than one wire left after five wrong tries');
  // What that player goes on carries no tune: only the shape and the marks.
  var a = L.create({ tune: [1, 3, 2, 2, 4] }), b = L.create({ tune: [0, 1, 0, 0, 5] }), va = L.viewOf(a), vb = L.viewOf(b);
  eq(Object.keys(va).sort(), ['cols', 'shape', 'wires'], 'what a player who cannot hear has to go on');
  eq(va, vb, 'two tunes of one shape look the same before a try');
  eq(L.deafGuess(va), L.deafGuess(vb), 'and get the same first guess');
  ok(L.candidates(va).length === L.shapeShare([1, 3, 2, 2, 4]), 'the tunes still possible before a try');
  // Each guess of that player fits everything on the board.
  days(function (d) {
    var s = L.newGame(d), g, n = 0;
    while (!s.over && n < 9) {
      g = L.deafGuess(L.viewOf(s));
      eq(L.shape(g), L.shape(s.tune), 'day ' + d + ': a guess with the shape of the dots');
      g.forEach(function (w, c) { if (!s.cols[c].locked) { ok(!s.cols[c].struck[w], 'day ' + d + ': a guess on a struck wire'); s = L.perch(s, c, w).state; } });
      s = L.sing(s).state; n++;
    }
    ok(s.won && s.tries <= 5, 'day ' + d + ': dots and marks alone find the tune in ' + s.tries);
  });
  // Any player at all: open wires picked by a seeded dice.
  for (var i = 0; i < 300; i++) {
    var R = L.rngFor(1 + i % 30, i, 'any player'), s = L.newGame(1 + i % 30), free, c, w;
    while (!s.over) {
      for (c = 0; c < 5; c++) {
        if (s.cols[c].locked) continue;
        free = [];
        for (w = 0; w < 6; w++) if (!s.cols[c].struck[w]) free.push(w);
        s = L.perch(s, c, free[Math.floor(R() * free.length)]).state;
      }
      s = L.sing(s).state;
    }
    ok(s.won && s.tries <= 6, 'a player picking open wires by dice did not finish inside six tries');
  }
})();

// ---------------------------------------------------------------- a tune is laid out up front, at an even pace
(function () {
  days(function (d) {
    var t = TUNES[d - 1], notes = L.schedule(t), times = {};
    eq(notes.length, 5, 'day ' + d + ': five notes to play');
    notes.forEach(function (n, i) {
      eq([n.name, n.at, n.semi, n.vol, n.col, n.wire], ['note', i * 300, L.SEMI[t[i]], L.TUNE_VOL, i, t[i]], 'day ' + d + ': note ' + i + ' as laid out');
      ok(!times[n.at], 'day ' + d + ': two notes at one time');
      times[n.at] = true;
    });
    eq(notes[4].at, 1200, 'day ' + d + ': the tune takes four beats');
  });
  var part = L.schedule([2, null, 4, null, 0]);
  eq(part.map(function (n) { return n.at; }), [0, 600, 1200], 'an empty column keeps its beat silent');
  var p = L.practice(), notes = L.schedule(p.tune, p.scale);
  eq(notes.map(function (n) { return n.semi; }), [L.SEMI[0], L.SEMI[3], L.SEMI[2]], 'the practice tune rings C5, G5, E5');
  eq(notes.map(function (n) { return n.at; }), [0, 300, 600], 'the practice tune keeps the beat');
  eq([L.semiOf(p, 0), L.semiOf(p, 1), L.semiOf(p, 2)], [L.SEMI[0], L.SEMI[2], L.SEMI[3]], 'the three practice wires ring C5, E5, G5');
})();

// ---------------------------------------------------------------- the practice board cannot be failed
(function () {
  var p = L.practice(), s = p, n = 0, r;
  eq([p.wires, p.cols.length, p.tune, p.most], [3, 3, [0, 2, 1], 99], 'the practice board');
  while (!s.over && n < 20) { r = singWrong(s); s = r.state; n++; }
  ok(s.won && n <= 3, 'the practice board, played as badly as can be, ends in ' + n + ' tries');
  s = L.perch(L.perch(L.perch(p, 0, 0).state, 1, 2).state, 2, 0).state;
  r = L.sing(s);
  eq([r.marks, r.over, r.state.cols[2].struck], [[true, true, false], false, [true, false, false]], 'one wrong note in practice');
  eq(L.perch(r.state, 2, 0).why, 'struck', 'a struck wire in practice');
  r = L.sing(L.perch(r.state, 2, 1).state);
  ok(r.won && r.state.tries === 2, 'practice is won on the second try');
})();

// ---------------------------------------------------------------- the day's singer
(function () {
  eq(L.BIRDS.length, 7, 'seven engraved birds');
  var total = 0, names = {};
  L.BIRDS.forEach(function (b) {
    var file = path.join(ROOT, 'public', 'assets', 'art', 'birds', b.file), size = fs.existsSync(file) ? fs.statSync(file).size : 0;
    ok(size > 0, 'the picture ' + b.file + ' is missing');
    total += size;
    ok(/^[a-z][a-z -]+$/.test(b.name) && b.name.split(' ').length === 2, 'the name "' + b.name + '" is not two plain words');
    ok(!names[b.name], 'two birds are called ' + b.name);
    names[b.name] = true;
  });
  ok(total < 400 * 1024, 'the pictures weigh ' + Math.round(total / 1024) + ' KB');
  days(function (d) {
    eq(L.birdFor(d), L.BIRDS[(d - 1) % 7], 'the singer of day ' + d);
    ok(L.birdFor(d) !== L.birdFor(d % 30 + 1), 'day ' + d + ' has the singer of the day after');
  });
})();

// ---------------------------------------------------------------- the sample players
(function () {
  var low = 100, high = 0;
  days(function (d) {
    var c = L.crowd(d), sum = c.tries.reduce(function (a, b) { return a + b; }, 0);
    eq([c.size, c.tries.length, sum], [40, 6, 40], 'day ' + d + ': forty sample players over six bars');
    eq(c.quick, c.tries[0] + c.tries[1] + c.tries[2], 'day ' + d + ': those who had it in three');
    eq(c.share, Math.round(c.quick * 100 / 40), 'day ' + d + ': their share');
    eq(L.crowd(d), c, 'day ' + d + ': the same players every time');
    ok(c.share >= 25 && c.share <= 90, 'day ' + d + ': a share of ' + c.share + ' per cent says nothing');
    low = Math.min(low, c.share); high = Math.max(high, c.share);
    c.tries[0] = 99;
    ok(L.crowd(d).tries[0] !== 99, 'day ' + d + ': the bars can be changed by a caller');
  });
  ok(high - low >= 10, 'the share is nearly the same every day: ' + low + ' to ' + high);
})();

// ---------------------------------------------------------------- the files of the game
(function () {
  var need = ['index.html', 'birdsong.css', 'logic.js', 'art.js', 'ui.js', 'sounds.js', 'test.js', 'NOTES.md'];
  var where = { 'index.html': path.join(ROOT, 'src', 'client', 'index.html'), 'test.js': __filename, 'NOTES.md': path.join(ROOT, 'docs', 'BIRDSONG-NOTES.md') };
  var text = {};
  need.forEach(function (f) {
    var p = where[f] || path.join(GAME, f);
    ok(fs.existsSync(p), 'the file ' + f + ' is missing');
    text[f] = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '';
  });
  var dash = new RegExp('[' + String.fromCharCode(0x2013) + String.fromCharCode(0x2014) + ']');
  var words = ['ht' + 'tp', 'set' + 'Interval', 'Math.' + 'random', 'Date.' + 'now', '../' + 'kit', 'wire' + 'birds', 'local' + 'Storage'];
  Object.keys(text).forEach(function (f) {
    if (f === 'sounds.js' || f === 'test.js') return;
    var t = text[f];
    words.forEach(function (w) { if (f === 'NOTES.md' && (w === 'wire' + 'birds' || w === '../' + 'kit')) return; ok(t.indexOf(w) < 0, f + ' has "' + w + '" in it'); });
    ok(!dash.test(t), f + ' has a long dash in it');
    ok(!/'s song\b/.test(t), f + ' calls the tune a bird\'s song');
    ok(!/(^|[\s"'>(])[ru]\/[A-Za-z]/.test(t), f + ' has a forum prefix in it');
    ok(!/addEventListener\(\s*['"](?!click['"])/.test(t), f + ' listens for something other than a tap');
  });
  // On Reddit the page links Core's sheet from the site root and the shell's bridge loads Core's script before the game's.
  var bridge = fs.readFileSync(path.join(ROOT, 'src', 'client', 'shell', 'bridge.ts'), 'utf8');
  ok(/['"]\/core\/core\.js['"]/.test(bridge) && /href="\/core\/core\.css"/.test(text['index.html']), 'the page does not link the shared script');
  ok(/fonts\/fredoka\/fredoka-wdth-wght\.css/.test(text['index.html']), 'the page does not link its face');
  ok((text['index.html'].match(/assets\/fonts\//g) || []).length === 1, 'the page links more than one face');
  ok(/Core\.sound\.phrase\(/.test(text['ui.js']) && /Core\.sound\.stop\('note'\)/.test(text['ui.js']), 'a tune is not laid out as a phrase, or not stopped before it is played again');
  ok(/Core\.report\('done'/.test(text['ui.js']) && /Core\.fx\.hold\(/.test(text['ui.js']), 'the day does not end through the hub and a hold');
  ok(!/vary\s*:/.test(text['ui.js']), 'a note is played off its pitch');
  ok(/\n$/.test(text['NOTES.md']) && !/\n\n$/.test(text['NOTES.md']), 'NOTES.md does not end with one newline');
  var size = fs.existsSync(path.join(GAME, 'sounds.js')) ? fs.statSync(path.join(GAME, 'sounds.js')).size : 0;
  ok(size > 0 && size < 600 * 1024, 'sounds.js weighs ' + Math.round(size / 1024) + ' KB');
  ['tap', 'note', 'step', 'right', 'wrong', 'win'].forEach(function (n) { ok(new RegExp('\\n\\s+' + n + ': "data:audio/wav;base64,').test(text['sounds.js']), 'sounds.js has no ' + n); });
  // One recorded pluck for every pitched sound: tap, note and step are the same file.
  var m = function (n) { var r = new RegExp('//\\s+' + n + ': (\\S+)').exec(text['sounds.js']); return r ? r[1] : ''; };
  ok(m('tap') === m('note') && m('note') === m('step') && /pluck-002\.wav$/.test(m('note')), 'the pitched sounds are not all the one pluck');
  ok(/birds-peak\.wav$/.test(m('win')), 'the win is not the recorded dawn chorus');
})();

// ---------------------------------------------------------------- the verdict
if (fails.length) {
  fails.slice(0, 25).forEach(function (f) { console.log('  failed: ' + f); });
  if (fails.length > 25) console.log('  and ' + (fails.length - 25) + ' more');
  console.log('FAIL birdsong: ' + fails.length + ' of ' + checks + ' checks failed');
  process.exit(1);
} else {
  console.log('PASS birdsong: ' + checks + ' checks, 30 days at each of 3 levels solvable, scored and different from the day before, certain by the sixth try with the sound off');
}
