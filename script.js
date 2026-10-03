(function () {
  'use strict';

  var PREFIX = 'color-guess:';
  var POINTS = 3;

  function sGet(key) {
    try { return localStorage.getItem(PREFIX + key); } catch (e) { return null; }
  }
  function sSet(key, value) {
    try { localStorage.setItem(PREFIX + key, String(value)); } catch (e) { /* storage unavailable */ }
  }

  var app = document.getElementById('app');
  var rgbEl = document.getElementById('rgb-color');
  var stage = document.getElementById('stage');
  var grid = document.getElementById('grid');
  var balls = Array.prototype.slice.call(grid.querySelectorAll('.ball'));
  var answerEl = document.getElementById('answer');
  var actionBtn = document.getElementById('reset-game');
  var scoreEl = document.getElementById('score');
  var streakEl = document.getElementById('streak');
  var bestEl = document.getElementById('best');

  var score = 0;
  var streak = 0;
  var best = parseInt(sGet('bestStreak'), 10) || 0;
  var target = null;      // [r, g, b]
  var colors = [];        // one [r, g, b] per ball
  var rightBall = 0;
  var misses = 0;
  var solved = false;

  function rnd() { return Math.floor(Math.random() * 256); }
  function randomColor() { return [rnd(), rnd(), rnd()]; }
  function css(c) { return 'rgb(' + c[0] + ', ' + c[1] + ', ' + c[2] + ')'; }
  function same(a, b) { return a[0] === b[0] && a[1] === b[1] && a[2] === b[2]; }

  function renderStats() {
    scoreEl.textContent = score;
    streakEl.textContent = streak;
    bestEl.textContent = best;
  }

  function bump(el) {
    el.classList.remove('bump');
    void el.offsetWidth;
    el.classList.add('bump');
  }

  function setAnswer(text, cls) {
    answerEl.textContent = text;
    answerEl.className = 'answer' + (cls ? ' ' + cls : '');
  }

  function newRound() {
    target = randomColor();
    rightBall = Math.floor(Math.random() * balls.length);
    colors = [];
    for (var i = 0; i < balls.length; i++) {
      var c;
      if (i === rightBall) c = target;
      else { do { c = randomColor(); } while (same(c, target)); }
      colors.push(c);
    }
    misses = 0;
    solved = false;
    rgbEl.innerHTML = 'RGB(<span class="ch r">' + target[0] + '</span>, <span class="ch g">' +
      target[1] + '</span>, <span class="ch b">' + target[2] + '</span>)';
    balls.forEach(function (b, i) {
      b.className = 'ball';
      b.disabled = false;
      b.style.backgroundColor = css(colors[i]);
      b.style.animationDelay = (i * 40) + 'ms';
      b.classList.add('appear');
    });
    app.style.setProperty('--accent', 'transparent');
    app.classList.remove('solved');
    setAnswer('Pick the right color');
    actionBtn.textContent = 'Change colors';
    actionBtn.classList.remove('primary');
  }

  function choose(i) {
    if (solved) return;
    var b = balls[i];
    if (!b || b.disabled) return;
    if (i === rightBall) {
      solved = true;
      score += POINTS;
      if (misses === 0) {
        streak++;
        if (streak > best) { best = streak; sSet('bestStreak', best); }
        bump(streakEl);
      } else {
        streak = 0;
      }
      bump(scoreEl);
      renderStats();
      balls.forEach(function (o) {
        o.classList.remove('appear', 'wrong');
        o.style.backgroundColor = css(target);
        o.disabled = true;
      });
      b.classList.add('right');
      app.style.setProperty('--accent', css(target));
      app.classList.add('solved');
      setAnswer(misses === 0 ? 'That’s right! First try, +' + POINTS : 'That’s right! +' + POINTS, 'good');
      actionBtn.textContent = 'Next colors →';
      actionBtn.classList.add('primary');
    } else {
      misses++;
      b.classList.remove('appear');
      b.classList.add('wrong');
      b.disabled = true;
      setAnswer('Wrong! Try again!', 'bad');
      answerEl.classList.remove('shake');
      void answerEl.offsetWidth;
      answerEl.classList.add('shake');
    }
  }

  function action() {
    if (!solved) { streak = 0; renderStats(); }
    newRound();
  }

  // ---------- layout: largest circles that fit the free space ----------
  function layout() {
    var w = stage.clientWidth - 24, h = stage.clientHeight - 16;
    var gap = Math.max(10, Math.min(28, Math.min(w, h) * 0.05));
    var bestSize = 0, bestCols = 3;
    [2, 3, 6].forEach(function (cols) {
      var rows = Math.ceil(balls.length / cols);
      var s = Math.min((w - gap * (cols - 1)) / cols, (h - gap * (rows - 1)) / rows);
      if (s > bestSize + 0.5) { bestSize = s; bestCols = cols; }
    });
    bestSize = Math.max(40, Math.min(Math.floor(bestSize), 300));
    grid.style.setProperty('--cols', bestCols);
    grid.style.setProperty('--size', bestSize + 'px');
    grid.style.setProperty('--gap', Math.round(gap) + 'px');
  }

  // ---------- input ----------
  grid.addEventListener('click', function (e) {
    var b = e.target.closest('.ball');
    if (!b) return;
    choose(parseInt(b.getAttribute('data-i'), 10));
    b.blur();
  });
  actionBtn.addEventListener('click', function () { action(); actionBtn.blur(); });

  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (/^[1-6]$/.test(e.key)) { e.preventDefault(); choose(parseInt(e.key, 10) - 1); return; }
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'n' || e.key === 'N') {
      e.preventDefault();
      if (solved || e.key === 'n' || e.key === 'N') action();
    }
  });
  document.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  window.addEventListener('resize', layout);
  window.addEventListener('orientationchange', function () { setTimeout(layout, 150); });
  if (window.ResizeObserver) new ResizeObserver(layout).observe(stage);

  renderStats();
  layout();
  newRound();

  // small hook for automated screenshots/tests (no effect on the game)
  window.__colorGuess = { get right() { return rightBall; }, choose: choose };
})();
