'use strict';
/* Color Guess — original PewPlay game.
   Read a colour code (RGB or hex), or see a swatch in Reverse, and pick the
   match. Colour is never the only clue: channel bars with values, a plain-words
   description, a dominant-channel badge on every option and per-channel
   "more / less" feedback after a wrong pick keep it playable colour-blind.
   Zero-bar HUD: mode panel top-left, big scoreboard top-centre, red
   fullscreen + hints/pause/sound/end top-right (fullscreen also in menu). */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var ROUNDS = 10;
  var LETTERS = 'ABCDEF';
  var CHANNELS = ['Red', 'Green', 'Blue'];

  /* ---------- storage ---------- */
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem('color-guess:' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem('color-guess:' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } }
  };

  /* ---------- seeded rng (deterministic scenes for tests/screenshots) ---------- */
  var rngState = (Math.random() * 4294967296) >>> 0;
  function rand() {
    rngState = (rngState + 0x6D2B79F5) >>> 0;
    var t = rngState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function ri(a, b) { return a + Math.floor(rand() * (b - a + 1)); }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rand() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  /* ---------- colour helpers ---------- */
  function clamp255(v) { return Math.max(0, Math.min(255, Math.round(v))); }
  function css(c) { return 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')'; }
  function hex(c) { return '#' + c.map(function (v) { return ('0' + v.toString(16)).slice(-2); }).join('').toUpperCase(); }
  function dist(a, b) { var d0 = a[0] - b[0], d1 = a[1] - b[1], d2 = a[2] - b[2]; return Math.sqrt(d0 * d0 + d1 * d1 + d2 * d2); }
  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360 / 360; s /= 100; l /= 100;
    function f(p, q, t) {
      if (t < 0) t += 1; if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    }
    if (s === 0) { var g = clamp255(l * 255); return [g, g, g]; }
    var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    return [clamp255(f(p, q, h + 1 / 3) * 255), clamp255(f(p, q, h) * 255), clamp255(f(p, q, h - 1 / 3) * 255)];
  }
  function rgbToHsl(c) {
    var r = c[0] / 255, g = c[1] / 255, b = c[2] / 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, h = 0, s = 0;
    if (mx !== mn) {
      var d = mx - mn;
      s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      if (mx === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
      else if (mx === g) h = ((b - r) / d + 2) * 60;
      else h = ((r - g) / d + 4) * 60;
    }
    return [h, s * 100, l * 100];
  }
  var HUE_NAMES = [[15, 'red'], [45, 'orange'], [70, 'yellow'], [150, 'green'], [195, 'teal'], [255, 'blue'], [290, 'purple'], [345, 'pink'], [361, 'red']];
  function describe(c) {
    var hsl = rgbToHsl(c), h = hsl[0], s = hsl[1], l = hsl[2], name = 'grey';
    if (s >= 10) { for (var i = 0; i < HUE_NAMES.length; i++) if (h < HUE_NAMES[i][0]) { name = HUE_NAMES[i][1]; break; } }
    var vivid = s < 10 ? '' : s < 32 ? 'muted ' : s > 78 ? 'vivid ' : '';
    var light = l < 26 ? 'dark ' : l > 74 ? 'pale ' : l > 60 ? 'light ' : '';
    var sorted = [0, 1, 2].sort(function (a, b) { return c[b] - c[a]; });
    var mix;
    if (c[sorted[0]] - c[sorted[2]] < 24) mix = 'all three channels close';
    else if (c[sorted[0]] - c[sorted[1]] < 24) mix = 'mostly ' + CHANNELS[sorted[0]].toLowerCase() + ' + ' + CHANNELS[sorted[1]].toLowerCase();
    else mix = 'mostly ' + CHANNELS[sorted[0]].toLowerCase();
    return 'A ' + light + vivid + name + ' · ' + mix;
  }
  function dominant(c) {
    var sorted = [0, 1, 2].sort(function (a, b) { return c[b] - c[a]; });
    if (c[sorted[0]] - c[sorted[1]] < 18) return 'mix';
    return 'RGB'[sorted[0]];
  }

  function makeTarget() {
    /* Pleasing, readable colours: never near-black, near-white or muddy grey. */
    return hslToRgb(ri(0, 359), ri(38, 92), ri(30, 68));
  }
  function makeOptions(target, count, difficulty) {
    var opts = [target], guard = 0;
    while (opts.length < count && guard++ < 4000) {
      var cand;
      if (difficulty === 'close') {
        cand = target.map(function (v) { return clamp255(v + (rand() < 0.5 ? -1 : 1) * ri(18, 72)); });
        var d = dist(cand, target);
        if (d < 42 || d > 125) continue;
      } else {
        cand = makeTarget();
        if (dist(cand, target) < 135) continue;
      }
      var ok = true;
      for (var i = 0; i < opts.length; i++) if (dist(cand, opts[i]) < (difficulty === 'close' ? 30 : 80)) { ok = false; break; }
      if (ok) opts.push(cand);
    }
    /* Fallback (practically unreachable): nudge channels until distinct. */
    while (opts.length < count) {
      var f = target.map(function (v, i) { return clamp255(v + (opts.length * 47 + i * 31) % 160 - 80); });
      if (opts.every(function (o) { return dist(o, f) > 12; })) opts.push(f); else target = target.slice();
    }
    return shuffle(opts);
  }

  /* ---------- sound (WebAudio, generated) ---------- */
  var audioCtx = null;
  function tone(freq, t0, dur, type, gain) {
    if (S.muted) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      var o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type || 'sine'; o.frequency.value = freq;
      var t = audioCtx.currentTime + (t0 || 0);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain || 0.14, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.16));
      o.connect(g); g.connect(audioCtx.destination);
      o.start(t); o.stop(t + (dur || 0.16) + 0.05);
    } catch (e) { /* no audio */ }
  }
  var sfx = {
    pick: function () { tone(520, 0, 0.08, 'triangle', 0.08); },
    wrong: function () { tone(196, 0, 0.18, 'triangle', 0.12); tone(147, 0.07, 0.2, 'triangle', 0.1); },
    right: function (streak) { var base = 523 * Math.pow(2, Math.min(streak, 8) / 12); tone(base, 0, 0.14, 'triangle', 0.13); tone(base * 1.25, 0.07, 0.14, 'triangle', 0.13); tone(base * 1.5, 0.14, 0.22, 'triangle', 0.13); },
    reveal: function () { tone(330, 0, 0.16, 'sine', 0.1); },
    finish: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, i * 0.11, 0.24, 'triangle', 0.13); }); }
  };

  /* ---------- state ---------- */
  var S = {
    screen: 'start',           // start | playing | paused | done
    mode: store.get('mode', 'rgb'),
    difficulty: store.get('difficulty', 'easy'),
    hints: store.get('hints', true),
    muted: store.get('muted', false),
    score: 0, round: 0, streak: 0, bestStreak: 0, firstTry: 0, picks: 0, solved: 0,
    target: null, options: [], answer: -1, attempts: 0, roundDone: false,
    roundStart: 0, pausedAt: 0, lastPoints: 0
  };
  function bestKey() { return 'best-' + S.mode + '-' + S.difficulty; }
  function best() { return store.get(bestKey(), 0); }

  /* ---------- UI refs ---------- */
  var el = {};
  ['play', 'start', 'overlay', 'stat-score', 'stat-round', 'stat-streak',
   'prompt-label', 'prompt-code', 'prompt-swatch', 'prompt-desc', 'bars', 'feedback',
   'options', 'btn-next', 'btn-skip', 'btn-hints', 'btn-sound', 'record', 'live',
   'ov-title', 'ov-text', 'ov-primary', 'ov-secondary', 'hud-mode', 'hud-mode-name', 'hud-mode-sub', 'scoreboard'].forEach(function (id) { el[id] = $(id); });

  function syncSeg(attr, value) {
    document.querySelectorAll('[data-' + attr + ']').forEach(function (b) {
      var on = b.getAttribute('data-' + attr) === value;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  function syncToggles() {
    el['btn-hints'].setAttribute('aria-pressed', S.hints ? 'true' : 'false');
    el['btn-hints'].setAttribute('aria-label', S.hints ? 'Channel hints on' : 'Channel hints off');
    el['btn-sound'].setAttribute('aria-pressed', S.muted ? 'false' : 'true');
    el['btn-sound'].setAttribute('aria-label', S.muted ? 'Sound off' : 'Sound on');
  }
  function syncRecord() {
    var b = best(), games = store.get('games', 0);
    var modeName = { rgb: 'RGB', hex: 'Hex', reverse: 'Reverse' }[S.mode];
    var diffName = S.difficulty === 'close' ? 'close shades' : 'far apart';
    el.record.textContent = b > 0
      ? 'Best ' + modeName + ' (' + diffName + '): ' + b + ' points' + (games ? ' · ' + games + (games === 1 ? ' game' : ' games') + ' played' : '')
      : 'Ten rounds per game. First-try picks build your streak — how many can you read at a glance?';
  }
  function syncStats() {
    el['stat-score'].textContent = S.score;
    el['stat-round'].textContent = Math.min(S.round, ROUNDS) + '/' + ROUNDS;
    el['stat-streak'].textContent = '×' + S.streak;
    el['stat-streak'].classList.toggle('hot', S.streak >= 3);
    var modeName = { rgb: 'RGB', hex: 'Hex', reverse: 'Reverse' }[S.mode];
    el['hud-mode-name'].textContent = modeName + ' · ' + (S.difficulty === 'close' ? 'Close shades' : 'Far apart');
    el['hud-mode-sub'].textContent = 'Ten rounds · best ' + Math.max(best(), S.score);
  }

  function show(screen) {
    S.screen = screen;
    el.start.classList.toggle('hidden', screen !== 'start');
    el.play.classList.toggle('hidden', screen === 'start');
    el.overlay.classList.toggle('hidden', !(screen === 'paused' || screen === 'done'));
    var inGame = screen !== 'start';
    el['hud-mode'].classList.toggle('hidden', !inGame);
    el.scoreboard.classList.toggle('hidden', !inGame);
    document.querySelectorAll('.topbar .in-game').forEach(function (b) { b.classList.toggle('hidden', !inGame); });
    if (screen === 'start') syncRecord();
  }

  /* ---------- round flow ---------- */
  function startGame(mode, difficulty, seed) {
    if (mode) S.mode = mode;
    if (difficulty) S.difficulty = difficulty;
    if (typeof seed === 'number') rngState = seed >>> 0;
    store.set('mode', S.mode); store.set('difficulty', S.difficulty);
    S.score = 0; S.round = 0; S.streak = 0; S.bestStreak = 0; S.firstTry = 0; S.picks = 0; S.solved = 0;
    show('playing');
    nextRound();
  }
  function nextRound() {
    if (S.round >= ROUNDS) return finish();
    S.round++;
    S.target = makeTarget();
    var count = S.mode === 'reverse' ? 4 : 6;
    S.options = makeOptions(S.target, count, S.difficulty);
    S.answer = S.options.indexOf(S.target);
    S.attempts = 0; S.roundDone = false; S.lastPoints = 0;
    S.roundStart = performance.now();
    renderRound();
    syncStats();
  }
  function codeText(c) {
    return S.mode === 'hex' ? hex(c) : 'RGB(' + c[0] + ', ' + c[1] + ', ' + c[2] + ')';
  }
  function renderRound() {
    var reverse = S.mode === 'reverse';
    el['prompt-label'].textContent = reverse ? 'Which code is this colour?' : 'Which circle is this colour?';
    el['prompt-swatch'].classList.toggle('hidden', !reverse);
    el['prompt-code'].classList.toggle('hidden', reverse);
    if (reverse) {
      el['prompt-swatch'].style.background = css(S.target);
      el['prompt-swatch'].setAttribute('aria-label', 'Target colour: ' + describe(S.target).toLowerCase());
    } else {
      el['prompt-code'].textContent = codeText(S.target);
    }
    el['prompt-desc'].textContent = S.hints ? describe(S.target) : '';
    el.bars.classList.toggle('hidden', !S.hints);
    ['r', 'g', 'b'].forEach(function (k, i) {
      $('bar-' + k).style.width = (S.target[i] / 255 * 100) + '%';
      /* Numbers only in RGB mode, where the code already shows them. */
      $('num-' + k).textContent = S.mode === 'rgb' ? S.target[i] : '';
    });
    el.feedback.className = '';
    el.feedback.textContent = S.hints
      ? 'Badges show each option’s strongest channel. First try is worth 100 + speed bonus.'
      : 'First try is worth 100 + speed bonus. Press H for channel hints.';
    el['btn-next'].classList.add('hidden');
    el['btn-skip'].classList.remove('hidden');
    el['btn-next'].textContent = S.round >= ROUNDS ? 'See results →' : 'Next colour →';

    el.options.className = reverse ? 'reverse' : '';
    el.options.innerHTML = '';
    S.options.forEach(function (c, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.dataset.index = i;
      if (reverse) {
        b.className = 'code-card';
        b.innerHTML = '<span class="letter">OPTION ' + LETTERS[i] + ' · KEY ' + (i + 1) + '</span>' + codeText(c);
        b.setAttribute('aria-label', 'Option ' + LETTERS[i] + ': ' + codeText(c));
      } else {
        b.className = 'opt';
        b.style.background = css(c);
        var dom = dominant(c);
        b.innerHTML = '<span class="letter">' + LETTERS[i] + '</span>' +
          (S.hints ? '<span class="dom" aria-hidden="true">' + (dom === 'mix' ? 'mix' : dom + '↑') + '</span>' : '');
        b.setAttribute('aria-label', 'Option ' + LETTERS[i] + ', colour circle' + (S.hints ? ', strongest channel ' + (dom === 'mix' ? 'mixed' : CHANNELS['RGB'.indexOf(dom)]) : ''));
      }
      b.addEventListener('click', function () { pick(i); });
      el.options.appendChild(b);
    });
    el.live.textContent = 'Round ' + S.round + ' of ' + ROUNDS + '. ' +
      (reverse ? 'Target swatch. ' + describe(S.target) + '.' : 'Target ' + codeText(S.target) + '. ' + describe(S.target) + '.');
  }

  function channelFeedback(picked) {
    var chips = CHANNELS.map(function (name, i) {
      var d = S.target[i] - picked[i];
      if (Math.abs(d) <= 12) return '<span class="chip">' + name + ' ✓ spot on</span>';
      return '<span class="chip">' + name + (d > 0 ? ' ▲ needs more' : ' ▼ needs less') + '</span>';
    });
    return 'Not that one — compared with your pick, the target has:<br>' + chips.join('');
  }

  function pick(i) {
    if (S.screen !== 'playing' || S.roundDone) return;
    var btn = el.options.children[i];
    if (!btn || btn.disabled) return;
    S.picks++; S.attempts++;
    if (i === S.answer) {
      S.roundDone = true; S.solved++;
      var secs = (performance.now() - S.roundStart) / 1000;
      var base = S.attempts === 1 ? 100 : S.attempts === 2 ? 60 : S.attempts === 3 ? 35 : 15;
      var speed = S.attempts === 1 ? Math.max(0, Math.round(50 - secs * 3.5)) : 0;
      S.lastPoints = base + speed;
      S.score += S.lastPoints;
      if (S.attempts === 1) { S.streak++; S.firstTry++; S.bestStreak = Math.max(S.bestStreak, S.streak); }
      else S.streak = 0;
      btn.classList.add('right');
      if (S.mode !== 'reverse') btn.insertAdjacentHTML('beforeend', '<span class="mark" aria-hidden="true">✓</span>');
      Array.prototype.forEach.call(el.options.children, function (b) { b.disabled = true; });
      el.feedback.className = 'good';
      el.feedback.innerHTML = (S.attempts === 1 ? 'First try! ' : 'Found it! ') +
        '<strong>+' + S.lastPoints + '</strong> — ' + codeText(S.target) + ' is ' + describe(S.target).toLowerCase() + '.' +
        (S.streak >= 2 ? ' Streak ×' + S.streak + '.' : '');
      el.live.textContent = 'Correct. Plus ' + S.lastPoints + ' points.';
      sfx.right(S.streak);
      endRoundUI();
    } else {
      btn.disabled = true;
      btn.classList.add('wrong');
      if (S.mode !== 'reverse') btn.insertAdjacentHTML('beforeend', '<span class="mark" aria-hidden="true">✕</span>');
      S.streak = 0;
      el.feedback.className = 'bad';
      el.feedback.innerHTML = channelFeedback(S.options[i]);
      el.live.textContent = 'Wrong. ' + el.feedback.textContent;
      sfx.wrong();
    }
    syncStats();
  }

  function skip() {
    if (S.screen !== 'playing' || S.roundDone) return;
    S.roundDone = true; S.streak = 0; S.lastPoints = 0;
    var btn = el.options.children[S.answer];
    btn.classList.add('right');
    if (S.mode !== 'reverse') btn.insertAdjacentHTML('beforeend', '<span class="mark" aria-hidden="true">✓</span>');
    Array.prototype.forEach.call(el.options.children, function (b) { b.disabled = true; });
    el.feedback.className = '';
    el.feedback.innerHTML = 'It was option <strong>' + LETTERS[S.answer] + '</strong> — ' + codeText(S.target) +
      ', ' + describe(S.target).toLowerCase() + '. No points this round.';
    el.live.textContent = 'Revealed: option ' + LETTERS[S.answer] + ', ' + codeText(S.target) + '.';
    sfx.reveal();
    endRoundUI();
    syncStats();
  }

  function endRoundUI() {
    el['btn-skip'].classList.add('hidden');
    el['btn-next'].classList.remove('hidden');
    el['btn-next'].focus({ preventScroll: true });
  }

  function finish() {
    var isBest = S.score > best();
    if (isBest) store.set(bestKey(), S.score);
    store.set('games', store.get('games', 0) + 1);
    var acc = S.picks ? Math.round(S.solved / S.picks * 100) : 0;
    el['ov-title'].textContent = isBest ? 'New best score!' : 'Game over';
    el['ov-text'].innerHTML =
      '<strong>' + S.score + ' points</strong> · ' + S.solved + '/' + ROUNDS + ' colours found<br>' +
      'First-try hits: ' + S.firstTry + ' · Best streak: ×' + S.bestStreak + ' · Accuracy: ' + acc + '%<br>' +
      'Best in this mode: ' + best() + ' points.';
    el['ov-primary'].textContent = 'Play again';
    el['ov-secondary'].textContent = 'Change mode';
    show('done');
    sfx.finish();
    el['ov-primary'].focus({ preventScroll: true });
  }

  function pause() {
    if (S.screen !== 'playing') return;
    S.pausedAt = performance.now();
    el['ov-title'].textContent = 'Paused';
    el['ov-text'].innerHTML = 'Round ' + S.round + ' of ' + ROUNDS + ' · ' + S.score + ' points · streak ×' + S.streak + '.<br>The speed bonus clock is stopped.';
    el['ov-primary'].textContent = 'Resume';
    el['ov-secondary'].textContent = 'Restart';
    show('paused');
    el['ov-primary'].focus({ preventScroll: true });
  }
  function resume() {
    if (S.screen !== 'paused') return;
    S.roundStart += performance.now() - S.pausedAt;
    show('playing');
  }
  function toMenu() { syncSeg('mode', S.mode); syncSeg('diff', S.difficulty); show('start'); }

  /* ---------- wiring ---------- */
  document.querySelectorAll('[data-mode]').forEach(function (b) {
    b.addEventListener('click', function () { S.mode = b.dataset.mode; store.set('mode', S.mode); syncSeg('mode', S.mode); syncRecord(); sfx.pick(); });
  });
  document.querySelectorAll('[data-diff]').forEach(function (b) {
    b.addEventListener('click', function () { S.difficulty = b.dataset.diff; store.set('difficulty', S.difficulty); syncSeg('diff', S.difficulty); syncRecord(); sfx.pick(); });
  });
  $('btn-play').addEventListener('click', function () { startGame(); });
  el['btn-next'].addEventListener('click', function () { if (S.screen === 'playing' && S.roundDone) nextRound(); });
  el['btn-skip'].addEventListener('click', skip);
  $('btn-pause').addEventListener('click', pause);
  $('btn-end').addEventListener('click', function () { if (S.screen === 'playing') finish(); });
  el['btn-hints'].addEventListener('click', function () { setHints(!S.hints); });
  el['btn-sound'].addEventListener('click', function () { S.muted = !S.muted; store.set('muted', S.muted); syncToggles(); if (!S.muted) sfx.pick(); });
  el['ov-primary'].addEventListener('click', function () {
    if (S.screen === 'paused') resume();
    else if (S.screen === 'done') startGame();
  });
  el['ov-secondary'].addEventListener('click', function () {
    if (S.screen === 'paused') startGame();
    else if (S.screen === 'done') toMenu();
  });
  $('ov-tertiary').addEventListener('click', toMenu);
  document.addEventListener('visibilitychange', function () { if (document.hidden) pause(); });

  function setHints(on) {
    S.hints = !!on; store.set('hints', S.hints); syncToggles();
    if (S.screen === 'playing' && S.target) {
      var fb = el.feedback.innerHTML, cls = el.feedback.className;
      var states = Array.prototype.map.call(el.options.children, function (b) { return b.className + '|' + b.disabled; });
      renderRound();
      Array.prototype.forEach.call(el.options.children, function (b, i) {
        var parts = states[i].split('|');
        b.className = parts[0]; b.disabled = parts[1] === 'true';
        if (b.classList.contains('wrong') && S.mode !== 'reverse') b.insertAdjacentHTML('beforeend', '<span class="mark" aria-hidden="true">✕</span>');
        if (b.classList.contains('right') && S.mode !== 'reverse') b.insertAdjacentHTML('beforeend', '<span class="mark" aria-hidden="true">✓</span>');
      });
      el.feedback.innerHTML = fb; el.feedback.className = cls;
      if (S.roundDone) { el['btn-skip'].classList.add('hidden'); el['btn-next'].classList.remove('hidden'); }
    }
  }

  document.addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Escape' && fsElement()) return; // Esc exits fullscreen, no pause
    var k = e.key;
    if (k === 'm' || k === 'M') { el['btn-sound'].click(); return; }
    if (S.screen === 'start') { if (k === 'Enter' || k === ' ') { e.preventDefault(); startGame(); } return; }
    if (S.screen === 'paused') { if (k === 'Escape' || k === 'p' || k === 'P' || k === 'Enter') { e.preventDefault(); resume(); } return; }
    if (S.screen === 'done') { if (k === 'Enter') { e.preventDefault(); startGame(); } return; }
    if (k === 'Escape' || k === 'p' || k === 'P') { e.preventDefault(); pause(); }
    else if (k === 'h' || k === 'H') setHints(!S.hints);
    else if (k >= '1' && k <= '6') pick(Number(k) - 1);
    else if ((k === 'Enter' || k === ' ') && S.roundDone && document.activeElement === document.body) { e.preventDefault(); nextRound(); }
  });

  /* ---------- fullscreen: red button in-game, also in the menu ----------
     Safari iPhone has no element fullscreen: button hidden. If the request
     is refused (iframe without allowfullscreen) it hides itself. */
  var btnFs = $('btn-fullscreen');
  function fsElement() { return document.fullscreenElement || document.webkitFullscreenElement || null; }
  function fsSupported() {
    var elm = document.documentElement;
    return !!((document.fullscreenEnabled || document.webkitFullscreenEnabled) &&
              (elm.requestFullscreen || elm.webkitRequestFullscreen));
  }
  function syncFs() { btnFs.setAttribute('aria-label', fsElement() ? 'Exit fullscreen' : 'Enter fullscreen'); }
  if (!fsSupported()) btnFs.classList.add('hidden');
  document.addEventListener('fullscreenchange', syncFs);
  document.addEventListener('webkitfullscreenchange', syncFs);
  btnFs.addEventListener('click', function () {
    btnFs.blur();
    try {
      var pr;
      if (fsElement()) pr = document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen();
      else {
        var elm = document.documentElement;
        pr = elm.requestFullscreen ? elm.requestFullscreen() : elm.webkitRequestFullscreen();
      }
      if (pr && pr.catch) pr.catch(function () { btnFs.classList.add('hidden'); });
    } catch (err) { btnFs.classList.add('hidden'); }
  });

  /* ---------- init ---------- */
  syncSeg('mode', S.mode); syncSeg('diff', S.difficulty); syncToggles(); syncRecord(); show('start');

  /* Small public API for automated tests and screenshot recipes. */
  window.ColorGuess = {
    start: startGame,
    pick: pick,
    skip: skip,
    next: function () { if (S.roundDone) nextRound(); },
    setHints: setHints,
    describe: describe,
    state: function () {
      return {
        screen: S.screen, mode: S.mode, difficulty: S.difficulty, hints: S.hints, muted: S.muted,
        score: S.score, round: S.round, streak: S.streak, bestStreak: S.bestStreak,
        firstTry: S.firstTry, picks: S.picks, solved: S.solved, attempts: S.attempts,
        roundDone: S.roundDone, lastPoints: S.lastPoints, answer: S.answer,
        target: S.target && S.target.slice(),
        options: S.options.map(function (c) { return c.slice(); }),
        best: best()
      };
    }
  };
})();
