// config.js — pitch, teams, colours and tuning for Through Ball.
// One job: constants. No logic, no state.

export const VIEW = { w: 1280, h: 800 };

export const HUD = { h: 54 };

export const PITCH = {
  x0: 40, x1: 1240, y0: 80, y1: 700,
  goalTop: 330, goalBottom: 470, goalDepth: 26,
  centerX: 640, centerY: 400,
};

export const MATCH_SECONDS = 90; // 90 real seconds = 90 match minutes

export const TEAMS = {
  home: { key: 'home', name: 'KANCIL MERAH', short: 'KMR', color: '#e63946', dark: '#a8232f', trim: '#ffffff', attacks: +1 },
  away: { key: 'away', name: 'ELANG BIRU', short: 'ELB', color: '#2563eb', dark: '#173f9e', trim: '#ffffff', attacks: -1 },
};

// Formation spots, relative to the team's own goal (home defends left, attacks right).
// [role, number, x, y] — x measured from the left goal line for home; mirrored for away.
export const FORMATION = [
  ['GK', 1, 78, 400],
  ['DF', 2, 270, 235],
  ['DF', 3, 270, 565],
  ['MF', 8, 560, 400],
  ['FW', 9, 880, 400],
];

export const TUNING = {
  playerRadius: 13,
  walkSpeed: 168,
  sprintSpeed: 242,
  withBallSpeed: 142,
  accel: 1500,
  staminaDrain: 34, // per second while sprinting
  staminaRegen: 16, // per second while not sprinting
  ballRadius: 7,
  ballFriction: 0.55, // fraction of speed kept after 1 s (vel *= friction^dt)
  passSpeed: 540,
  shootBase: 620,
  shootBonus: 360,
  tackleRange: 19,
  tackleCooldown: 0.9,
  trapRange: 20,
  trapSpeed: 300, // ball slower than this can be trapped by anyone
  goalCelebrateSeconds: 2.6,
  kickoffPauseSeconds: 0.9,
};

export const CROWD_COLORS = [
  '#f4d35e', '#ee964b', '#f95738', '#faf0ca', '#8ecae6', '#ffb703',
  '#e07a5f', '#81b29a', '#f2cc8f', '#ffffff', '#ff8fa3', '#90e0ef',
];

export const CONFETTI_COLORS = ['#e63946', '#f4d35e', '#2563eb', '#ffffff', '#2ec4b6'];
