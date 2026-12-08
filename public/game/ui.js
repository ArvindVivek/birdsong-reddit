/* Birdsong: the page. The rules are in logic.js and the drawings in art.js.
 * One listener takes every tap. Every sound goes through sound() or playTune(), so one tap is one note
 * and a tune is always laid out up front, a pluck a beat, with nothing under it.
 */
(function () {
  'use strict';
  var L = window.BirdsongLogic, A = window.BirdsongArt;
  var $ = function (id) { return document.getElementById(id); };
  var frame = Core.mount($('frame'));
  var SLUG = 'birdsong', NARROW = Core.opts.w === 320, ROW = 44;
  // A column's width: six notes (Hard) take narrower columns so the board still fits between the poles at 320.
  function colw(n) { return n > 5 ? (NARROW ? 48 : 58) : (NARROW ? 56 : 64); }
  // Where each engraved bird sits in its picture, as parts of 100 across and down, and how far the picture is scaled.
  // The pictures are scaled and masked by a round plate, and nothing else is done to them.
  var CROP = { 'song-sparrow.jpg': [45, 45, 118], 'marsh-wren.jpg': [48, 52, 130], 'gray-catbird.jpg': [50, 44, 108], 'hooded-warbler.jpg': [50, 50, 112],
               'hermit-thrush.jpg': [50, 50, 108], 'chipping-sparrow.jpg': [50, 42, 122], 'bay-breasted-warbler.jpg': [48, 52, 110] };
  // The columns that go wrong on each try of the made-up game the demo pictures show.
  var PLAN = [[1, 2, 4], [2, 4], []];
  // notes: the level being played (4, 5 or 6 notes); pick: the level chosen on the first screen; cursor: the last earlier day practiced.
  var state = { day: Core.day(L.DAYS), game: null, vis: [], view: 'start', practice: false, tutor: null, started: false, notes: 5, pick: 5, cursor: 0,
                busy: null, run: 0, stopTune: null, tuneEnds: 0, dotsLit: false, reported: null, turn: 0, flyers: [], feathers: [] };
  var heard = [];   // every sound asked for, in order: the self-test counts them

  // ---------------------------------------------------------------- today, kept (the daily shell's contract)
  // Today's game at each level is kept in the store after every move, so reopening the post gives the day back as
  // it was, and a finished level opens on its end screen instead of being played again. The record is
  // { day, games: { [level id]: game }, last: level id }. Only today's day is kept: practice of an earlier day
  // must never overwrite it.
  var TODAY = state.day, KEPT = 'today:' + SLUG;
  function keptAll() {
    var k = Core.store.get(KEPT, null);
    if (!k || k.day !== TODAY) return { day: TODAY, games: {}, last: null };
    if (k.game && !k.games) return { day: TODAY, games: { '': k.game }, last: '' };   // kept before there were levels: Medium
    return { day: TODAY, games: k.games && typeof k.games === 'object' ? k.games : {}, last: typeof k.last === 'string' ? k.last : null };
  }
  function keepToday() {
    var k, id;
    if (state.practice || state.day !== TODAY || !state.game) return;
    k = keptAll(); id = L.level(state.notes).id;
    k.games[id] = state.game; k.last = id;
    Core.store.set(KEPT, k);
  }
  // The first screen offers an earlier day as practice, newest first and round again. Never a later day: each day
  // is a post of its own, and opening tomorrow's here would spoil it. On the first day there is none.
  function practiceDay() {
    if (TODAY <= 1) return 0;
    return state.cursor > 1 && state.cursor <= TODAY ? state.cursor - 1 : TODAY - 1;
  }
  function keptGame(day, n) {
    var g = day === TODAY ? keptAll().games[L.level(n).id] : null, fresh = L.newGame(day, n);
    if (!g || g.day !== day || !Array.isArray(g.cols) || g.cols.length !== fresh.cols.length) return null;
    return g;
  }

  Core.sound.load(window.SOUNDS);

  // ---------------------------------------------------------------- sound
  function sound(name, o) { heard.push(name); Core.sound.play(name, o); }
  // The one pluck, moved to the pitch of a wire. Never varied: the pitch is the puzzle.
  function pluck(semi, vol) { sound('tap', { vol: vol == null ? 0.35 : vol, semi: semi }); }
  function hush() {
    if (state.stopTune) { state.stopTune(); state.stopTune = null; }
    state.tuneEnds = 0;
    Core.sound.stop('note'); Core.sound.stop('win');
    // A tune cut short still leaves its whole shape on the strip: the dots are a clue, not a show.
    if (state.dotsLit) Array.prototype.forEach.call($('dots').querySelectorAll('.dot, line'), function (e) { e.classList.add('on'); });
  }
  function tuneSounding() { return window.performance.now() < state.tuneEnds; }
  // A tune: whatever was sounding is stopped, then every note is laid out up front, one pluck a beat.
  function playTune(notes, onNote) {
    hush();
    heard.push('tune');
    Core.sound.stop('note');
    state.tuneEnds = window.performance.now() + (notes.length ? notes[notes.length - 1].at + 200 : 0);
    state.stopTune = Core.sound.phrase(notes, onNote);
  }

  // ---------------------------------------------------------------- small helpers
  function say(at, text) { return Core.fx.float(at, text, 'say'); }
  function cell(c, w) { return $('board').querySelector('button[data-c="' + c + '"][data-w="' + w + '"]'); }
  function colCells(c) { return Array.prototype.slice.call($('board').querySelectorAll('button[data-c="' + c + '"]')); }
  function wireEl(w) { return $('board').querySelector('.wire[data-wire="' + w + '"]'); }
  function dotEl(i) { return $('dots').querySelectorAll('.dot')[i]; }
  function copyCol(col) { return { wire: col.wire, locked: col.locked, struck: col.struck.slice(), leaving: null }; }
  function hop(c, w) { var b = cell(c, w); if (b) Core.fx.pop(b.querySelector('.bird'), { scale: 0.78, ms: 180 }); }
  function twang(w) { Core.fx.flash(wireEl(w), 'ring', 300); }
  function capital(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function plateInto(el, bird) {
    var c = CROP[bird.file] || [50, 50, 110], z = c[2] / 100;
    function at(f) { return Math.max(0, Math.min(100, (f / 100 - 0.5 / z) * z / (z - 1) * 100)).toFixed(1) + '%'; }
    el.style.backgroundImage = 'url("../assets/art/birds/' + bird.file + '")';
    el.style.backgroundSize = c[2] + '%';
    el.style.backgroundPosition = at(c[0]) + ' ' + at(c[1]);
    el.setAttribute('aria-label', 'Today\'s singer, the ' + bird.name + ', from an old engraving');
  }
  // A list of things to do at given times that can be brought forward all at once: a tap never waits for a reveal.
  function makeSeq() {
    var items = [];
    return {
      at: function (ms, fn) {
        var it = { fn: fn, done: false, cancel: null };
        items.push(it);
        it.cancel = Core.soon(ms, function () { if (!it.done) { it.done = true; fn(false); } });
      },
      flush: function () { for (var i = 0; i < items.length; i++) if (!items[i].done) { items[i].done = true; if (items[i].cancel) items[i].cancel(); items[i].fn(true); } },
      drop: function () { items.forEach(function (it) { it.done = true; if (it.cancel) it.cancel(); }); }
    };
  }

  // ---------------------------------------------------------------- drawing: the title block
  function drawHeader() {
    var bird = L.birdFor(state.day);
    $('dayno').textContent = '#' + state.day + (state.day === TODAY ? '' : ' · Practice');
    $('singer-name').textContent = capital(bird.name);
    plateInto($('plate'), bird);
  }
  function drawSound() {
    var off = Core.sound.muted;
    $('sound').innerHTML = off ? A.SOUND_OFF : A.SOUND_ON;
    $('sound').setAttribute('aria-label', off ? 'Sound is off' : 'Sound is on');
  }

  // ---------------------------------------------------------------- drawing: the board
  // Poles, a band behind each column, the wires (the low ones thicker), then a perch on every wire in every column.
  function buildBoard() {
    var g = state.game, n = g.cols.length, html = '<div class="pole l"></div><div class="pole r"></div>', c, w;
    frame.style.setProperty('--cols', String(n));
    frame.style.setProperty('--colw', colw(n) + 'px');
    for (c = 0; c < n; c++) html += '<div class="band" style="--i:' + c + '"></div>';
    for (w = 0; w < g.wires; w++) html += '<i class="wire" data-wire="' + w + '" style="top:' + ((g.wires - 1 - w) * ROW + ROW / 2) + 'px;height:' + (2 + (g.wires - 1 - w) * 0.5) + 'px"></i>';
    for (w = g.wires - 1; w >= 0; w--) for (c = 0; c < n; c++) html += '<button type="button" data-c="' + c + '" data-w="' + w + '"></button>';
    $('board').innerHTML = html;
    state.vis = g.cols.map(copyCol);
    for (c = 0; c < n; c++) paintCol(c);
  }
  // One column as it is shown: a bird where one sits, a tick on a locked bird, a cross on every struck wire, a perch elsewhere.
  function paintCol(c) {
    var v = state.vis[c], w, b, html, label;
    for (w = 0; w < state.game.wires; w++) {
      b = cell(c, w); html = ''; label = 'Note ' + (c + 1) + ', wire ' + (w + 1);
      if (v.wire === w || v.leaving === w) { html += A.BIRD; label += v.locked ? ': right, locked' : ': your bird'; }
      if (v.wire === w && v.locked) html += A.TICK;
      if (v.struck[w]) { html += A.CROSS; label += ': wrong, struck out'; }
      if (!html && !v.locked) html = '<span class="perch"></span>';
      if (b._html !== html) { b._html = html; b.innerHTML = html; }
      b.setAttribute('aria-label', label);
    }
  }

  // ---------------------------------------------------------------- drawing: the shape dots
  function buildDots(lit) {
    var d = L.dots(state.game.tune), w = colw(d.length), html = '<svg aria-hidden="true">', on = lit ? ' on' : '', i;
    function x(i) { return (i + 0.5) * w; }
    function y(i) { return 35 - d[i] * 6.5; }
    for (i = 1; i < d.length; i++) html += '<line class="' + on + '" x1="' + x(i - 1) + '" y1="' + y(i - 1) + '" x2="' + x(i) + '" y2="' + y(i) + '"/>';
    html += '</svg>';
    for (i = 0; i < d.length; i++) html += '<span class="dot' + on + '" style="--i:' + i + ';--lv:' + d[i] + '"></span>';
    $('dots').innerHTML = html;
    state.dotsLit = !!lit;
  }
  function lightDot(i) {
    var d = dotEl(i), lines = $('dots').querySelectorAll('line');
    if (!d) return;
    d.classList.add('on');
    if (i > 0 && lines[i - 1]) lines[i - 1].classList.add('on');
    Core.fx.pop(d, { scale: 1.5, ms: 220 });
  }
  // The bird plays the tune: the plate nods on each note and the dots step up and down with it, then stay.
  function hearTune() {
    var g = state.game;
    playTune(L.schedule(g.tune, g.scale), function (i) { lightDot(i); Core.fx.pop($('plate'), { scale: 1.1, ms: 200 }); });
    state.dotsLit = true;
  }
  // The tune that opens a day cannot be heard before a first tap has woken the sound. When it went unheard, Hear again
  // asks to be tapped, two beats and a rest, until the tune is asked for or a try is sung. Nothing else on the page calls.
  function callHear(on) { $('hear').classList.toggle('call', !!on); }

  // ---------------------------------------------------------------- drawing: the controls and the sky
  function refresh() {
    var g = state.game, play = state.view === 'play', ready = play && !state.busy && L.ready(g);
    if (state.view === 'start') {
      $('main').classList.remove('wait'); $('sun').classList.add('ready');
      frame.style.setProperty('--warm', '0'); frame.style.setProperty('--drift', '0');
      return;
    }
    // The count is the try the player is on. While a try is sung and marked it stays on that try, and steps on when the marks have landed.
    var n = g.over || state.busy ? g.tries : Math.min(g.tries + 1, g.most);
    $('main').classList.toggle('wait', play && !ready);
    $('sun').classList.toggle('ready', !play || ready);
    $('tries').textContent = n + '/' + g.most;
    $('tries').setAttribute('aria-label', 'Try ' + n + ' of ' + g.most);
    frame.style.setProperty('--warm', String(state.practice ? 0 : g.won ? 1 : g.tries / 8));
    frame.style.setProperty('--drift', String(state.practice ? 0 : g.tries));
  }
  function show(view) {
    var play = view === 'play', start = view === 'start';
    state.view = view;
    frame.setAttribute('data-view', view);
    $('goal').hidden = !play && !start; $('dots').hidden = !play; $('board').hidden = !play; $('tries').hidden = !play;
    $('goal').textContent = start ? 'Pick a level for today.' : 'Copy the tune the bird plays.';
    $('levels').hidden = !start;
    $('result').hidden = view !== 'result';
    $('shared').hidden = view !== 'community';
    $('hear').hidden = view === 'result' || start;
    $('copy').hidden = view !== 'result';
    $('main').textContent = play ? 'Sing' : view === 'result' ? 'Hear the flock' : start ? startLabel() : 'Levels';
    refresh();
  }

  // ---------------------------------------------------------------- drawing: the first screen, the three levels
  // Each level is today's tune at a length of its own: Easy 4 notes, Medium 5, Hard 6. Medium is chosen to begin with.
  function levelStatus(g) {
    if (!g) return '';
    if (g.over) return 'Done · ' + (g.won ? g.tries : 'X') + '/' + g.most;
    return g.tries || L.perched(g).some(function (w) { return w != null; }) ? 'In progress' : '';
  }
  function startLabel() {
    var g = keptGame(TODAY, state.pick);
    return g && g.over ? 'See result' : g && levelStatus(g) ? 'Keep going' : 'Play';
  }
  function drawLevels() {
    var html = '', want = practiceDay();
    L.LEVELS.forEach(function (lv) {
      var on = lv.notes === state.pick;
      html += '<button type="button" class="lvl' + (on ? ' on' : '') + '" data-n="' + lv.notes + '" aria-pressed="' + on + '">' +
        '<span class="lvl-name"><b>' + lv.name + '</b><span>' + lv.notes + ' notes</span></span>' +
        '<span class="lvl-st">' + levelStatus(keptGame(TODAY, lv.notes)) + '</span></button>';
    });
    if (want) html += '<button type="button" id="practice">Practice day #' + want + '</button>';
    $('levels').innerHTML = html;
  }
  function showStart() {
    state.turn++;
    if (state.busy) { state.busy.drop(); state.busy = null; }
    if (state.cancelHold) { state.cancelHold(); state.cancelHold = null; }
    hush(); Core.fx.clear(); callHear(false);
    state.day = TODAY;
    drawHeader(); drawLevels(); show('start');
  }

  // ---------------------------------------------------------------- drawing: the result
  // The engraved bird, the verdict, the tune written on the wires, and the tries today's real players took.
  function drawResult() {
    var g = state.game, bird = L.birdFor(state.day), html = '', i, w;
    plateInto($('bigplate'), bird);
    $('headline').textContent = L.headline(g);
    $('score-n').textContent = '0';
    $('score-of').textContent = 'of ' + g.most;
    $('sung').innerHTML = 'Today\'s singer: <b>' + bird.name + '</b>';
    for (w = 0; w < L.WIRES; w++) html += '<i class="sw" style="top:calc(24px + ' + (L.WIRES - 1 - w) + ' * var(--step))"></i>';
    for (i = 0; i < g.tune.length; i++) html += A.BIRD.replace('<svg ', '<svg style="left:' + ((i + 0.5) * 100 / g.tune.length) + '%;top:calc(24px + ' + (L.WIRES - 1 - g.tune[i]) + ' * var(--step))" ');
    $('staff').innerHTML = html;
    drawBars();
    $('copy').textContent = 'Copy';
    Core.fx.countUp($('score-n'), g.tries, 600);
  }
  // The bars: how many of today's real players caught the tune at this level in each number of tries, the player's own
  // marked You. The numbers come from the shell (window.BirdsongHost) for today's own finish only. Too few players
  // and a line says so instead; no numbers at all (practice, a demo, the server out of reach) and the bars are left out.
  function realStats() {
    var h = window.BirdsongHost;
    return h && !state.practice && !Core.opts.demo && state.game && state.game.over ? h.stats(L.level(state.notes).id) : null;
  }
  function drawBars() {
    var g = state.game, st = realStats(), first = window.BirdsongHost ? window.BirdsongHost.first : 3, few = !!st && st.players < first,
        // the bars' box (68 or 76 px) less "You" and the try number, 20 px each
        tall = NARROW ? 28 : 36, caught = [], most = 0, html = '', i, me, sc;
    $('result').classList.toggle('alone', !st);
    $('result').classList.toggle('few', few);
    if (!st) { $('bars').innerHTML = ''; $('bars-label').textContent = ''; return; }
    if (few) { $('bars').innerHTML = ''; $('bars-label').textContent = 'You\'re one of the first to play today'; return; }
    sc = st.scores || {};
    for (i = 0; i < L.TRIES; i++) { caught[i] = (Number(sc['2:' + (i + 1)]) || 0) + (Number(sc['3:' + (i + 1)]) || 0); most = Math.max(most, caught[i]); }
    for (i = 0; i < L.TRIES; i++) {
      me = g.won && g.tries === i + 1;
      html += '<div class="col' + (me ? ' me' : '') + '">' + (me ? '<span class="who">You</span>' : '') + '<div class="bar" style="height:' + Math.max(3, Math.round(caught[i] / (most || 1) * tall)) + 'px"></div><span class="n">' + (i + 1) + '</span></div>';
    }
    $('bars').innerHTML = html;
    $('bars').setAttribute('aria-label', 'Players who caught the tune in one to six tries: ' + caught.join(', '));
    $('bars-label').textContent = st.players.toLocaleString('en-US') + ' played today: tries to catch it';
  }
  // The shell has new numbers (a finish came back) or a new day: redraw the bars if the result is drawn.
  window.BirdsongUI = { stats: function () { if (state.game && state.game.over) drawBars(); } };

  // ---------------------------------------------------------------- drawing: the shared screen
  // The flock, three birds to a note, on the wires of today's tune.
  function drawShared() {
    var g = state.game, n = g.tune.length, cw = colw(n), left = (Core.opts.w - n * cw) / 2,
        spread = Math.min(18, Math.round(cw * 0.3)), html = '<div class="pole l"></div><div class="pole r"></div>', w, c, k;
    function y(w) { return (L.WIRES - 1 - w) * 36 + 28; }
    for (w = 0; w < L.WIRES; w++) html += '<i class="wire" style="top:' + y(w) + 'px;height:' + (2 + (L.WIRES - 1 - w) * 0.4) + 'px"></i>';
    for (c = 0; c < g.tune.length; c++) for (k = -1; k <= 1; k++) {
      html += A.BIRD.replace('<svg ', '<svg data-c="' + c + '" style="left:' + (left + (c + 0.5) * cw + k * spread) + 'px;top:' + y(g.tune[c]) + 'px" ');
    }
    $('flock').innerHTML = html;
  }
  function flockSings() {
    var g = state.game;
    playTune(L.schedule(g.tune, g.scale), function (i) {
      Array.prototype.forEach.call($('flock').querySelectorAll('.bird[data-c="' + i + '"]'), function (b) { Core.fx.pop(b, { scale: 0.74, ms: 200 }); });
    });
  }

  // ---------------------------------------------------------------- moves
  // A tap while the marks are still landing brings them all forward, so it is answered at once.
  function endReveal() { var s = state.busy; if (s) { hush(); s.flush(); } }

  // One tap, one bird, one note: the bird perches and its wire rings at the wire's own pitch.
  function tapCell(b) {
    var c = +b.getAttribute('data-c'), w = +b.getAttribute('data-w'), g, col, r, mine;
    endReveal();
    g = state.game; col = g.cols[c];
    if (g.over) return;
    if (col.locked) {
      mine = cell(c, col.wire);
      if (col.wire === w) { hush(); pluck(L.semiOf(g, w)); hop(c, w); twang(w); }
      else { say(mine, 'Locked in'); Core.fx.shake(mine.querySelector('.tick'), 4, 300); }
      return;
    }
    if (col.struck[w]) { say(b, 'Already tried'); Core.fx.shake(b.querySelector('.cross'), 5, 320); return; }
    r = L.perch(g, c, w);
    if (!r.ok) return;
    state.game = r.state;
    keepToday();
    state.vis[c] = copyCol(r.state.cols[c]);
    paintCol(c);
    hush();
    pluck(L.semiOf(r.state, w)); hop(c, w); twang(w);
    refresh();
  }

  // Sing: the try is heard first, a pluck a beat. Then each new note is marked, left to right.
  function singNow() {
    var g, before, open = [], r, seq, t, c, firstRight = true, firstWrong = true;
    endReveal();
    g = state.game;
    if (g.over) return;
    if (!L.ready(g)) {
      c = L.firstEmpty(g);
      say(colCells(c), 'Perch a bird here');
      colCells(c).forEach(function (b) { var p = b.querySelector('.perch'); if (p) Core.fx.pop(p, { scale: 1.9, ms: 260 }); });
      return;
    }
    callHear(false);
    before = L.perched(g);
    for (c = 0; c < g.cols.length; c++) if (!g.cols[c].locked) open.push(c);
    r = L.sing(g);
    state.game = r.state;
    keepToday();
    // The hub hears of the end of the day before anything is celebrated.
    // Each level is its own variant, with its own stats; Medium is the plain one ('').
    if (r.over && !state.practice) {
      state.reported = { score: r.state.tries, mark: L.mark(r.state), share: L.shareLine(r.state), variant: L.level(state.notes).id };
      Core.report('done', state.reported);
    }
    seq = state.busy = makeSeq();
    refresh();
    playTune(L.schedule(before, g.scale), function (i, note) { hop(note.col, note.wire); twang(note.wire); });
    t = before.length * L.BEAT + 120;
    open.forEach(function (c) {
      seq.at(t, function (fast) {
        var hit = r.marks[c], b = cell(c, before[c]);
        state.vis[c] = copyCol(r.state.cols[c]);
        if (!hit && !fast) state.vis[c].leaving = before[c];      // the bird stays a moment under its cross
        paintCol(c);
        if (hit) {
          if (!fast) {
            Core.fx.pop(b.querySelector('.tick'), { scale: 1.7, ms: 240 });
            Core.fx.burst(b, { shape: 'image', images: state.feathers, count: 7, size: [10, 16], speed: [70, 190], gravity: 380, life: [380, 600], spin: 7 });
            Core.fx.ring(b, { color: A.CREAM, size: 18, to: 62, ms: 380, line: 4 });
            heard.push('right');
            Core.sound.climb('right', state.run, { vol: 0.7 });
            if (firstRight) say(b, 'In tune');
          }
          state.run++; firstRight = false;
        } else {
          if (!fast) {
            Core.fx.shake(b.querySelector('.bird'), 6, 320);
            sound('wrong', { vol: 0.5 });
            if (firstWrong) say(b, 'Wrong wire');
            seq.at(320, function () { if (state.vis[c]) { state.vis[c].leaving = null; paintCol(c); } });
          }
          state.run = 0; firstWrong = false;
        }
      });
      t += 140;
    });
    seq.at(t + 220, function () {
      state.busy = null;
      refresh();
      if (state.practice || !r.over) return;
      if (r.won) celebrate(); else holdThen(900);
    });
  }

  // The win: the five birds leave their wires, a flock lifts past them into a warming sky, and a real dawn chorus
  // is heard. It starts only once the tune is over, and a tap skips it.
  function celebrate() {
    hush();
    sound('win', { vol: 0.9 });
    Array.prototype.forEach.call($('board').querySelectorAll('.bird'), function (b, i) {
      var tick = b.parentNode.querySelector('.tick');
      b.style.transitionDelay = (i * 90) + 'ms'; b.classList.add('away');
      if (tick) { tick.style.transitionDelay = (i * 90) + 'ms'; tick.classList.add('away'); }
    });
    [22, 30, 40].forEach(function (size, k) {
      Core.fx.burst('#board', { shape: 'image', images: [state.flyers[k]], count: [26, 22, 16][k], size: size, speed: [150, 360], angle: -64, spread: 64,
        gravity: -30, drag: 0.994, life: [1500, 2300], spin: 0, hold: 0.6, area: true, stagger: 16, step: 1 });
    });
    Core.fx.confetti({ shapes: ['image'], images: state.feathers, count: 14, size: [12, 18], life: [1900, 2600] });
    holdThen(2400);
  }
  // The result comes after the celebration, or at a tap. On a demo address it comes at once, before the hold has handed back its cancel.
  function holdThen(ms) {
    var over = false, cancel = Core.fx.hold(ms, function () { over = true; toResult(); });
    state.cancelHold = over ? null : cancel;
  }
  function toResult() { state.cancelHold = null; Core.fx.clear(); drawResult(); show('result'); }

  // ---------------------------------------------------------------- a day
  // A day at a level (4, 5 or 6 notes). The shell hears of the day and its level, so its end screen shows that level's stats.
  function startDay(day, wait, n) {
    var turn = ++state.turn, kept;
    if (state.busy) { state.busy.drop(); state.busy = null; }
    if (state.cancelHold) { state.cancelHold(); state.cancelHold = null; }
    hush(); Core.fx.clear(); callHear(false);
    state.notes = n = L.level(n || state.notes).notes;
    kept = Core.opts.demo ? null : keptGame(day, n);
    state.day = day; state.game = kept || L.newGame(day, n); state.practice = false; state.started = true; state.run = 0; state.reported = null;
    frame.classList.remove('practice');
    drawHeader(); buildBoard(); buildDots(!!kept);
    Core.report('day', { day: day, variant: L.level(n).id });
    // A finished day reopens on its end screen; its finish was reported when it was played, so it is not again.
    if (kept && kept.over) {
      state.reported = { score: kept.tries, mark: L.mark(kept), share: L.shareLine(kept), variant: L.level(n).id };
      drawResult(); drawShared(); show('community');
      return;
    }
    show('play');
    // The bird plays the tune as the board opens. The dots step in with it, and stay.
    Core.soon(wait || 0, function () {
      if (state.turn !== turn || state.practice || state.view !== 'play') return;
      hearTune();
      // Judged a beat in, so that a first tap which has only just woken the sound is not taken for silence.
      if (!Core.still && !Core.sound.muted && !Core.sound.audible) Core.soon(L.BEAT, function () {
        if (state.turn === turn && !state.practice && state.view === 'play' && tuneSounding() && !Core.sound.muted && !Core.sound.audible) callHear(true);
      });
    });
  }

  // ---------------------------------------------------------------- the made-up game the demo pictures show
  function wrongWire(g, c) {
    for (var d = 1, w; d < g.wires; d++) {
      w = g.tune[c] + d; if (w < g.wires && !g.cols[c].struck[w]) return w;
      w = g.tune[c] - d; if (w >= 0 && !g.cols[c].struck[w]) return w;
    }
    return g.tune[c];
  }
  function scriptTry(g, wrong) {
    g.cols.forEach(function (col, c) { if (!col.locked) g = L.perch(g, c, wrong.indexOf(c) >= 0 ? wrongWire(g, c) : g.tune[c]).state; });
    return L.sing(g).state;
  }
  // Mid-game: one try marked, two birds perched for the next and one column still to fill.
  function demoPlay() {
    var g = scriptTry(state.game, PLAN[0]);
    g = L.perch(g, 1, g.tune[1]).state;
    g = L.perch(g, 2, wrongWire(g, 2)).state;
    state.game = g;
    buildBoard(); refresh();
  }
  function demoEnd(view) {
    var g = state.game;
    PLAN.forEach(function (wrong) { g = scriptTry(g, wrong); });
    state.game = g;
    buildBoard(); drawResult(); drawShared(); show(view);
  }

  // ---------------------------------------------------------------- the tutorial
  // A practice board of three wires and three notes that cannot be failed. Watch the dots step with the tune, perch a
  // bird for each note with the feather resting on a wire, then sing and mend the tune alone.
  // The feather leads to the right wire twice and to a wrong one last, so a struck-out note is seen and mended.
  function guide(c) { return c < 2 ? L.PRACTICE.tune[c] : 0; }
  function openTutorial() {
    var saved, two;
    if (state.tutor) return;
    endReveal();
    if (state.cancelHold) { state.cancelHold(); toResult(); }
    hush(); callHear(false);
    // Help can be asked for at any time, so the day as it stands is kept and given back.
    saved = state.started || state.view === 'start' ? { game: state.game, view: state.view, lit: state.dotsLit } : null;
    state.turn++;
    state.practice = true; state.run = 0;
    frame.classList.add('practice');
    state.game = L.practice();
    if (!saved) drawHeader();
    buildBoard(); buildDots(false); show('play');
    two = { say: 'Tap a wire for each note.', handAt: [0.5, 0.5],
      at: function () {
        var c = L.firstEmpty(state.game), list, all, tip;
        if (c < 0) c = state.game.cols.length - 1;
        list = [dotEl(c)].concat(colCells(c));
        all = Core.box(list); tip = Core.box(cell(c, guide(c)));
        two.handAt = [0.5, all.h ? (tip.cy - all.y) / all.h : 0.5];     // the point of the feather rests on the wire to tap
        return list;
      },
      done: function () { return L.ready(state.game); } };
    state.tutor = Core.tutorial({
      steps: [
        { at: '#dots', say: 'Watch the song go up and down.', wait: 'watch', lead: 500, ms: 1700, handAt: [0.12, 0.8], play: hearTune },
        two,
        { at: function () { return [$('dots'), $('board'), $('main')]; }, say: 'Sing, then fix any struck-out note.', hand: false,
          done: function () { return state.game.won && !state.busy; } }
      ],
      doneSay: 'Now copy today\'s tune.',
      go: saved && saved.view !== 'start' ? 'Back to the tune' : 'Pick a level',
      hand: A.HAND, tip: A.TIP,
      allow: '#sound',
      // The step sound is the same pluck. It is left out where a tune or the player's own note is already sounding.
      onStep: function (i) { if ((i === 1 && !tuneSounding()) || i === 3) sound('step', { vol: 0.5, semi: L.SEMI[2] }); },
      onDone: function () {
        state.tutor = null; state.practice = false;
        frame.classList.remove('practice');
        Core.tutorialSeen(SLUG);
        if (state.busy) { state.busy.drop(); state.busy = null; }
        hush();
        if (!saved || saved.view === 'start') { showStart(); return; }
        state.game = saved.game;
        buildBoard(); buildDots(saved.lit); show(saved.view);
        if (saved.view === 'play' && !saved.lit) hearTune();
      }
    });
  }

  // ---------------------------------------------------------------- taps: one listener
  frame.addEventListener('click', function (ev) {
    var b = ev.target.closest('button'), off;
    if (!b || b.closest('.tut')) return;
    if (b.parentNode === $('board')) { tapCell(b); return; }
    if (b.classList.contains('lvl')) {
      state.pick = +b.getAttribute('data-n');
      pluck(L.SEMI[state.pick - 1]);
      drawLevels(); show('start');
      return;
    }
    if (b.id === 'practice') { state.cursor = practiceDay(); startDay(state.cursor, 0, state.pick); return; }
    if (b.id === 'help') openTutorial();
    else if (b.id === 'sound') { off = Core.sound.toggle(); drawSound(); if (off) { hush(); callHear(false); } else pluck(L.SEMI[5]); }
    else if (b.id === 'hear') { callHear(false); endReveal(); if (state.view === 'community') flockSings(); else if (state.view === 'play' && !state.game.over) hearTune(); }
    else if (b.id === 'copy') { pluck(L.SEMI[0]); Core.copy(L.shareLine(state.game)).then(function (ok) { b.textContent = ok ? 'Copied' : 'Failed'; }); }
    else if (b.id === 'main') {
      if (state.view === 'play') singNow();
      else if (state.view === 'result') { drawShared(); show('community'); flockSings(); }
      else if (state.view === 'start') startDay(TODAY, 0, state.pick);
      else showStart();
    }
  });

  // ---------------------------------------------------------------- how the page opens: once the face and the sounds are in
  Core.ready.then(function () {
    var demo = Core.opts.demo;
    state.flyers = [A.flyer(A.INK, 44), A.flyer(A.INK, 60), A.flyer(A.NEAR, 80)];
    state.feathers = [A.feather(A.CREAM), A.feather(A.SUN), A.feather(A.INK)];
    $('sun').insertAdjacentHTML('afterbegin', A.rays(9));
    drawSound();
    if (Core.wantsTutorial(SLUG)) { openTutorial(); return; }
    // A reopened post gives back the level last played today, as it was; otherwise the first screen, Medium chosen.
    var k = demo ? null : keptAll(), last = k && k.last != null && keptGame(TODAY, L.level(k.last).notes) ? L.level(k.last).notes : 0;
    if (last) { state.pick = last; startDay(TODAY, 400, last); }
    else if (demo === 'play' || demo === 'result' || demo === 'community') startDay(TODAY, 400, 5);
    else showStart();
    if (demo === 'play') demoPlay();
    if (demo === 'result' || demo === 'community') demoEnd(demo);
    if (demo === 'selftest') selftest();
  });

  // ---------------------------------------------------------------- the self-test: every screen, by real taps
  function selftest() {
    Core.selftest(function (step, expect) {
      function clean(o) { var bad = Core.audit(o); expect(!bad.length, bad.join('; ')); }
      function words(s) { return s.split(/\s+/).filter(Boolean).length; }
      function tap(c, w) { cell(c, w).click(); }
      function has(c, w, sel) { return !!cell(c, w).querySelector(sel); }
      function birds() { return $('board').querySelectorAll('.bird').length; }
      function count(id, sel) { return $(id).querySelectorAll(sel).length; }
      var day = state.day, tut, n;
      function levelCard(notes) { return $('levels').querySelector('.lvl[data-n="' + notes + '"]'); }

      // Inside the daily shell the page is hidden until the shell has booted, so the screens are measured after that.
      step('the page is shown', function () {
        return new Promise(function (done) {
          (function look() { if (document.body.classList.contains('booting')) window.setTimeout(look, 50); else done(); })();
        });
      });
      step('the levels', function () {
        expect(state.view === 'start' && !$('levels').hidden && $('board').hidden, 'the page did not open on the levels');
        expect(count('levels', '.lvl') === 3 && levelCard(5).classList.contains('on') && count('levels', '.lvl.on') === 1, 'Medium is not the one level chosen');
        expect(/Easy\s*4 notes/.test(levelCard(4).textContent) && /Medium\s*5 notes/.test(levelCard(5).textContent) && /Hard\s*6 notes/.test(levelCard(6).textContent), 'a level does not say its number of notes');
        expect($('main').textContent === 'Play' && $('dayno').textContent === '#' + day, 'the first screen has no Play, or the wrong day');
        expect(!!$('practice') === (day > 1), 'the practice button is wrong for day ' + day);
        clean({ words: 24, goal: true });
        levelCard(6).click();
        expect(levelCard(6).classList.contains('on') && !levelCard(5).classList.contains('on'), 'Hard could not be chosen');
        clean({ words: 24, goal: true });
        levelCard(5).click();
        heard.length = 0;
        $('main').click();
        expect(state.view === 'play' && state.notes === 5, 'Play did not open Medium');
      });
      step('first screen', function () {
        var bird = L.birdFor(day);
        expect(words($('goal').textContent) <= 8, 'the goal line is over eight words');
        expect($('name').textContent === 'Birdsong' && $('dayno').textContent === '#' + day, 'the name or the day is missing');
        expect($('singer').textContent === 'Today\'s singer' && $('singer-name').textContent.toLowerCase() === bird.name, 'the singer is not named beside the name');
        expect($('plate').style.backgroundImage.indexOf(bird.file) > 0, 'the plate does not show the day\'s bird');
        expect(count('board', 'button') === 30 && count('board', '.perch') === 30, 'the board is not six wires by five columns of open perches');
        expect(count('dots', '.dot.on') === 5, 'the five shape dots are not on screen');
        expect($('main').classList.contains('wait'), 'Sing looks ready with no birds perched');
        expect(heard.join() === 'tune', 'the board did not open on the tune, played once: ' + heard.join());
        clean({ words: 16, goal: true });
      });
      step('every singer fits beside the plate', function () {
        L.BIRDS.forEach(function (b) {
          $('singer-name').textContent = capital(b.name);
          var box = Core.box($('title'));
          expect(box.x + box.w <= Core.opts.w - 4, b.name + ' runs off the frame');
          clean({ words: 16, goal: true });
        });
        drawHeader();
      });
      step('one tap is one bird and one note', function () {
        n = heard.length;
        tap(0, 2);
        expect(heard.length === n + 1 && heard[n] === 'tap', 'a tap on a perch did not sound one note');
        expect(has(0, 2, '.bird') && birds() === 1, 'the bird did not perch');
        tap(0, 4);
        expect(has(0, 4, '.bird') && !has(0, 2, '.bird') && birds() === 1 && heard.length === n + 2, 'the bird did not move to the new wire');
        $('main').click();
        expect(state.game.tries === 0 && heard.length === n + 2, 'Sing with four empty columns was counted, or made a sound');
        clean({ words: 16, goal: true });
      });
      step('a try is marked right or wrong, in shapes', function () {
        var t = state.game.tune, wrong = [], c;
        tap(0, t[0]);
        for (c = 1; c < 5; c++) { wrong[c] = wrongWire(state.game, c); tap(c, wrong[c]); }
        expect(!$('main').classList.contains('wait') && $('sun').classList.contains('ready'), 'Sing is not ready with five birds perched');
        n = heard.length;
        $('main').click();
        expect(state.game.tries === 1 && !state.busy, 'the try was not counted');
        expect(heard.slice(n).join() === 'tune,right,wrong,wrong,wrong,wrong', 'the try was not heard as one tune, then one mark a note: ' + heard.slice(n).join());
        expect(has(0, t[0], '.bird') && has(0, t[0], '.tick'), 'the right bird is not locked with a tick');
        for (c = 1; c < 5; c++) expect(has(c, wrong[c], '.cross') && !has(c, wrong[c], '.bird'), 'the wrong wire in column ' + c + ' is not struck out');
        expect(birds() === 1 && $('tries').textContent === '2/6' && $('main').classList.contains('wait'), 'the board after one try is wrong');
        n = heard.length;
        tap(1, wrong[1]);
        expect(!has(1, wrong[1], '.bird') && heard.length === n, 'a struck wire took a bird, or made a sound');
        tap(0, (t[0] + 1) % 6);
        expect(birds() === 1 && has(0, t[0], '.bird') && heard.length === n, 'a locked bird was moved');
        tap(0, t[0]);
        expect(heard.length === n + 1 && state.game.cols[0].locked, 'a locked bird does not ring its own note');
        clean({ words: 16, goal: true, minGoal: 18 });
      });
      step('help keeps the day', function () {
        var before = state.game;
        $('help').click();
        expect(frame.querySelector('.tut') && state.practice && count('board', 'button') === 9, 'help did not open the practice board');
        frame.querySelector('.tut-skip').click();
        expect(!frame.querySelector('.tut') && !state.practice && state.game === before, 'help did not give the day back');
        expect(count('board', '.cross') === 4 && count('board', '.tick') === 1 && $('tries').textContent === '2/6' && count('dots', '.dot.on') === 5, 'the marks, the count or the dots did not come back');
        clean({ words: 16, goal: true, minGoal: 18 });
      });
      step('the day, found from the dots and the marks alone', function () {
        var guard = 0, g;
        while (!state.game.over && guard++ < 8) {
          g = L.deafGuess(L.viewOf(state.game));
          g.forEach(function (w, c) { if (!state.game.cols[c].locked) tap(c, w); });
          $('main').click();
        }
        expect(state.game.won && state.game.tries <= 6, 'dots and marks alone did not find the tune inside six tries');
        expect(state.view === 'result' && !$('result').hidden && $('board').hidden, 'the result did not open');
        expect(state.reported && state.reported.score === state.game.tries && state.reported.mark === L.mark(state.game), 'the day was not reported with its score and its mark');
        expect(heard[heard.length - 1] === 'win' && heard.indexOf('win') === heard.length - 1, 'the dawn chorus was not the last thing heard, once, after the tune');
        expect($('headline').textContent === L.headline(state.game) && $('score-n').textContent === String(state.game.tries), 'the verdict or the score is wrong');
        expect($('sung').textContent === 'Today\'s singer: ' + L.birdFor(day).name && $('bigplate').style.backgroundImage.indexOf(L.birdFor(day).file) > 0, 'the singer is not named and shown on the result');
        expect(count('staff', '.bird') === 5, 'the tune is not drawn');
        clean({ words: 24 });
      });
      step('the bars are real players or nothing', function () {
        var host = window.BirdsongHost, st = null, sc = {};
        window.BirdsongHost = { first: 3, stats: function () { return st; } };
        state.demoWas = Core.opts.demo; Core.opts.demo = '';
        sc['3:' + state.game.tries] = 1; sc['2:5'] = 1240; sc['3:2'] = 980; sc['1:6'] = 198;
        st = { players: 2419, scores: sc };
        drawBars();
        expect(count('bars', '.col') === 6 && count('bars', '.col.me .who') === 1 && $('bars').querySelector('.col.me .who').textContent === 'You', 'the bars do not mark You');
        expect($('bars-label').textContent === '2,419 played today: tries to catch it', 'the bars label is ' + $('bars-label').textContent);
        clean({ words: 30 }); // real bars need their label and "You": six words more than the card alone
        st = { players: 2, scores: { '3:2': 2 } };
        drawBars();
        expect(count('bars', '.col') === 0 && $('bars-label').textContent === 'You\'re one of the first to play today', 'too few players still drew bars');
        clean({ words: 24 });
        st = null;
        drawBars();
        expect(count('bars', '.col') === 0 && $('result').classList.contains('alone'), 'with no numbers the bars were drawn');
        expect(!/sample/.test(frame.textContent), 'the page still speaks of sample players');
        clean({ words: 24 });
        window.BirdsongHost = host; Core.opts.demo = state.demoWas;
        drawBars();
      });
      step('every singer and every verdict fits the result', function () {
        var was = $('sung').innerHTML, head = $('headline').textContent;
        L.BIRDS.forEach(function (b) {
          $('sung').innerHTML = 'Today\'s singer: <b>' + b.name + '</b>';
          expect(Core.lines($('sung')) <= 2, b.name + ' takes more than two lines on the result');
          clean({ words: 24 });
        });
        ['Note perfect', 'Sweetly sung', 'Tune caught', 'Flown away'].forEach(function (h) { $('headline').textContent = h; clean({ words: 24 }); });
        $('copy').textContent = 'Copied';
        clean({ words: 24 });
        $('copy').textContent = 'Copy'; $('sung').innerHTML = was; $('headline').textContent = head;
        expect(/^Birdsong #\d+: [1-6]\/6( [♪×]{5})+$/.test(L.shareLine(state.game)), 'the line to copy is not in its shape: ' + L.shareLine(state.game));
      });
      step('help on the result', function () {
        $('help').click();
        expect(frame.querySelector('.tut') && state.practice && !$('board').hidden, 'help did not open on the result');
        tap(0, 0);
        expect(has(0, 0, '.bird'), 'the practice board did not take a tap once the day was over');
        frame.querySelector('.tut-skip').click();
        expect(!frame.querySelector('.tut') && state.view === 'result' && state.game.over && !$('result').hidden && $('board').hidden, 'help did not give the result back');
        clean({ words: 24 });
      });
      step('shared screen', function () {
        n = heard.length;
        $('main').click();
        expect(state.view === 'community' && heard.slice(n).join() === 'tune', 'the shared screen did not open on the flock singing the tune once');
        expect(count('flock', '.bird') === 15, 'the flock is not three birds to a note');
        expect($('share').textContent === 'The whole flock sings the tune you copied.', 'the line under the flock is missing');
        expect($('thread').textContent === 'Did you play by ear or by the dots?', 'the thread line is missing');
        clean({ words: 24 });
        n = heard.length;
        $('hear').click();
        expect(heard.slice(n).join() === 'tune', 'Hear again did not play the tune once');
      });
      step('practice day', function () {
        var want = practiceDay();
        expect($('main').textContent === 'Levels', 'the shared screen has no way back to the levels');
        $('main').click();
        expect(state.view === 'start' && levelCard(5).classList.contains('on'),'Levels did not open the first screen');
        if (!want) { expect(state.day === day && !$('practice'), 'the first day offers another day'); return; }
        $('practice').click();
        expect(state.day === want && want < day && state.view === 'play' && state.game.tries === 0 && !state.game.over && birds() === 0, 'the practice day did not start');
        expect($('dayno').textContent === '#' + state.day + ' · Practice' && $('tries').textContent === '1/6' && count('dots', '.dot.on') === 5, 'the practice day is not drawn fresh');
        clean({ words: 17, goal: true });   // the title says Practice, one word more
      });
      step('tutorial: watch', function () {
        $('help').click();
        tut = frame.querySelector('.tut');
        expect(tut && tut.getAttribute('data-wait') === 'watch' && !frame.querySelector('.tut-next').hidden, 'the watched step has no Next button when still');
        expect(words(frame.querySelector('.tut-say').textContent) <= 8, 'the first step is over eight words');
        expect(count('board', 'button') === 9 && count('dots', '.dot.on') === 3, 'the practice tune was not shown on three dots');
        clean();
      });
      step('tutorial: try', function () {
        frame.querySelector('.tut-next').click();
        expect(tut.getAttribute('data-step') === '2', 'the second step did not open');
        clean();
        tap(1, 2);
        expect(birds() === 0, 'a tap off the column pointed at got through');
        tap(0, guide(0));
        return Core.wait(30).then(function () {
          expect(birds() === 1 && tut.getAttribute('data-step') === '2', 'the first practice bird did not perch');
          clean();
          tap(1, guide(1));
          return Core.wait(30);
        }).then(function () { tap(2, guide(2)); return Core.wait(30); });
      });
      step('tutorial: finish', function () {
        expect(tut.getAttribute('data-step') === '3' && birds() === 3, 'three perched birds did not open the last step');
        clean();
        $('main').click();
        expect(state.game.tries === 1 && has(0, 0, '.tick') && has(1, 2, '.tick') && has(2, 0, '.cross'), 'the practice try was not marked with two ticks and a cross');
        clean();
        tap(2, 0);
        expect(!has(2, 0, '.bird'), 'the struck practice wire took a bird');
        tap(2, 1);
        $('main').click();
        expect(state.game.won, 'the practice tune was not finished');
        return Core.wait(40);
      });
      step('tutorial: back to the day', function () {
        expect(tut.getAttribute('data-step') === 'go' && frame.querySelector('.tut-go'), 'no button back to the day');
        clean();
        // Help was asked for on a practice day, or on day 1 (which has none) on the first screen.
        var back = practiceDay() ? 'Back to the tune' : 'Pick a level';
        expect(frame.querySelector('.tut-go').textContent === back, 'the last button does not say ' + back);
        frame.querySelector('.tut-go').click();
        expect(!frame.querySelector('.tut') && !state.practice, 'the tutorial did not close');
        if (back === 'Pick a level') expect(state.view === 'start' && !$('levels').hidden, 'the first screen did not come back after the tutorial');
        else expect(count('board', 'button') === 30 && state.game.tries === 0, 'the day did not come back after the tutorial');
        clean({ words: 24, goal: true });
      });
      [[6, 'Hard'], [4, 'Easy']].forEach(function (lv) {
        step(lv[1] + ': the board fits', function () {
          showStart();
          levelCard(lv[0]).click();
          $('main').click();
          expect(state.view === 'play' && state.game.tune.length === lv[0], lv[1] + ' did not open with ' + lv[0] + ' notes');
          expect(count('board', 'button') === 6 * lv[0] && count('dots', '.dot') === lv[0], lv[1] + ' is not six wires by ' + lv[0] + ' columns');
          clean({ words: 16, goal: true });
          tap(0, 2); tap(lv[0] - 1, 4);
          clean({ words: 16, goal: true });
        });
      });
    });
  }
})();
