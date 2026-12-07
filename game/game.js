// Moonlight Cup — an original tiny soccer game, written for the make.fun soccer bounty.
// One canvas, no libraries, no network requests. You are the Crimson Foxes (red, attacking
// right). The Azure Owls (blue) are run by a simple AI. First to 3 goals wins, or the most
// goals when the 90-second clock runs out. Arrow keys / WASD move, Space shoots, click
// shoots towards the click, R restarts, M mutes the synthesized whistle and crowd.
(function () {
  'use strict';
  var cv = document.getElementById('game');
  var ctx = cv.getContext('2d');
  var W = 960, H = 600;
  var PITCH = { x: 50, y: 90, w: 860, h: 440 };
  var GOAL_W = 96, GOAL_D = 26;
  var MATCH_LEN = 90; // seconds on the clock
  var WIN_GOALS = 3;

  var params = new URLSearchParams(location.search);
  var shot = params.get('shot') || '';

  // ---- audio: tiny synthesized whistle / kick / cheer, no files ----
  var audio = null, muted = false;
  function ac() {
    if (!audio) { try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { audio = null; } }
    if (audio && audio.state === 'suspended') audio.resume();
    return audio;
  }
  function tone(freq, dur, type, vol, when) {
    if (muted) return;
    var a = ac(); if (!a) return;
    var o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(vol || 0.12, a.currentTime + (when || 0));
    g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + (when || 0) + dur);
    o.connect(g); g.connect(a.destination);
    o.start(a.currentTime + (when || 0)); o.stop(a.currentTime + (when || 0) + dur + 0.02);
  }
  function whistle() { tone(2350, 0.22, 'square', 0.06); tone(2350, 0.22, 'square', 0.06, 0.28); tone(2900, 0.45, 'square', 0.06, 0.56); }
  function kickSound() { tone(140, 0.09, 'triangle', 0.18); }
  function cheer() { tone(520, 0.3, 'sawtooth', 0.05); tone(660, 0.3, 'sawtooth', 0.05, 0.12); tone(880, 0.5, 'sawtooth', 0.05, 0.24); }

  // ---- helpers ----
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function dist(ax, ay, bx, by) { var dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function makePlayer(x, y, team, num, role) {
    return { x: x, y: y, hx: x, hy: y, team: team, num: num, role: role, vx: 0, vy: 0, speed: role === 'gk' ? 2.1 : 2.6, kickCd: 0 };
  }
  function freshPlayers() {
    return [
      makePlayer(PITCH.x + 34, PITCH.y + PITCH.h / 2, 'red', 1, 'gk'),
      makePlayer(PITCH.x + 260, PITCH.y + 120, 'red', 7, 'fw'),
      makePlayer(PITCH.x + 260, PITCH.y + PITCH.h - 120, 'red', 9, 'fw'),
      makePlayer(PITCH.x + 150, PITCH.y + PITCH.h / 2, 'red', 4, 'df'),
      makePlayer(PITCH.x + PITCH.w - 34, PITCH.y + PITCH.h / 2, 'blue', 1, 'gk'),
      makePlayer(PITCH.x + PITCH.w - 260, PITCH.y + 120, 'blue', 10, 'fw'),
      makePlayer(PITCH.x + PITCH.w - 260, PITCH.y + PITCH.h - 120, 'blue', 11, 'fw'),
      makePlayer(PITCH.x + PITCH.w - 150, PITCH.y + PITCH.h / 2, 'blue', 5, 'df')
    ];
  }

  var state = {
    mode: 'title', // title | play | goal | end
    score: [0, 0], // [red, blue]
    clock: MATCH_LEN,
    banner: '',
    bannerT: 0,
    players: freshPlayers(),
    ball: { x: W / 2, y: PITCH.y + PITCH.h / 2, vx: 0, vy: 0, r: 9 },
    controlled: 1, // index into players (a red outfield player)
    goalFlash: 0,
    lastTouch: 'red'
  };

  // Exposed for debugging and automated tests; the game itself never reads it.
  window.__moonlightState = state;

  function goalCenterY() { return PITCH.y + PITCH.h / 2; }
  function inGoalMouth(y) { return Math.abs(y - goalCenterY()) < GOAL_W / 2; }

  function kickoff(scoredBy) {
    state.players = freshPlayers();
    state.ball.x = W / 2; state.ball.y = goalCenterY(); state.ball.vx = 0; state.ball.vy = 0;
    state.controlled = 1;
    if (scoredBy === 'red') { state.ball.vx = -1.2; }
    if (scoredBy === 'blue') { state.ball.vx = 1.2; }
  }

  function endMatch() {
    state.mode = 'end';
    state.banner = state.score[0] > state.score[1] ? 'FULL TIME — FOXES WIN!'
      : state.score[1] > state.score[0] ? 'FULL TIME — OWLS WIN!'
      : 'FULL TIME — IT\'S A DRAW!';
    whistle();
  }

  function doGoal(team) {
    state.score[team === 'red' ? 0 : 1]++;
    state.mode = 'goal';
    state.banner = team === 'red' ? 'GOAL! CRIMSON FOXES SCORE!' : 'GOAL! AZURE OWLS SCORE!';
    state.bannerT = 0;
    state.goalFlash = 1;
    cheer();
    if (state.score[0] >= WIN_GOALS || state.score[1] >= WIN_GOALS) {
      setTimeout(function () { if (state.mode === 'goal') endMatch(); }, 1600);
    } else {
      setTimeout(function () {
        if (state.mode === 'goal') { kickoff(team); state.mode = 'play'; }
      }, 1600);
    }
  }

  // ---- input ----
  var keys = {};
  addEventListener('keydown', function (e) {
    keys[e.key.toLowerCase()] = true;
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].indexOf(e.key.toLowerCase()) >= 0) e.preventDefault();
    if (e.key === 'm' || e.key === 'M') muted = !muted;
    if (e.key === 'r' || e.key === 'R') startMatch();
    if (e.key === ' ') shootAtGoal();
    if (state.mode === 'title' && (e.key === 'Enter' || e.key === ' ')) startMatch();
    if (state.mode === 'end' && (e.key === 'Enter' || e.key === ' ')) startMatch();
  });
  addEventListener('keyup', function (e) { keys[e.key.toLowerCase()] = false; });
  cv.addEventListener('mousedown', function (e) {
    var r = cv.getBoundingClientRect();
    var mx = (e.clientX - r.left) * (W / r.width), my = (e.clientY - r.top) * (H / r.height);
    if (state.mode === 'title' || state.mode === 'end') { startMatch(); return; }
    if (state.mode !== 'play') return;
    shootToward(mx, my);
  });

  function startMatch() {
    state.score = [0, 0];
    state.clock = MATCH_LEN;
    state.mode = 'play';
    state.banner = 'KICK OFF!';
    state.bannerT = 0;
    kickoff(null);
    whistle();
  }

  function nearestRedToBall() {
    var best = 1, bd = 1e9;
    for (var i = 1; i <= 3; i++) {
      var d = dist(state.players[i].x, state.players[i].y, state.ball.x, state.ball.y);
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  function shootAtGoal() {
    if (state.mode !== 'play') return;
    var p = state.players[state.controlled];
    var gx = PITCH.x + PITCH.w, gy = goalCenterY();
    shootFrom(p, gx, gy, 11);
  }
  function shootToward(mx, my) {
    if (state.mode !== 'play') return;
    var p = state.players[state.controlled];
    shootFrom(p, mx, my, 10);
  }
  function shootFrom(p, tx, ty, power) {
    var b = state.ball;
    if (dist(p.x, p.y, b.x, b.y) > 46) return; // too far from the ball to shoot
    var dx = tx - b.x, dy = ty - b.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
    b.vx = dx / d * power; b.vy = dy / d * power;
    state.lastTouch = p.team;
    kickSound();
  }

  // ---- AI ----
  function moveToward(p, tx, ty, sp) {
    var dx = tx - p.x, dy = ty - p.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
    if (d < 4) return;
    p.vx = dx / d * sp; p.vy = dy / d * sp;
  }
  function aiStep(p, dt) {
    var b = state.ball;
    var myGoalX = p.team === 'red' ? PITCH.x : PITCH.x + PITCH.w;
    var atkGoalX = p.team === 'red' ? PITCH.x + PITCH.w : PITCH.x;
    if (p.role === 'gk') {
      // shuffle along the goal line, tracking the ball's height
      var ty = clamp(b.y, goalCenterY() - GOAL_W / 2 - 10, goalCenterY() + GOAL_W / 2 + 10);
      moveToward(p, p.hx, ty, p.speed);
      if (dist(p.x, p.y, b.x, b.y) < 34 && Math.abs(b.vx) > 1) {
        b.vx = -b.vx * 0.7 + (p.team === 'blue' ? 2 : -2);
        b.vy += (Math.random() - 0.5) * 3;
        kickSound();
      }
      return;
    }
    var dBall = dist(p.x, p.y, b.x, b.y);
    var closestTeam = true;
    for (var i = 0; i < state.players.length; i++) {
      var q = state.players[i];
      if (q.team === p.team && q !== p && dist(q.x, q.y, b.x, b.y) < dBall - 6) closestTeam = false;
    }
    if (closestTeam && dBall < 260) {
      moveToward(p, b.x, b.y, p.speed + 0.35); // chase the ball
      if (dBall < 26) {
        // dribble it, then shoot when close to the opposing goal
        var dg = dist(b.x, b.y, atkGoalX, goalCenterY());
        if (dg < 260 || Math.random() < 0.02) {
          var dx = atkGoalX - b.x, dy = goalCenterY() - b.y, dd = Math.sqrt(dx * dx + dy * dy) || 1;
          b.vx = dx / dd * 9.5; b.vy = dy / dd * 9.5 + (Math.random() - 0.5) * 1.5;
          state.lastTouch = p.team;
          kickSound();
        } else {
          b.vx = (b.vx + p.vx * 0.4); b.vy = (b.vy + p.vy * 0.4);
        }
      }
    } else {
      // hold a home position, drifting toward the ball's side of the pitch
      var tx = p.hx + clamp((b.x - W / 2) * 0.25, -70, 70);
      var ty = p.hy + clamp((b.y - goalCenterY()) * 0.2, -50, 50);
      moveToward(p, tx, ty, p.speed * 0.7);
    }
  }

  // ---- update ----
  var lastT = 0;
  function step(t) {
    requestAnimationFrame(step);
    var dt = Math.min(0.05, (t - lastT) / 1000 || 0.016);
    lastT = t;
    if (state.mode === 'play') {
      state.clock -= dt;
      if (state.clock <= 0) { state.clock = 0; endMatch(); }
      if (state.bannerT < 2) state.bannerT += dt;
      // player control
      var p = state.players[state.controlled];
      var mx = (keys['a'] || keys['arrowleft'] ? -1 : 0) + (keys['d'] || keys['arrowright'] ? 1 : 0);
      var my = (keys['w'] || keys['arrowup'] ? -1 : 0) + (keys['s'] || keys['arrowdown'] ? 1 : 0);
      if (mx || my) {
        var ml = Math.sqrt(mx * mx + my * my);
        p.vx = mx / ml * p.speed * 1.15; p.vy = my / ml * p.speed * 1.15;
      } else { p.vx = 0; p.vy = 0; }
      // auto-switch control to the red outfield player nearest the ball
      state.controlled = nearestRedToBall();
      // AI for everyone else
      for (var i = 0; i < state.players.length; i++) {
        if (i !== state.controlled) aiStep(state.players[i], dt);
      }
      // move players, keep them on the pitch
      for (var j = 0; j < state.players.length; j++) {
        var q = state.players[j];
        q.x = clamp(q.x + q.vx, PITCH.x + 12, PITCH.x + PITCH.w - 12);
        q.y = clamp(q.y + q.vy, PITCH.y + 12, PITCH.y + PITCH.h - 12);
        q.kickCd = Math.max(0, q.kickCd - dt);
      }
      // ball physics
      var b = state.ball;
      b.x += b.vx; b.y += b.vy;
      b.vx *= 0.985; b.vy *= 0.985;
      if (Math.abs(b.vx) < 0.05) b.vx = 0;
      if (Math.abs(b.vy) < 0.05) b.vy = 0;
      // dribble: the controlled player nudges the ball along
      var cp = state.players[state.controlled];
      var dcp = dist(cp.x, cp.y, b.x, b.y);
      if (dcp < 24 && (cp.vx || cp.vy)) {
        b.x += cp.vx * 0.9; b.y += cp.vy * 0.9;
        b.vx = cp.vx * 0.9; b.vy = cp.vy * 0.9;
      }
      // soft push when any player walks into the ball
      for (var k = 0; k < state.players.length; k++) {
        var r = state.players[k];
        var d = dist(r.x, r.y, b.x, b.y);
        if (d < 24 && d > 0.1) {
          var push = (24 - d) * 0.35;
          b.x += (b.x - r.x) / d * push; b.y += (b.y - r.y) / d * push;
          if (Math.abs(b.vx) < 2) b.vx += (b.x - r.x) / d * 0.8;
          if (Math.abs(b.vy) < 2) b.vy += (b.y - r.y) / d * 0.8;
        }
      }
      // walls, except the goal mouths: a ball that crosses the goal line inside
      // the mouth is a goal; anywhere else it bounces off the line.
      if (b.y < PITCH.y + b.r) { b.y = PITCH.y + b.r; b.vy = Math.abs(b.vy) * 0.7; }
      if (b.y > PITCH.y + PITCH.h - b.r) { b.y = PITCH.y + PITCH.h - b.r; b.vy = -Math.abs(b.vy) * 0.7; }
      if (b.x <= PITCH.x) {
        if (inGoalMouth(b.y)) { doGoal('blue'); }
        else { b.x = PITCH.x + b.r; b.vx = Math.abs(b.vx) * 0.7; }
      } else if (b.x < PITCH.x + b.r && !inGoalMouth(b.y)) {
        b.x = PITCH.x + b.r; b.vx = Math.abs(b.vx) * 0.7;
      }
      if (b.x >= PITCH.x + PITCH.w) {
        if (inGoalMouth(b.y)) { doGoal('red'); }
        else { b.x = PITCH.x + PITCH.w - b.r; b.vx = -Math.abs(b.vx) * 0.7; }
      } else if (b.x > PITCH.x + PITCH.w - b.r && !inGoalMouth(b.y)) {
        b.x = PITCH.x + PITCH.w - b.r; b.vx = -Math.abs(b.vx) * 0.7;
      }
      if (state.goalFlash > 0) state.goalFlash -= dt * 0.8;
    } else if (state.mode === 'goal') {
      state.bannerT += dt;
      if (state.goalFlash > 0) state.goalFlash -= dt * 0.8;
    }
    draw();
  }

  // ---- drawing ----
  function drawPitch() {
    ctx.fillStyle = '#2f8f4e'; ctx.fillRect(0, 0, W, H);
    // stands with a dotted crowd
    ctx.fillStyle = '#12351f'; ctx.fillRect(0, 0, W, 58); ctx.fillRect(0, H - 26, W, 26);
    var cols = ['#e74c3c', '#f1c40f', '#ecf0f1', '#3498db', '#e67e22'];
    for (var i = 0; i < 260; i++) {
      ctx.fillStyle = cols[i % cols.length];
      ctx.fillRect(8 + (i * 37) % (W - 16), 10 + (i * 13) % 38, 5, 5);
    }
    // mowing stripes
    for (var s = 0; s < 8; s++) {
      if (s % 2 === 0) { ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fillRect(PITCH.x + s * PITCH.w / 8, PITCH.y, PITCH.w / 8, PITCH.h); }
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
    ctx.beginPath(); ctx.moveTo(W / 2, PITCH.y); ctx.lineTo(W / 2, PITCH.y + PITCH.h); ctx.stroke();
    ctx.beginPath(); ctx.arc(W / 2, goalCenterY(), 70, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.arc(W / 2, goalCenterY(), 5, 0, Math.PI * 2); ctx.fill();
    // boxes
    ctx.strokeRect(PITCH.x, goalCenterY() - 110, 130, 220);
    ctx.strokeRect(PITCH.x + PITCH.w - 130, goalCenterY() - 110, 130, 220);
    ctx.strokeRect(PITCH.x, goalCenterY() - 55, 55, 110);
    ctx.strokeRect(PITCH.x + PITCH.w - 55, goalCenterY() - 55, 55, 110);
    // goals
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(PITCH.x - GOAL_D, goalCenterY() - GOAL_W / 2, GOAL_D, GOAL_W);
    ctx.fillRect(PITCH.x + PITCH.w, goalCenterY() - GOAL_W / 2, GOAL_D, GOAL_W);
    ctx.strokeStyle = '#dfe6e9'; ctx.lineWidth = 2;
    for (var g = -GOAL_W / 2; g < GOAL_W / 2; g += 12) {
      ctx.beginPath(); ctx.moveTo(PITCH.x - GOAL_D, goalCenterY() + g); ctx.lineTo(PITCH.x, goalCenterY() + g); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(PITCH.x + PITCH.w, goalCenterY() + g); ctx.lineTo(PITCH.x + PITCH.w + GOAL_D, goalCenterY() + g); ctx.stroke();
    }
  }
  function drawPlayer(p, isControlled) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 16, 0, Math.PI * 2);
    ctx.fillStyle = p.team === 'red' ? '#c0392b' : '#2471a3';
    ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = '#ffffff'; ctx.stroke();
    if (isControlled) {
      ctx.beginPath(); ctx.arc(p.x, p.y, 22, 0, Math.PI * 2);
      ctx.strokeStyle = '#f9e79f'; ctx.lineWidth = 3; ctx.stroke();
    }
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y + 0.5);
    // little direction nose
    ctx.beginPath(); ctx.arc(p.x + (p.vx || 0), p.y + (p.vy || 0), 3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fill();
  }
  function drawBall() {
    var b = state.ball;
    ctx.beginPath(); ctx.arc(b.x + 2, b.y + 3, b.r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fill();
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#2c3e50'; ctx.stroke();
    ctx.beginPath(); ctx.arc(b.x, b.y, 3.5, 0, Math.PI * 2); ctx.fillStyle = '#2c3e50'; ctx.fill();
  }
  function fmtClock() {
    var s = Math.max(0, Math.ceil(state.clock));
    return '0' + Math.floor(s / 60) + ':' + (s % 60 < 10 ? '0' : '') + (s % 60);
  }
  function drawScoreboard() {
    ctx.fillStyle = 'rgba(10,25,16,0.92)';
    ctx.fillRect(W / 2 - 190, 12, 380, 46);
    ctx.strokeStyle = '#f9e79f'; ctx.lineWidth = 2; ctx.strokeRect(W / 2 - 190, 12, 380, 46);
    ctx.font = 'bold 19px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#e74c3c'; ctx.fillText('FOXES', W / 2 - 128, 36);
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(state.score[0] + '  :  ' + state.score[1], W / 2, 36);
    ctx.fillStyle = '#5dade2'; ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText('OWLS', W / 2 + 128, 36);
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('⏱ ' + fmtClock(), W / 2, 72);
    if (muted) { ctx.fillStyle = '#f9e79f'; ctx.fillText('muted (M)', W - 70, 30); }
  }
  function banner(text, sub) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, H / 2 - 70, W, 110);
    ctx.fillStyle = '#f9e79f'; ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, W / 2, H / 2 - 22);
    if (sub) { ctx.fillStyle = '#ffffff'; ctx.font = '20px system-ui, sans-serif'; ctx.fillText(sub, W / 2, H / 2 + 24); }
  }
  function draw() {
    drawPitch();
    if (state.goalFlash > 0) {
      ctx.fillStyle = 'rgba(249,231,159,' + (state.goalFlash * 0.25) + ')';
      ctx.fillRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
    }
    for (var i = 0; i < state.players.length; i++) drawPlayer(state.players[i], state.mode === 'play' && i === state.controlled);
    drawBall();
    drawScoreboard();
    if (state.mode === 'title') {
      ctx.fillStyle = 'rgba(0,0,0,0.62)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#f9e79f'; ctx.font = 'bold 54px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('🌙 MOONLIGHT CUP', W / 2, 170);
      ctx.fillStyle = '#ffffff'; ctx.font = '26px system-ui, sans-serif';
      ctx.fillText('Crimson Foxes  vs  Azure Owls', W / 2, 225);
      ctx.font = '19px system-ui, sans-serif'; ctx.fillStyle = '#d5f5e3';
      ctx.fillText('You are the Foxes (red). First to 3 goals wins,', W / 2, 290);
      ctx.fillText('or lead when the 90-second clock runs out.', W / 2, 320);
      ctx.fillText('Move with WASD / arrow keys — Space shoots at goal,', W / 2, 360);
      ctx.fillText('click anywhere to shoot that way. R restarts, M mutes.', W / 2, 390);
      ctx.fillStyle = '#f9e79f'; ctx.font = 'bold 24px system-ui, sans-serif';
      ctx.fillText('Press Enter or click to kick off', W / 2, 460);
    } else if (state.mode === 'goal') {
      banner(state.banner, 'Foxes ' + state.score[0] + ' — ' + state.score[1] + ' Owls');
    } else if (state.mode === 'end') {
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(0, 0, W, H);
      banner(state.banner, 'Final score: Foxes ' + state.score[0] + ' — ' + state.score[1] + ' Owls');
      ctx.fillStyle = '#f9e79f'; ctx.font = 'bold 22px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('Press R or Enter to play again', W / 2, H / 2 + 62);
    } else if (state.mode === 'play' && state.banner && state.bannerT < 1.6) {
      banner(state.banner, '');
    }
  }

  // ---- screenshot states (?shot=start|play|goal|end) ----
  function applyShot() {
    if (shot === 'play') {
      state.mode = 'play'; state.clock = 64;
      state.ball.x = W / 2 + 60; state.ball.y = goalCenterY() - 40; state.ball.vx = 3; state.ball.vy = 1;
      state.players[1].x = W / 2 + 20; state.players[1].y = goalCenterY() - 10;
      state.players[5].x = W / 2 + 150; state.players[5].y = goalCenterY() + 60;
      state.controlled = 1;
    } else if (shot === 'goal') {
      state.mode = 'goal'; state.score = [2, 1]; state.clock = 41;
      state.banner = 'GOAL! CRIMSON FOXES SCORE!'; state.goalFlash = 0.7;
      state.ball.x = PITCH.x + PITCH.w - 20; state.ball.y = goalCenterY();
    } else if (shot === 'end') {
      state.mode = 'end'; state.score = [3, 1]; state.clock = 0;
      state.banner = 'FULL TIME — FOXES WIN!';
    }
  }
  applyShot();
  requestAnimationFrame(step);
})();
