// world.js — match state, ball/player physics and the rules of the match.
// One job: hold the world and step it. No rendering, no input, no AI decisions.

import { PITCH, TEAMS, FORMATION, TUNING, MATCH_SECONDS, CONFETTI_COLORS } from './config.js';
import { mulberry32, pick } from './random.js';

export function createWorld() {
  const w = {
    state: 'menu', // menu | play | goal | fulltime
    elapsed: 0, // match seconds (90 = full time)
    score: { home: 0, away: 0 },
    players: [],
    ball: { x: PITCH.centerX, y: PITCH.centerY, vx: 0, vy: 0, owner: null, intended: null, trail: [] },
    stats: { passes: 0, shots: 0, throughBalls: 0, tackles: 0, saves: 0 },
    controlled: null, // home player the human drives
    goalTimer: 0,
    goalScorer: null,
    kickoffTimer: 0,
    banner: null, // { text, sub, until }
    crowdUntil: 0,
    particles: [],
    lane: null, // { x1, y1, x2, y2, until } — the through-ball lane, drawn by render
    runOrders: new Map(), // player -> { x, y, until }
    events: [], // drained by main.js each frame: { type }
    now: 0, // wall seconds since load (for animations)
  };
  resetPositions(w, 'home');
  return w;
}

function makePlayer(team, role, num, x, y) {
  return {
    team, role, num, x, y, vx: 0, vy: 0,
    hx: x, hy: y, // home spot in the formation
    stamina: 100, facing: team === 'home' ? 0 : Math.PI,
    hasBall: false, tackleCd: 0, stumble: 0,
  };
}

export function formationSpots(teamKey) {
  const attack = TEAMS[teamKey].attacks;
  return FORMATION.map(([role, num, x, y]) => {
    const px = attack === 1 ? x : PITCH.x1 - (x - PITCH.x0);
    return { role, num, x: px, y };
  });
}

export function resetPositions(w, kickoffTeam) {
  w.players = [];
  for (const key of ['home', 'away']) {
    for (const spot of formationSpots(key)) {
      w.players.push(makePlayer(key, spot.role, spot.num, spot.x, spot.y));
    }
  }
  // Kickoff: the conceding team's forward takes the ball at the centre spot.
  const fw = w.players.find((p) => p.team === kickoffTeam && p.role === 'FW');
  fw.x = PITCH.centerX - (kickoffTeam === 'home' ? 26 : -26);
  fw.y = PITCH.centerY;
  w.ball.x = PITCH.centerX; w.ball.y = PITCH.centerY;
  w.ball.vx = 0; w.ball.vy = 0; w.ball.trail = [];
  setOwner(w, fw);
  w.controlled = w.players.find((p) => p.team === 'home' && p.role === 'MF');
}

export function setOwner(w, player) {
  if (w.ball.owner) w.ball.owner.hasBall = false;
  w.ball.owner = player;
  w.ball.intended = null;
  w.ball.ownerSince = w.now;
  if (player) {
    player.hasBall = true;
    w.ball.vx = 0; w.ball.vy = 0;
  }
}

function looseBall(w, vx, vy) {
  if (w.ball.owner) w.ball.owner.hasBall = false;
  w.ball.owner = null;
  w.ball.vx = vx; w.ball.vy = vy;
}

export function kickBall(w, fromX, fromY, toX, toY, speed, intended) {
  const dx = toX - fromX, dy = toY - fromY;
  const d = Math.hypot(dx, dy) || 1;
  looseBall(w, (dx / d) * speed, (dy / d) * speed);
  w.ball.intended = intended || null;
  w.ball.trail = [];
}

// ---- per-frame stepping ----------------------------------------------------

export function stepWorld(w, dt) {
  w.now += dt;
  if (w.state === 'goal') {
    w.goalTimer -= dt;
    stepParticles(w, dt);
    stepBallTrail(w);
    if (w.goalTimer <= 0) {
      if (w.elapsed >= MATCH_SECONDS) endMatch(w);
      else {
        resetPositions(w, w.goalScorer === 'home' ? 'away' : 'home');
        w.state = 'play';
        w.kickoffTimer = TUNING.kickoffPauseSeconds;
        w.banner = { text: 'KICK OFF', sub: '', until: w.now + 0.9 };
      }
    }
    return;
  }
  if (w.state !== 'play') return;

  w.elapsed += dt;
  if (w.kickoffTimer > 0) w.kickoffTimer -= dt;
  if (w.elapsed >= MATCH_SECONDS) { endMatch(w); return; }

  // Players: integrate velocity targets set by main.js / ai.js.
  for (const p of w.players) {
    if (p.tackleCd > 0) p.tackleCd -= dt;
    if (p.stumble > 0) p.stumble -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.x = Math.max(PITCH.x0 + 14, Math.min(PITCH.x1 - 14, p.x));
    p.y = Math.max(PITCH.y0 + 14, Math.min(PITCH.y1 - 14, p.y));
    if (Math.hypot(p.vx, p.vy) > 20) p.facing = Math.atan2(p.vy, p.vx);
  }
  // Tackle BEFORE separation: separation enforces a 24 px gap, which is
  // wider than tackle range — checking after it would make tackles impossible.
  tryTackle(w);
  separatePlayers(w);

  // Ball follows its owner; otherwise it flies free.
  if (w.ball.owner) {
    const o = w.ball.owner;
    w.ball.x = o.x + Math.cos(o.facing) * 17;
    w.ball.y = o.y + Math.sin(o.facing) * 17;
    w.ball.vx = o.vx; w.ball.vy = o.vy;
  } else {
    stepBall(w, dt);
    tryBlock(w);
  }
  stepBallTrail(w);
  stepParticles(w, dt);
  tryPossess(w);

  if (w.lane && w.now > w.lane.until) w.lane = null;
}

function stepBall(w, dt) {
  const b = w.ball;
  const fr = Math.pow(TUNING.ballFriction, dt);
  b.vx *= fr; b.vy *= fr;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  const speed = Math.hypot(b.vx, b.vy);
  if (speed < 4) { b.vx = 0; b.vy = 0; }

  // Goal posts: small circles the ball bounces off.
  for (const [px, py] of [[PITCH.x0, PITCH.goalTop], [PITCH.x0, PITCH.goalBottom], [PITCH.x1, PITCH.goalTop], [PITCH.x1, PITCH.goalBottom]]) {
    const dx = b.x - px, dy = b.y - py;
    const d = Math.hypot(dx, dy);
    if (d < TUNING.ballRadius + 5 && d > 0.01) {
      const nx = dx / d, ny = dy / d;
      const dot = b.vx * nx + b.vy * ny;
      if (dot < 0) { b.vx -= 2 * dot * nx; b.vy -= 2 * dot * ny; }
      b.x = px + nx * (TUNING.ballRadius + 5);
      b.y = py + ny * (TUNING.ballRadius + 5);
    }
  }

  const inMouth = b.y > PITCH.goalTop && b.y < PITCH.goalBottom;
  // Goal lines: a goal inside the mouth, a bounce outside it.
  if (b.x < PITCH.x0) {
    if (inMouth) return onGoal(w, 'away');
    b.x = PITCH.x0; b.vx = Math.abs(b.vx) * 0.55;
  }
  if (b.x > PITCH.x1) {
    if (inMouth) return onGoal(w, 'home');
    b.x = PITCH.x1; b.vx = -Math.abs(b.vx) * 0.55;
  }
  // Touchlines always bounce (arcade rules — no throw-ins, the game never stalls).
  if (b.y < PITCH.y0) { b.y = PITCH.y0; b.vy = Math.abs(b.vy) * 0.55; }
  if (b.y > PITCH.y1) { b.y = PITCH.y1; b.vy = -Math.abs(b.vy) * 0.55; }
}

function onGoal(w, team) {
  w.score[team] += 1;
  w.goalScorer = team;
  w.state = 'goal';
  w.goalTimer = TUNING.goalCelebrateSeconds;
  w.crowdUntil = w.now + TUNING.goalCelebrateSeconds;
  w.events.push({ type: 'goal', team });
  const gx = team === 'home' ? PITCH.x1 : PITCH.x0;
  const rng = mulberry32((Date.now() % 100000) | 0);
  for (let i = 0; i < 70; i++) {
    w.particles.push({
      x: gx, y: PITCH.centerY + (rng() - 0.5) * 120,
      vx: (team === 'home' ? -1 : 1) * (60 + rng() * 260),
      vy: (rng() - 0.7) * 320,
      color: pick(rng, CONFETTI_COLORS), life: 1.4 + rng() * 0.8,
    });
  }
  if (w.ball.owner) w.ball.owner.hasBall = false;
  w.ball.owner = null;
  w.ball.vx = 0; w.ball.vy = 0;
}

function endMatch(w) {
  w.state = 'fulltime';
  w.events.push({ type: 'whistle' });
  w.banner = null;
}

function stepBallTrail(w) {
  const b = w.ball;
  const speed = Math.hypot(b.vx, b.vy);
  if (speed > 240) {
    b.trail.unshift({ x: b.x, y: b.y });
    if (b.trail.length > 7) b.trail.pop();
  } else if (b.trail.length > 0) {
    b.trail.pop();
  }
}

function stepParticles(w, dt) {
  for (const pt of w.particles) {
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 340 * dt;
  }
  w.particles = w.particles.filter((pt) => pt.life > 0);
}

function separatePlayers(w) {
  const ps = w.players;
  for (let i = 0; i < ps.length; i++) {
    for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i], b = ps[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = TUNING.playerRadius * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d, ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
      }
    }
  }
}

function tryPossess(w) {
  const b = w.ball;
  if (b.owner) return;
  const speed = Math.hypot(b.vx, b.vy);
  let best = null, bestD = Infinity;
  for (const p of w.players) {
    const d = Math.hypot(p.x - b.x, p.y - b.y);
    const canTrap = b.intended === p ? d < TUNING.trapRange + 6 : (speed < TUNING.trapSpeed && d < TUNING.trapRange);
    if (canTrap && d < bestD) { best = p; bestD = d; }
  }
  if (best) {
    setOwner(w, best);
    if (w.lane) w.lane = null;
  }
}

// A fast ball (shot or hard pass) that hits a player is blocked, not trapped:
// it deflects off them at reduced speed. This is what makes the goalkeeper's
// dive a real save — without it, every shot on target is a goal.
function tryBlock(w) {
  const b = w.ball;
  if (b.owner) return;
  const speed = Math.hypot(b.vx, b.vy);
  if (speed < TUNING.trapSpeed) return;
  for (const p of w.players) {
    const dx = b.x - p.x, dy = b.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d >= 17 || d < 0.01) continue;
    const nx = dx / d, ny = dy / d;
    const dot = b.vx * nx + b.vy * ny;
    if (dot >= 0) continue; // ball already moving away from this player
    b.vx = (b.vx - 2 * dot * nx) * 0.45 + (Math.random() - 0.5) * 120;
    b.vy = (b.vy - 2 * dot * ny) * 0.45 + (Math.random() - 0.5) * 120;
    b.x = p.x + nx * 18;
    b.y = p.y + ny * 18;
    if (p.role === 'GK') {
      w.stats.saves += 1;
      w.events.push({ type: 'save' });
    } else {
      w.events.push({ type: 'block' });
    }
    return;
  }
}

function tryTackle(w) {
  const carrier = w.ball.owner;
  if (!carrier) return;
  // Fresh possession is shielded: a carrier just trapped the ball cannot be
  // tackled for 0.7 s, so the ball can actually be kept and played.
  if (w.now - (w.ball.ownerSince || 0) < 0.7) return;
  for (const p of w.players) {
    if (p.team === carrier.team || p.tackleCd > 0) continue;
    const d = Math.hypot(p.x - carrier.x, p.y - carrier.y);
    if (d < TUNING.tackleRange) {
      p.tackleCd = 1.4;
      // A tackle is a gamble, not a guarantee: 55% it wins the ball,
      // otherwise the tackler stumbles past and the carrier keeps it.
      if (Math.random() < 0.55) {
        const dx = carrier.x - p.x, dy = carrier.y - p.y;
        const len = Math.hypot(dx, dy) || 1;
        looseBall(w, (dx / len) * 250 + carrier.vx * 0.4, (dy / len) * 250 + carrier.vy * 0.4);
        carrier.stumble = 0.35;
        carrier.vx *= 0.3; carrier.vy *= 0.3;
        w.stats.tackles += 1;
        w.events.push({ type: 'tackle' });
      } else {
        p.stumble = 0.3;
      }
      return;
    }
  }
}

// ---- helpers used by ai.js / shots.js --------------------------------------

export function teamOf(w, teamKey) {
  return w.players.filter((p) => p.team === teamKey);
}

export function ballCarrier(w) {
  return w.ball.owner;
}

export function nearestTo(w, x, y, teamKey) {
  let best = null, bestD = Infinity;
  for (const p of w.players) {
    if (teamKey && p.team !== teamKey) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) { best = p; bestD = d; }
  }
  return best;
}

export function goalTarget(teamKey) {
  const attack = TEAMS[teamKey].attacks;
  return { x: attack === 1 ? PITCH.x1 : PITCH.x0, y: PITCH.centerY };
}

export function ownGoal(teamKey) {
  const attack = TEAMS[teamKey].attacks;
  return { x: attack === 1 ? PITCH.x0 : PITCH.x1, y: PITCH.centerY };
}

export function distToGoal(p, teamKey) {
  const g = goalTarget(teamKey);
  return Math.hypot(p.x - g.x, p.y - g.y);
}

export function clockText(elapsed) {
  const m = Math.floor(elapsed);
  const s = Math.floor((elapsed - m) * 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
