// Bridge Breaker — every tuning number, colour and layout constant in one place.
// The playfield is a fixed 1280x800 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 800 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Gravity in px/s^2 inside the position-based solver. */
export const GRAVITY = 900;

/** How many solver substeps each frame runs, and constraint passes per substep. */
export const SUBSTEPS = 2;
export const SOLVER_PASSES = 40;

/** Money the player may spend on material. */
export const BUDGET = 1000;

/** The gorge: cliffs end at these x positions, the deck runs across at DECK_Y. */
export const GORGE = {
  leftEdge: 360,
  rightEdge: 920,
  deckY: 300,
  riverY: 690,
  cliffTop: 300,
};

/** Build grid: node columns every 70 px, four rows below the deck. */
export const GRID = {
  x0: 290,
  xStep: 70,
  columns: 11,
  rowsY: [300, 370, 440, 510],
};

/** Two nodes may be joined only this far apart (px): adjacent, skip-one and diagonals. */
export const MAX_MEMBER_LEN = 175;

/** Refund when a member is erased, as a share of its cost. */
export const REFUND = 0.5;

/** At most this many stone pillars may stand in the river. */
export const MAX_PILLARS = 3;

/**
 * One buildable part. stiffness is the share of the length error one solver pass
 * corrects; strength is the force (kg·px/s^2, shown as kN) at which the member
 * snaps — the solver measures the force from the positional correction the member
 * performs each step, so a member carrying real load reads real force.
 */
export const PARTS = {
  wood: {
    id: 'wood', key: '1', name: 'Wood Beam', short: 'WOOD',
    cost: 8, mass: 6, strength: 2200000, stiffness: 1.0, compliance: 3e-6, breakStrain: 0.010,
    width: 7, color: '#8a5a2b', dark: '#5e3c1a',
    blurb: 'Cheap, light, snaps early',
  },
  steel: {
    id: 'steel', key: '2', name: 'Steel Beam', short: 'STEEL',
    cost: 25, mass: 14, strength: 6000000, stiffness: 1.0, compliance: 1e-6, breakStrain: 0.006,
    width: 8, color: '#6f8fb0', dark: '#42586e',
    blurb: 'Heavy, holds 2.7x wood',
  },
  cable: {
    id: 'cable', key: '3', name: 'Steel Cable', short: 'CABLE',
    cost: 6, mass: 2, strength: 3000000, stiffness: 1.0, compliance: 2e-6, breakStrain: 0.02,
    width: 3, color: '#3a3f46', dark: '#22252a', tensionOnly: true,
    blurb: 'Tension only — goes slack',
  },
  pillar: {
    id: 'pillar', key: '4', name: 'Stone Pillar', short: 'PILLAR',
    cost: 40, mass: 60, strength: 1000000000, stiffness: 1.0, compliance: 1e-7, breakStrain: 0.05,
    width: 16, color: '#9a938a', dark: '#6f6a62',
    blurb: 'Ground support, unbreakable',
  },
};
export const PART_ORDER = ['wood', 'steel', 'cable', 'pillar'];

/** The load-test trucks: beat one to unlock the next, heavier one. */
export const TRUCKS = [
  { level: 1, mass: 2400, label: 'TRUCK 1', speed: 62 },
  { level: 2, mass: 3600, label: 'TRUCK 2', speed: 58 },
  { level: 3, mass: 5200, label: 'TRUCK 3', speed: 54 },
];

/** Truck geometry (px) and how far a deck node may sink before the truck tips off it. */
export const TRUCK = { width: 96, height: 44, wheelR: 11, dropLimit: 110, startX: 235, finishX: 965 };

/** HUD + toolbar geometry, shared by the renderer and the click handling. */
export const UI = {
  hudH: 64,
  toolbar: { x: 0, y: 64, w: 200, h: 736 },
  buildArea: { x: 200, y: 64, w: 1080, h: 736 },
  buttons: {
    test: { x: 1010, y: 10, w: 128, h: 44 },
    build: { x: 1010, y: 10, w: 128, h: 44 },
    clear: { x: 1150, y: 10, w: 118, h: 44 },
  },
  result: { x: 390, y: 150, w: 500, h: 460 },
};

/** Stress colour stops: green (safe) -> amber -> red (about to snap). */
export const STRESS_COLORS = [
  { at: 0, color: [63, 174, 90] },
  { at: 0.55, color: [232, 184, 44] },
  { at: 0.8, color: [232, 110, 44] },
  { at: 1, color: [214, 48, 48] },
];

export const BEST_KEY = 'bridge-breaker-best-efficiency';
export const UNLOCK_KEY = 'bridge-breaker-unlock-level';
