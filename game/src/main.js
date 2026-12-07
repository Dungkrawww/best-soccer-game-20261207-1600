// main.js — game loop, match states, sound, and screenshot staging.
// One job: wire input + AI + world + render together. No drawing, no physics.

import { VIEW } from './config.js';
import { createInput } from './input.js';
import { createWorld, stepWorld, resetPositions, setOwner, nearestTo, teamOf } from './world.js';
import { decideMoves, driveHuman } from './ai.js';
import { doPass, doShoot } from './shots.js';
import { draw } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = createInput(canvas);
let w = createWorld();

// ---- sound: tiny WebAudio synth, no audio files, no network -----------------
let audioCtx = null;
function ensureAudio() {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch { audioCtx = null; }
}
function tone(freq, dur, type = 'sine', gain = 0.14, delay = 0) {
  if (!audioCtx) return;
  try {
    const t0 = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = type; osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g).connect(audioCtx.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  } catch { /* sound is decoration; never break the game */ }
}
function cheer() {
  if (!audioCtx) return;
  try {
    const dur = 1.4;
    const buf = audioCtx.createBuffer(1, audioCtx.sampleRate * dur, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = 900; filter.Q.value = 0.6;
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(0.0001, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.22, audioCtx.currentTime + 0.15);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    src.connect(filter).connect(g).connect(audioCtx.destination);
    src.start();
  } catch { /* ignore */ }
}
const sfx = {
  kick: () => tone(150, 0.09, 'sine', 0.22),
  whistle: () => { tone(2100, 0.16, 'square', 0.07); tone(2100, 0.16, 'square', 0.07, 0.22); tone(2100, 0.45, 'square', 0.07, 0.44); },
  tackle: () => tone(95, 0.1, 'sine', 0.2),
};

// ---- screenshot staging: ?shot=cover|goal|through|fulltime ------------------
// Deterministic states rendered by the game's own code, for the screenshots.
function stageShot(name) {
  const home = (role) => w.players.find((p) => p.team === 'home' && p.role === role);
  const away = (role) => w.players.find((p) => p.team === 'away' && p.role === role);
  if (name === 'cover') {
    w.state = 'play';
    w.showHeadline = true;
    w.score.home = 1; w.score.away = 0;
    w.elapsed = 34.2;
    w.stats.passes = 7; w.stats.shots = 3; w.stats.throughBalls = 2;
    const mf = home('MF'), fw = home('FW');
    mf.x = 700; mf.y = 380; mf.facing = 0;
    fw.x = 985; fw.y = 348;
    away('DF').x = 905; away('DF').y = 300;
    const df2 = w.players.find((p) => p.team === 'away' && p.role === 'DF' && p.num === 3);
    df2.x = 905; df2.y = 470;
    away('GK').x = 1206; away('GK').y = 385;
    away('MF').x = 780; away('MF').y = 470;
    setOwner(w, mf);
    w.controlled = mf;
    w.lane = { x1: 700, y1: 380, x2: 1010, y2: 330, until: 1e9 };
  } else if (name === 'goal') {
    w.state = 'goal';
    w.score.home = 2; w.score.away = 1;
    w.goalScorer = 'home';
    w.goalTimer = 2.6;
    w.crowdUntil = 1e9;
    w.elapsed = 67.4;
    w.stats.passes = 18; w.stats.shots = 7; w.stats.throughBalls = 5;
    const fw = home('FW');
    fw.x = 1150; fw.y = 380;
    w.ball.owner = null; w.ball.x = 1225; w.ball.y = 400; w.ball.vx = 0; w.ball.vy = 0;
    for (let i = 0; i < 60; i++) {
      w.particles.push({
        x: 1220, y: 400 + (Math.random() - 0.5) * 120,
        vx: -(60 + Math.random() * 260), vy: (Math.random() - 0.7) * 320,
        color: ['#e63946', '#f4d35e', '#2563eb', '#ffffff', '#2ec4b6'][i % 5],
        life: 1.4 + Math.random() * 0.8,
      });
    }
  } else if (name === 'through') {
    w.state = 'play';
    w.score.home = 0; w.score.away = 0;
    w.elapsed = 12.5;
    w.stats.passes = 2; w.stats.shots = 0; w.stats.throughBalls = 1;
    const mf = home('MF'), fw = home('FW');
    mf.x = 640; mf.y = 420; mf.facing = 0;
    fw.x = 980; fw.y = 350;
    setOwner(w, mf);
    // Play the through ball at once: the lane and the flying ball are the shot.
    w.ball.owner = null; w.ball.intended = fw;
    w.ball.x = 760; w.ball.y = 400;
    w.ball.vx = 525; w.ball.vy = -126;
    w.ball.trail = [{ x: 700, y: 410 }, { x: 660, y: 416 }, { x: 630, y: 420 }];
    w.lane = { x1: 640, y1: 420, x2: 1010, y2: 340, until: 1e9 };
    w.controlled = mf;
    w.runOrders.set(fw, { x: 1010, y: 340, until: 1e9 });
  } else if (name === 'fulltime') {
    w.state = 'fulltime';
    w.score.home = 3; w.score.away = 2;
    w.elapsed = 90;
    w.stats.passes = 24; w.stats.shots = 9; w.stats.throughBalls = 6; w.stats.tackles = 5; w.stats.saves = 4;
  }
}

const shot = new URLSearchParams(location.search).get('shot');
if (shot) stageShot(shot);

// ---- per-frame ---------------------------------------------------------------
let last = performance.now();
let prevShootHeld = false;
let chargeStart = 0;

function startMatch() {
  ensureAudio();
  resetPositions(w, 'home');
  w.state = 'play';
  w.kickoffTimer = 0.9;
  w.banner = { text: 'KICK OFF', sub: '', until: w.now + 0.9 };
  sfx.whistle();
}

function frame(now) {
  const dt = Math.min(0.033, Math.max(0.001, (now - last) / 1000));
  last = now;

  if (w.state === 'menu') {
    if (input.startPressed() || input.consumeClick()) startMatch();
  } else if (w.state === 'play') {
    // Control switches to whoever has the ball, else the nearest defender.
    const carrier = w.ball.owner;
    if (carrier && carrier.team === 'home') w.controlled = carrier;
    else w.controlled = nearestTo(w, w.ball.x, w.ball.y, 'home') || w.controlled;

    if (w.kickoffTimer <= 0) {
      const ax = input.axis();
      driveHuman(w, w.controlled, ax.x, ax.y, input.sprint(), dt);
      decideMoves(w, dt, w.controlled);

      if (input.consumeClick() && w.controlled && w.controlled.hasBall) {
        const kind = doPass(w, w.controlled, input.mouse.x, input.mouse.y);
        if (kind) { ensureAudio(); sfx.kick(); }
      }

      const held = input.shootHeld();
      if (held && !prevShootHeld && w.controlled && w.controlled.hasBall) chargeStart = w.now;
      if (held && w.controlled && w.controlled.hasBall) {
        w.chargePower = Math.min(1, (w.now - chargeStart) / 0.8);
      } else {
        w.chargePower = null;
      }
      if (prevShootHeld && !held && w.controlled && w.controlled.hasBall && chargeStart > 0) {
        const power = Math.min(1, (w.now - chargeStart) / 0.8);
        if (doShoot(w, w.controlled, power, input.mouse.y)) { ensureAudio(); sfx.kick(); }
        chargeStart = 0;
      }
      prevShootHeld = held;
    }
  } else if (w.state === 'fulltime') {
    if (input.restartPressed()) {
      w = createWorld();
      startMatch();
    }
  }

  stepWorld(w, dt);

  // Drain world events into sound.
  for (const ev of w.events.splice(0)) {
    if (ev.type === 'goal') cheer();
    else if (ev.type === 'whistle') sfx.whistle();
    else if (ev.type === 'tackle') sfx.tackle();
  }

  draw(w, ctx);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

// Debug handle (harmless in production).
window.__throughBall = { world: () => w };
