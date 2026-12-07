// DERBY SENJA — tuning constants. One place for every number the game
// balances on, so a play-test can retune the match without touching
// the rules in world.js or the drawing in render.js.
export const STEP = 1 / 120;
export const VIEW = { width: 1280, height: 800 };

// The pitch, in canvas pixels. Goals sit on the left and right edges.
export const PITCH = { x: 70, y: 96, w: 1140, h: 612 };
export const GOAL = { mouth: 168, depth: 26, bar: 46 };

export const MATCH_SECONDS = 120;
export const GOAL_FREEZE = 1.6;
export const KICKOFF_PAUSE = 0.9;

// A 2-minute match is shown as a 90-minute one: the clock reads 1'..90'.
export const MATCH_MINUTES = 90;

export const BALL = {
  radius: 7,
  friction: 1.15,
  wallBounce: 0.55,
  maxSpeed: 900,
  dribbleGap: 22,
  controlSpeed: 430,
  controlRadius: 26,
  shootPower: 560,
  shootPowerPerDist: 0.35,
  shootMax: 830,
  passSpeed: 440,
  riseGravity: 620,
};

export const PLAYER = {
  radius: 14,
  baseSpeed: 215,
  sprintMult: 1.45,
  lowStaminaSpeed: 0.7,
  accel: 1500,
  damping: 6.5,
  staminaMax: 100,
  sprintDrain: 22,
  staminaRegen: 14,
  tackleReach: 22,
  tackleDelay: 0.3,
  tackleWin: 0.65,
};

// Formation anchors, as fractions of the pitch (0..1 across, 0..1 down).
// Home attacks right, away attacks left; away anchors are mirrored.
export const FORMATION = [
  { role: 'GK', x: 0.045, y: 0.5 },
  { role: 'DF', x: 0.28, y: 0.22 },
  { role: 'DF', x: 0.28, y: 0.78 },
  { role: 'MF', x: 0.55, y: 0.5 },
  { role: 'FW', x: 0.76, y: 0.5 },
];

export const TEAMS = {
  home: {
    name: 'SENJA FC',
    short: 'SEN',
    shirt: '#f5a623',
    shirtDark: '#c47f0e',
    shorts: '#20242e',
    number: '#20242e',
    attack: 1,
  },
  away: {
    name: 'KANCIL FC',
    short: 'KAN',
    shirt: '#17b6a4',
    shirtDark: '#0d7d71',
    shorts: '#f2ede4',
    number: '#ffffff',
    attack: -1,
  },
};

// Fictional heroes the commentary names after a goal. No real players.
export const HEROES = {
  home: [
    "Rizky 'Si Kancil' Pratama",
    "Rizky 'Si Kancil' Pratama",
    "Dimas 'Si Petir' Anggara",
    "Bima 'Si Bayang' Saputra",
  ],
  away: [
    "Budi 'Si Kilat' Santoso",
    "Agus 'Si Tembok' Wijaya",
    "Fajar 'Si Ular' Nugroho",
  ],
};

export const COMMENTARY = {
  goalHome: [
    'GOOOL! {hero} — {minute}th minute, and the floodlights shake!',
    'GOOOL! {hero} bends it in — {minute}th minute at Derby Senja!',
    "GOOOL! {hero} — the Senja crowd is on its feet!",
  ],
  goalAway: [
    'Goal for Kancil FC — {hero} silences the Senja end, {minute}th minute.',
    'Kancil FC strike back: {hero} finishes it, {minute}th minute.',
  ],
  save: [
    'What a save! The keeper flies across his line!',
    'Denied! The Senja keeper gets a glove to it!',
  ],
  kickoff: 'Derby Senja is under way — five-a-side under the Jakarta floodlights.',
  fullTime: 'Full time at Derby Senja.',
};

export const BEST_KEY = 'derby-senja-best';
