// shots.js — passing, the through ball, and shooting.
// One job: turn a player's intent into ball movement. No rendering, no AI.

import { PITCH, TUNING } from './config.js';
import { kickBall, teamOf, goalTarget, setOwner } from './world.js';

// Pass toward (aimX, aimY). Picks the teammate best aligned with the aim;
// when the aim leads into open space ahead of a runner, the ball is played
// into that space as a through ball and the runner is ordered to chase it.
// Returns 'pass' | 'through' | null.
export function doPass(w, passer, aimX, aimY) {
  const mates = teamOf(w, passer.team).filter((m) => m !== passer);
  const adx = aimX - passer.x, ady = aimY - passer.y;
  const aimLen = Math.hypot(adx, ady) || 1;
  const aimUx = adx / aimLen, aimUy = ady / aimLen;

  let best = null, bestScore = -Infinity, bestLead = 0;
  for (const m of mates) {
    const dx = m.x - passer.x, dy = m.y - passer.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 55 || dist > 680) continue;
    const align = (dx * aimUx + dy * aimUy) / dist; // cos of angle to aim
    if (align < 0.55) continue;
    // Lead the receiver: the ball arrives where they are running to.
    const lead = Math.min(110, dist * 0.22);
    const lx = m.x + m.vx * 0.28, ly = m.y + m.vy * 0.28;
    const score = align * 2 - dist / 700 + (Math.abs(m.vx) + Math.abs(m.vy)) / 900;
    if (score > bestScore) { best = m; bestScore = score; bestLead = lead; }
  }

  if (best) {
    const tx = best.x + best.vx * 0.3, ty = best.y + best.vy * 0.3;
    kickBall(w, passer.x, passer.y, tx, ty, TUNING.passSpeed, best);
    w.stats.passes += 1;
    const through = bestLead > 65 || Math.hypot(best.vx, best.vy) > 120;
    if (through) {
      w.stats.throughBalls += 1;
      w.lane = { x1: passer.x, y1: passer.y, x2: tx, y2: ty, until: w.now + 0.9 };
      return 'through';
    }
    return 'pass';
  }

  // No teammate in the aim cone: play it into space and send the forward after it.
  const tx = Math.max(PITCH.x0 + 30, Math.min(PITCH.x1 - 30, passer.x + aimUx * 330));
  const ty = Math.max(PITCH.y0 + 30, Math.min(PITCH.y1 - 30, passer.y + aimUy * 330));
  kickBall(w, passer.x, passer.y, tx, ty, TUNING.passSpeed, null);
  w.stats.passes += 1;
  w.stats.throughBalls += 1;
  w.lane = { x1: passer.x, y1: passer.y, x2: tx, y2: ty, until: w.now + 0.9 };
  const fw = teamOf(w, passer.team).find((m) => m.role === 'FW');
  if (fw) w.runOrders.set(fw, { x: tx, y: ty, until: w.now + 1.6 });
  return 'through';
}

// Shoot at the opponent's goal. aimY bends the target inside the mouth;
// power 0..1 sets the speed. Returns true when a shot was taken.
export function doShoot(w, shooter, power, aimY) {
  if (w.ball.owner !== shooter) return false;
  const goal = goalTarget(shooter.team);
  const p = Math.max(0.15, Math.min(1, power));
  const targetY = Math.max(
    PITCH.goalTop + 14,
    Math.min(PITCH.goalBottom - 14, goal.y + (aimY - goal.y) * 0.55),
  );
  kickBall(w, shooter.x, shooter.y, goal.x, targetY, TUNING.shootBase + TUNING.shootBonus * p, null);
  w.stats.shots += 1;
  setOwner(w, null); // ball is loose the moment it leaves the boot
  return true;
}
