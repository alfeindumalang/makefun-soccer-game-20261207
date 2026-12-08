// Sawah Cup: every tuning number and colour in one place. The pitch is a
// fixed 1280x720 logical area; the renderer scales it to the window, so no
// rule below depends on the screen size. Tim Sawah (green) attacks right,
// Tim Durian (red) attacks left. A match lasts two minutes of play.

export const FIELD = { width: 1280, height: 720 };

/** The pitch rectangle, inside the crowd stands. */
export const PITCH = { left: 70, top: 90, right: 1210, bottom: 630 };

/** Goal mouths: the vertical span of each goal on its goal line. */
export const GOAL = { top: 305, bottom: 415, depth: 26 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** Seconds of play in a full match (overridable with ?time=N). */
export const MATCH_SECONDS = 120;

/** Seconds the GOOOL! banner holds play after a goal. */
export const CELEBRATION_SECONDS = 2.2;

export const BALL = {
  radius: 9,
  /** How fast a loose ball slows down, per second. */
  drag: 1.6,
  /** Speed of a tapped pass, and the fastest charged shot. */
  passSpeed: 620,
  shotMin: 560,
  shotMax: 980,
  /** How long Space must be held for a full-power shot. */
  chargeTime: 0.8,
  /** Below this charge a Space release is a pass, not a shot. */
  passCharge: 0.35,
};

export const PLAYER = {
  radius: 14,
  /** Walk speed; holding Shift sprints and burns stamina. */
  speed: 255,
  sprintSpeed: 335,
  /** Stamina: 100 at kickoff, sprint drains, rest refills. */
  staminaMax: 100,
  sprintDrain: 26,
  staminaRegen: 15,
  /** How close a player must be to take a loose ball. */
  pickup: 24,
  /** How close a defender must be to win the ball off a carrier. */
  tackle: 22,
  /** Steals per second while a defender crowds the carrier. */
  stealRate: 1.1,
};

export const AI = {
  /** How fast an AI outfield player runs (a touch slower than the human). */
  speed: 235,
  /** Goalkeeper speed along the line, and the dive burst when a shot nears. */
  keeperSpeed: 110,
  keeperDive: 260,
  /** How long a keeper waits before reacting to a shot, in seconds. */
  keeperReaction: 0.22,
  /** AI shoots once it is this close to the goal it attacks. */
  shootRange: 260,
  /** AI dribbles toward goal until it is this far out, then looks to shoot. */
  dribbleRange: 380,
};

/** Kit colours and names for the two village teams. */
export const TEAMS = {
  home: {
    name: 'TIM SAWAH',
    short: 'SAWAH',
    kit: '#2fae4e',
    trim: '#e8f5e9',
    keeperKit: '#f2c94c',
  },
  away: {
    name: 'TIM DURIAN',
    short: 'DURIAN',
    kit: '#d93b3b',
    trim: '#fff3e0',
    keeperKit: '#4fc3f7',
  },
};

/** The five shirts on each side: keeper, two defenders, two forwards. */
export const FORMATION = [
  { role: 'keeper', x: 0.06, y: 0.5, number: 1 },
  { role: 'defender', x: 0.3, y: 0.28, number: 2 },
  { role: 'defender', x: 0.3, y: 0.72, number: 3 },
  { role: 'forward', x: 0.55, y: 0.32, number: 9 },
  { role: 'forward', x: 0.55, y: 0.68, number: 10 },
];

/** The human plays the number 10 forward of Tim Sawah. */
export const HUMAN_NUMBER = 10;

export const PALETTE = {
  grassLight: '#3da33f',
  grassDark: '#358f38',
  line: '#f2f7f2',
  stand: '#2b3a4a',
  crowdDot: '#ffd54f',
  ball: '#ffffff',
  ballShadow: 'rgba(0, 0, 0, 0.35)',
  panel: 'rgba(16, 28, 20, 0.82)',
  text: '#f4f8f4',
  muted: '#b9c8bb',
  banner: '#ffd54f',
  bannerText: '#20301f',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'sawah-cup.best';
