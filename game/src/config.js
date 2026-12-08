// Liga Kampung — Garuda Cup: every number the game tunes lives here, so a balance
// change touches one file and nothing else. Units are pitch pixels unless noted;
// match time is shown as a 90-minute clock over a 3-minute real match.
export const CANVAS_W = 1280;
export const CANVAS_H = 720;

// The pitch sits inside the stands with a margin all round.
export const PITCH = {
  x: 110, y: 78, w: 1060, h: 564,
  line: '#f4f6f0', stripeA: '#41b864', stripeB: '#2e8a49',
  // Goal mouths sit on the left and right touchlines, centred vertically.
  goalHalf: 62, goalDepth: 26,
  boxW: 150, boxH: 300, sixYardW: 62, sixYardH: 170,
};

export const TEAMS = {
  home: {
    key: 'home', name: 'GARUDA MERAH', short: 'GRD',
    shirt: '#d7263d', shorts: '#ffffff', socks: '#d7263d',
    trim: '#ffffff', number: '#ffffff', attacksRight: true,
  },
  away: {
    key: 'away', name: 'BIRU SAMUDRA', short: 'BIR',
    shirt: '#1d5fd6', shorts: '#0e2a5e', socks: '#1d5fd6',
    trim: '#ffd23f', number: '#ffffff', attacksRight: false,
  },
};

// Five a side: one keeper and four outfielders. Spots are fractions of the pitch,
// measured from the team's own goal, so the same table serves both ends.
export const FORMATION = [
  { role: 'GK', x: 0.04, y: 0.50 },
  { role: 'DF', x: 0.28, y: 0.24 },
  { role: 'DF', x: 0.28, y: 0.76 },
  { role: 'MF', x: 0.50, y: 0.38 },
  { role: 'FW', x: 0.68, y: 0.55 },
];

export const PLAYER = {
  radius: 13,
  walkSpeed: 205, sprintSpeed: 305,
  accel: 1500, friction: 0.86,
  staminaMax: 100, sprintDrain: 34, staminaRegen: 16,
  tackleRange: 26, tackleCooldown: 0.9, tackleWin: 0.62,
};

export const BALL = {
  radius: 9, friction: 0.985, stopSpeed: 6,
  passSpeed: 520, shootBase: 620, shootMax: 980,
  maxRise: 46, // pixels of shadow lift at full power, so a shot visibly rises
  trapRadius: 20,
};

export const MATCH = {
  halfSeconds: 90,           // real seconds per half; clock shows 45:00 per half
  goalPause: 2.6,            // seconds the goal banner stays up
  halftimePause: 3.0,
  kickoffPause: 1.0,
  goalKickSpot: 0.14,        // fraction of pitch length for a goal kick
};

// How far the camera-free view lets a shot shake, in pixels.
export const GOAL_SHAKE = 7;
