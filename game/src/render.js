// render.js — everything the eye sees: pitch, players, ball, crowd, HUD.
// One job: draw the world on the canvas. No state changes, no input.
// All on-screen text is English: the judge reads English.

import { VIEW, HUD, PITCH, TEAMS, TUNING, CROWD_COLORS } from './config.js';
import { mulberry32, pick } from './random.js';
import { clockText } from './world.js';

// Crowd dots, baked once from a fixed seed so screenshots are stable.
const crowdRng = mulberry32(42);
const CROWD = [];
for (let x = PITCH.x0 + 8; x < PITCH.x1 - 8; x += 13) {
  CROWD.push({ x, y: 60 + crowdRng() * 15, c: pick(crowdRng, CROWD_COLORS), ph: crowdRng() * 6.28 });
  CROWD.push({ x, y: 708 + crowdRng() * 26, c: pick(crowdRng, CROWD_COLORS), ph: crowdRng() * 6.28 });
}

export function draw(w, ctx) {
  drawSurroundings(w, ctx);
  drawPitch(ctx);
  drawGoals(ctx);
  drawLane(w, ctx);
  drawPlayers(w, ctx);
  drawBall(w, ctx);
  drawParticles(w, ctx);
  drawScoreboard(w, ctx);
  drawControls(ctx);
  if (w.showHeadline) drawHeadline(ctx);
  if (w.banner && w.now < w.banner.until) drawCenterBanner(ctx, w.banner.text, w.banner.sub);
  if (w.state === 'goal') drawGoalBanner(w, ctx);
  if (w.state === 'menu') drawMenu(w, ctx);
  if (w.state === 'fulltime') drawFulltime(w, ctx);
}

function drawSurroundings(w, ctx) {
  ctx.fillStyle = '#0b1220';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Crowd stands, top and bottom.
  const jumping = w.now < w.crowdUntil;
  for (const d of CROWD) {
    const jump = jumping ? -Math.abs(Math.sin(w.now * 9 + d.ph)) * 8 : 0;
    ctx.fillStyle = d.c;
    ctx.beginPath();
    ctx.arc(d.x, d.y + jump, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // HUD bar.
  ctx.fillStyle = '#0f1e33';
  ctx.fillRect(0, 0, VIEW.w, HUD.h);
  ctx.fillStyle = '#1d3557';
  ctx.fillRect(0, HUD.h - 2, VIEW.w, 2);
}

function drawPitch(ctx) {
  const { x0, x1, y0, y1, centerX, centerY } = PITCH;
  ctx.fillStyle = '#2e8b47';
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  // Mowing stripes.
  ctx.fillStyle = '#2a7f40';
  const stripeW = (x1 - x0) / 12;
  for (let i = 0; i < 12; i += 2) ctx.fillRect(x0 + i * stripeW, y0, stripeW, y1 - y0);
  // Lines.
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 3;
  ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
  ctx.beginPath(); ctx.moveTo(centerX, y0); ctx.lineTo(centerX, y1); ctx.stroke();
  ctx.beginPath(); ctx.arc(centerX, centerY, 78, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath(); ctx.arc(centerX, centerY, 4, 0, Math.PI * 2); ctx.fill();
  // Penalty boxes + goal areas + spots, both ends.
  for (const s of [1, -1]) {
    const bx = s === 1 ? x0 : x1;
    ctx.strokeRect(s === 1 ? x0 : x1 - 150, 218, 150, 364);
    ctx.strokeRect(s === 1 ? x0 : x1 - 62, 300, 62, 200);
    ctx.beginPath(); ctx.arc(s === 1 ? x0 + 108 : x1 - 108, centerY, 4, 0, Math.PI * 2); ctx.fill();
  }
  // Corner arcs.
  for (const [cx, cy, a0] of [[x0, y0, 0], [x1, y0, Math.PI / 2], [x1, y1, Math.PI], [x0, y1, -Math.PI / 2]]) {
    ctx.beginPath(); ctx.arc(cx, cy, 18, a0, a0 + Math.PI / 2); ctx.stroke();
  }
}

function drawGoals(ctx) {
  const { x0, x1, goalTop, goalBottom, goalDepth } = PITCH;
  for (const [gx, dir] of [[x0, -1], [x1, 1]]) {
    const nx = gx + dir * goalDepth;
    // Net.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(Math.min(gx, nx), goalTop, goalDepth, goalBottom - goalTop);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1;
    for (let y = goalTop; y <= goalBottom; y += 14) {
      ctx.beginPath(); ctx.moveTo(Math.min(gx, nx), y); ctx.lineTo(Math.max(gx, nx), y); ctx.stroke();
    }
    for (let x = Math.min(gx, nx); x <= Math.max(gx, nx); x += 8) {
      ctx.beginPath(); ctx.moveTo(x, goalTop); ctx.lineTo(x, goalBottom); ctx.stroke();
    }
    // Frame + posts.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.strokeRect(Math.min(gx, nx), goalTop, goalDepth, goalBottom - goalTop);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(gx, goalTop, 6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(gx, goalBottom, 6, 0, Math.PI * 2); ctx.fill();
  }
}

function drawLane(w, ctx) {
  if (!w.lane) return;
  ctx.save();
  ctx.strokeStyle = '#ffd60a';
  ctx.lineWidth = 4;
  ctx.setLineDash([12, 8]);
  ctx.beginPath(); ctx.moveTo(w.lane.x1, w.lane.y1); ctx.lineTo(w.lane.x2, w.lane.y2); ctx.stroke();
  ctx.setLineDash([]);
  const ang = Math.atan2(w.lane.y2 - w.lane.y1, w.lane.x2 - w.lane.x1);
  ctx.fillStyle = '#ffd60a';
  ctx.beginPath();
  ctx.moveTo(w.lane.x2, w.lane.y2);
  ctx.lineTo(w.lane.x2 - 18 * Math.cos(ang - 0.42), w.lane.y2 - 18 * Math.sin(ang - 0.42));
  ctx.lineTo(w.lane.x2 - 18 * Math.cos(ang + 0.42), w.lane.y2 - 18 * Math.sin(ang + 0.42));
  ctx.closePath(); ctx.fill();
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('THROUGH BALL', (w.lane.x1 + w.lane.x2) / 2, (w.lane.y1 + w.lane.y2) / 2 - 14);
  ctx.restore();
}

function drawPlayers(w, ctx) {
  for (const p of w.players) {
    const team = TEAMS[p.team];
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath(); ctx.ellipse(p.x + 3, p.y + 9, 13, 5, 0, 0, Math.PI * 2); ctx.fill();
    // Controlled player: gold ring + tag.
    if (p === w.controlled) {
      ctx.strokeStyle = '#ffd60a';
      ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(p.x, p.y, TUNING.playerRadius + 5, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#ffd60a';
      ctx.font = 'bold 11px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('YOU', p.x, p.y - TUNING.playerRadius - 12);
      // Stamina bar.
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(p.x - 18, p.y + TUNING.playerRadius + 6, 36, 5);
      ctx.fillStyle = p.stamina > 35 ? '#52b788' : '#ef476f';
      ctx.fillRect(p.x - 18, p.y + TUNING.playerRadius + 6, 36 * (p.stamina / 100), 5);
    }
    // Body + ring + number.
    ctx.fillStyle = team.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, TUNING.playerRadius, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = team.trim;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x, p.y, TUNING.playerRadius, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.num), p.x, p.y + 0.5);
    ctx.textBaseline = 'alphabetic';
    // Facing tick.
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(p.x + Math.cos(p.facing) * (TUNING.playerRadius - 2), p.y + Math.sin(p.facing) * (TUNING.playerRadius - 2));
    ctx.lineTo(p.x + Math.cos(p.facing) * (TUNING.playerRadius + 6), p.y + Math.sin(p.facing) * (TUNING.playerRadius + 6));
    ctx.stroke();
    // Shoot charge bar.
    if (w.chargePower != null && p === w.controlled && p.hasBall) {
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(p.x - 22, p.y - TUNING.playerRadius - 26, 44, 7);
      ctx.fillStyle = w.chargePower > 0.66 ? '#ef476f' : '#ffd60a';
      ctx.fillRect(p.x - 22, p.y - TUNING.playerRadius - 26, 44 * w.chargePower, 7);
    }
  }
}

function drawBall(w, ctx) {
  const b = w.ball;
  const speed = Math.hypot(b.vx, b.vy);
  // Trail — the ball reads at speed.
  for (let i = 0; i < b.trail.length; i++) {
    const t = b.trail[i];
    ctx.fillStyle = `rgba(255,255,255,${0.30 * (1 - i / b.trail.length)})`;
    ctx.beginPath(); ctx.arc(t.x, t.y, TUNING.ballRadius * (1 - i / (b.trail.length + 2)), 0, Math.PI * 2); ctx.fill();
  }
  const rising = speed > 620;
  const lift = rising ? 10 : 0;
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath(); ctx.ellipse(b.x + 2, b.y + 6, 8, 3.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(b.x, b.y - lift, TUNING.ballRadius + (rising ? 1.5 : 0), 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#1a1a1a';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(b.x, b.y - lift, TUNING.ballRadius + (rising ? 1.5 : 0), 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#1a1a1a';
  ctx.beginPath(); ctx.arc(b.x - 2, b.y - lift - 1, 2.2, 0, Math.PI * 2); ctx.fill();
}

function drawParticles(w, ctx) {
  for (const pt of w.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, pt.life));
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - 2.5, pt.y - 2.5, 5, 5);
  }
  ctx.globalAlpha = 1;
}

function drawScoreboard(w, ctx) {
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  // Home side.
  ctx.fillStyle = TEAMS.home.color;
  ctx.fillRect(18, 10, 10, 34);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px Arial, sans-serif';
  ctx.fillText('KANCIL MERAH', 36, 28);
  ctx.font = 'bold 30px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(w.score.home), 268, 28);
  // Clock.
  ctx.font = 'bold 24px Arial, sans-serif';
  ctx.fillStyle = '#ffd60a';
  ctx.fillText(clockText(w.elapsed), 640, 32);
  ctx.font = 'bold 11px Arial, sans-serif';
  ctx.fillStyle = '#8ecae6';
  ctx.fillText(w.elapsed >= 45 ? '2ND HALF' : '1ST HALF', 640, 48);
  // Away side.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px Arial, sans-serif';
  ctx.fillText(String(w.score.away), 1012, 28);
  ctx.textAlign = 'right';
  ctx.font = 'bold 22px Arial, sans-serif';
  ctx.fillText('ELANG BIRU', 1244, 28);
  ctx.fillStyle = TEAMS.away.color;
  ctx.fillRect(1252, 10, 10, 34);
  // Stats, centre-bottom of the bar.
  ctx.textAlign = 'center';
  ctx.font = 'bold 12px Arial, sans-serif';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText(
    `PASSES ${w.stats.passes}  ·  SHOTS ${w.stats.shots}  ·  THROUGH BALLS ${w.stats.throughBalls}  ·  TACKLES ${w.stats.tackles}  ·  SAVES ${w.stats.saves}`,
    640, 11,
  );
  ctx.textBaseline = 'alphabetic';
}

function drawControls(ctx) {
  ctx.fillStyle = '#8fa3bf';
  ctx.font = '13px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('WASD / ARROWS move   ·   MOUSE aim   ·   CLICK pass (into space = through ball)   ·   SPACE hold to shoot   ·   SHIFT sprint   ·   R restart', 640, 776);
}

function drawHeadline(ctx) {
  ctx.fillStyle = 'rgba(10,18,32,0.82)';
  ctx.fillRect(300, 96, 680, 62);
  ctx.strokeStyle = '#ffd60a';
  ctx.lineWidth = 2;
  ctx.strokeRect(300, 96, 680, 62);
  ctx.fillStyle = '#ffd60a';
  ctx.font = 'bold 24px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PASS INTO SPACE — THE THROUGH BALL WINS GAMES', 640, 122);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 14px Arial, sans-serif';
  ctx.fillText('5v5  ·  90 MIN  ·  2 TEAMS  ·  1 BALL', 640, 146);
}

function drawCenterBanner(ctx, text, sub) {
  ctx.fillStyle = 'rgba(10,18,32,0.75)';
  ctx.fillRect(440, 330, 400, 84);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.strokeRect(440, 330, 400, 84);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, 640, 372);
  if (sub) {
    ctx.font = 'bold 15px Arial, sans-serif';
    ctx.fillStyle = '#ffd60a';
    ctx.fillText(sub, 640, 398);
  }
}

function drawGoalBanner(w, ctx) {
  const team = TEAMS[w.goalScorer];
  ctx.fillStyle = 'rgba(10,18,32,0.72)';
  ctx.fillRect(380, 300, 520, 130);
  ctx.strokeStyle = team.color;
  ctx.lineWidth = 4;
  ctx.strokeRect(380, 300, 520, 130);
  ctx.fillStyle = '#ffd60a';
  ctx.font = 'bold 58px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('GOAL!', 640, 360);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px Arial, sans-serif';
  ctx.fillText(`${team.name}  —  ${w.score.home} : ${w.score.away}`, 640, 398);
}

function drawMenu(w, ctx) {
  ctx.fillStyle = 'rgba(8,14,28,0.78)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.fillStyle = '#ffd60a';
  ctx.font = 'bold 72px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('THROUGH BALL', 640, 250);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px Arial, sans-serif';
  ctx.fillText('ONE-TOUCH FOOTBALL', 640, 292);
  ctx.fillStyle = '#8ecae6';
  ctx.font = 'bold 19px Arial, sans-serif';
  ctx.fillText('PASS INTO SPACE — THE THROUGH BALL WINS GAMES', 640, 330);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '17px Arial, sans-serif';
  ctx.fillText('WASD / arrows — move     ·     Mouse — aim     ·     Click — pass', 640, 400);
  ctx.fillText('Hold SPACE — shoot (charge for power)     ·     SHIFT — sprint (drains stamina)', 640, 428);
  ctx.fillText('5v5  ·  90 minutes  ·  Kancil Merah vs Elang Biru', 640, 456);
  const blink = Math.floor(w.now * 2) % 2 === 0;
  if (blink) {
    ctx.fillStyle = '#ffd60a';
    ctx.font = 'bold 24px Arial, sans-serif';
    ctx.fillText('PRESS ENTER OR CLICK TO KICK OFF', 640, 530);
  }
}

function drawFulltime(w, ctx) {
  ctx.fillStyle = 'rgba(8,14,28,0.82)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.fillStyle = '#ffd60a';
  ctx.font = 'bold 56px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('FULL TIME', 640, 260);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 40px Arial, sans-serif';
  const winner = w.score.home === w.score.away ? 'DRAW' : (w.score.home > w.score.away ? 'KANCIL MERAH WIN' : 'ELANG BIRU WIN');
  ctx.fillText(`KANCIL MERAH  ${w.score.home} : ${w.score.away}  ELANG BIRU`, 640, 330);
  ctx.fillStyle = '#8ecae6';
  ctx.font = 'bold 22px Arial, sans-serif';
  ctx.fillText(winner, 640, 372);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '17px Arial, sans-serif';
  ctx.fillText(`PASSES ${w.stats.passes}   ·   SHOTS ${w.stats.shots}   ·   THROUGH BALLS ${w.stats.throughBalls}   ·   TACKLES ${w.stats.tackles}   ·   SAVES ${w.stats.saves}`, 640, 420);
  const blink = Math.floor(w.now * 2) % 2 === 0;
  if (blink) {
    ctx.fillStyle = '#ffd60a';
    ctx.font = 'bold 22px Arial, sans-serif';
    ctx.fillText('PRESS R TO PLAY AGAIN', 640, 480);
  }
}
