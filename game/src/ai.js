// ai.js — teammate runs, opponent pressing and the goalkeeper.
// One job: decide where every non-human player moves, and when the AI
// carrier passes or shoots. Never touches rendering or input.

import { PITCH, TEAMS, TUNING } from './config.js';
import { ballCarrier, teamOf, nearestTo, goalTarget, ownGoal, distToGoal } from './world.js';
import { doPass, doShoot } from './shots.js';

function steer(p, tx, ty, speed, dt) {
  const dx = tx - p.x, dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  let dvx = 0, dvy = 0;
  if (d > 4) { dvx = (dx / d) * speed; dvy = (dy / d) * speed; }
  const k = Math.min(1, dt * 9);
  p.vx += (dvx - p.vx) * k;
  p.vy += (dvy - p.vy) * k;
}

function pressTarget(w, p, carrier) {
  // Chase the intercept point, not the carrier's heels.
  return { x: carrier.x + carrier.vx * 0.18, y: carrier.y + carrier.vy * 0.18 };
}

function goalkeeperMove(w, gk, dt) {
  const b = w.ball;
  const own = ownGoal(gk.team);
  const ballComing = b.owner === null && Math.hypot(b.vx, b.vy) > 420;
  const towardOwn = (gk.team === 'home' ? b.vx < 0 : b.vx > 0);
  const nearGoal = Math.abs(b.x - own.x) < 280;
  if (ballComing && towardOwn && nearGoal) {
    // Dive at the ball.
    steer(gk, b.x, b.y, 320, dt);
    return;
  }
  const gx = own.x + (gk.team === 'home' ? 22 : -22);
  const gy = Math.max(PITCH.goalTop + 24, Math.min(PITCH.goalBottom - 24, b.y));
  steer(gk, gx, gy, 200, dt);
}

function carrierDecision(w, carrier, dt) {
  // AI carriers act about twice a second: dribble, pass under pressure, shoot close in.
  if (w.now - (carrier.lastDecision || 0) < 0.5) return;
  carrier.lastDecision = w.now;
  const goal = goalTarget(carrier.team);
  const dist = distToGoal(carrier, carrier.team);
  const presser = nearestTo(w, carrier.x, carrier.y, carrier.team === 'home' ? 'away' : 'home');
  const pressed = presser && Math.hypot(presser.x - carrier.x, presser.y - carrier.y) < 55;
  if (dist < 280) {
    doShoot(w, carrier, 0.55 + Math.random() * 0.35, goal.y + (Math.random() - 0.5) * 160);
    return;
  }
  if (pressed) {
    // Pass to the teammate furthest upfield with the most space.
    const mates = teamOf(w, carrier.team).filter((m) => m !== carrier);
    let best = null, bestScore = -Infinity;
    for (const m of mates) {
      const forward = (goal.x - carrier.x) * (m.x - carrier.x) + (goal.y - carrier.y) * (m.y - carrier.y);
      const nearestOpp = nearestTo(w, m.x, m.y, carrier.team === 'home' ? 'away' : 'home');
      const space = nearestOpp ? Math.hypot(nearestOpp.x - m.x, nearestOpp.y - m.y) : 999;
      const score = forward / 1000 + space / 100;
      if (score > bestScore) { best = m; bestScore = score; }
    }
    if (best) doPass(w, carrier, best.x, best.y);
  }
}

export function decideMoves(w, dt, controlled) {
  const carrier = ballCarrier(w);
  for (const p of w.players) {
    if (p === controlled) continue;
    if (p.role === 'GK') { goalkeeperMove(w, p, dt); continue; }

    const order = w.runOrders.get(p);
    if (order && w.now < order.until) {
      steer(p, order.x, order.y, TUNING.sprintSpeed, dt);
      continue;
    }
    if (order) w.runOrders.delete(p);

    const hasBall = carrier && carrier.team === p.team;
    const goal = goalTarget(p.team);
    const shift = (w.ball.x - PITCH.centerX) * 0.28;

    if (carrier === p) {
      // AI carrier dribbles toward goal.
      steer(p, goal.x, p.y + (goal.y - p.y) * 0.35, TUNING.withBallSpeed, dt);
      carrierDecision(w, p, dt);
    } else if (hasBall) {
      // Teammates make runs: the forward attacks space, the rest support.
      if (p.role === 'FW') {
        const runX = p.x + (goal.x - p.x) * 0.45;
        const runY = Math.max(PITCH.y0 + 40, Math.min(PITCH.y1 - 40, p.y + (goal.y - p.y) * 0.2));
        steer(p, runX, runY, TUNING.walkSpeed, dt);
      } else if (p.role === 'MF') {
        steer(p, (w.ball.x + goal.x) / 2, (w.ball.y + goal.y) / 2, TUNING.walkSpeed * 0.9, dt);
      } else {
        steer(p, p.hx + shift, p.hy, TUNING.walkSpeed * 0.8, dt);
      }
    } else {
      // Defending: the two nearest press, the rest stay goal-side.
      const mates = teamOf(w, p.team).filter((m) => m.role !== 'GK');
      const sorted = [...mates].sort((a, b) =>
        Math.hypot(a.x - w.ball.x, a.y - w.ball.y) - Math.hypot(b.x - w.ball.x, b.y - w.ball.y));
      const pressing = carrier && sorted.indexOf(p) < 2;
      if (pressing) {
        const t = pressTarget(w, p, carrier);
        steer(p, t.x, t.y, TUNING.sprintSpeed * 0.85, dt);
      } else {
        steer(p, p.hx + shift, p.hy + (w.ball.y - PITCH.centerY) * 0.18, TUNING.walkSpeed * 0.85, dt);
      }
    }
  }
}

// Human-driven player: velocity from the input axis, with sprint + stamina.
export function driveHuman(w, p, ax, ay, sprint, dt) {
  const sprinting = sprint && p.stamina > 1 && (ax !== 0 || ay !== 0);
  if (sprinting) p.stamina = Math.max(0, p.stamina - TUNING.staminaDrain * dt);
  else p.stamina = Math.min(100, p.stamina + TUNING.staminaRegen * dt);
  let speed = p.hasBall ? TUNING.withBallSpeed : TUNING.walkSpeed;
  if (sprinting) speed = TUNING.sprintSpeed;
  if (p.stumble > 0) speed *= 0.4;
  const k = Math.min(1, dt * 12);
  p.vx += (ax * speed - p.vx) * k;
  p.vy += (ay * speed - p.vy) * k;
}
