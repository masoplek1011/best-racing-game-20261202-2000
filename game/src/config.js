// Rally Chaos — every tuning number, stage shape and colour in one place.
// The race runs on a fixed 1280x800 logical frame; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const VIEW = { width: 1280, height: 800 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

/** Laps in every stage race. */
export const LAPS = 3;

/** How wide the road is, in world units. */
export const TRACK_WIDTH = 170;

/** Seconds of countdown lights before GO. */
export const COUNTDOWN_SECONDS = 3;

/** How many rival cars race beside the player. */
export const RIVAL_COUNT = 7;

/** Damage points where the car starts smoking and losing top speed. */
export const DAMAGE_SMOKE_AT = 40;
/** Damage points where the car barely crawls until a repair pad is crossed. */
export const DAMAGE_CRIPPLED_AT = 90;

export const CAR = {
  length: 46,
  width: 24,
  radius: 20,
  engine: 620,
  brake: 900,
  reverseTop: 140,
  steerRate: 2.6,
  /** Lateral velocity kept per second of grip: tarmac holds the line, gravel lets go. */
  gripLateral: 6.5,
  offRoadDrag: 2.4,
  hitDamageMin: 10,
  hitDamageMax: 26,
  hitSpeedKeep: 0.55,
};

export const REPAIR = {
  /** Damage healed per second while any wheel is on a repair pad. */
  healPerSecond: 30,
  /** Pad length along the track, in world units. */
  length: 130,
};

export const RIVAL_NAMES = ['Mira', 'Kip', 'Rook', 'Sable', 'Pip', 'Dax', 'Wren'];
export const RIVAL_COLORS = ['#e2583e', '#3e7fe2', '#7ac74f', '#e2a63e', '#9b59d0', '#e26a9b', '#3ec9c2'];
export const PLAYER_COLOR = '#ffd23e';
export const PLAYER_NAME = 'YOU';

/**
 * The five stages. Each lists its control points (a closed loop the spline
 * smooths), its grip mix as fractions of the lap, how many destructible
 * obstacles sit beside and on the road, and a short line for the menu.
 */
export const STAGES = [
  {
    name: 'Meadow Sprint',
    tag: 'Fast sweeping bends, mostly tarmac',
    points: [
      [620, 620], [1750, 430], [2950, 600], [3220, 1280],
      [2620, 1980], [1420, 2120], [520, 1620], [360, 1010],
    ],
    grip: [['tarmac', 0.55], ['gravel', 0.3], ['mud', 0.15]],
    obstacles: 24,
    seed: 101,
  },
  {
    name: 'Pine Hairpins',
    tag: 'Two hairpins, gravel everywhere',
    points: [
      [700, 500], [1900, 420], [3100, 560], [3050, 1250],
      [2150, 1180], [2250, 1950], [1200, 2050], [560, 1750],
      [420, 1080],
    ],
    grip: [['gravel', 0.5], ['tarmac', 0.3], ['mud', 0.2]],
    obstacles: 28,
    seed: 202,
  },
  {
    name: 'Quarry Switchbacks',
    tag: 'S-curves and a muddy bowl',
    points: [
      [900, 480], [2100, 380], [3150, 700], [2950, 1500],
      [2100, 1320], [1650, 2050], [800, 1950], [480, 1200],
    ],
    grip: [['mud', 0.4], ['gravel', 0.35], ['tarmac', 0.25]],
    obstacles: 30,
    seed: 303,
  },
  {
    name: 'Coast Cliffs',
    tag: 'Long fast sweepers by the sea',
    points: [
      [600, 900], [1500, 420], [2800, 500], [3250, 1100],
      [2900, 1900], [1700, 2150], [700, 1850], [380, 1300],
    ],
    grip: [['tarmac', 0.6], ['gravel', 0.25], ['mud', 0.15]],
    obstacles: 22,
    seed: 404,
  },
  {
    name: 'Mud Bowl',
    tag: 'Twisty, rutted, barely any tarmac',
    points: [
      [1000, 500], [2300, 420], [3150, 900], [2700, 1700],
      [2950, 2050], [1500, 2120], [650, 1900], [420, 1150],
      [700, 800],
    ],
    grip: [['mud', 0.45], ['gravel', 0.35], ['tarmac', 0.2]],
    obstacles: 32,
    seed: 505,
  },
];

export const PALETTE = {
  backdrop: '#10130d',
  grass: '#4d7a35',
  grassDark: '#43682e',
  dirt: '#7a5c38',
  tarmac: '#3b3f45',
  tarmacEdge: '#e8e4d8',
  gravel: '#b08d5e',
  mud: '#6b4a2c',
  mudDark: '#5a3d24',
  repair: '#2fae5f',
  repairMark: '#f2f2e8',
  startLine: '#f2f2e8',
  text: '#f4f1e6',
  muted: '#b9c0a8',
  panel: '#20261acc',
  panelSolid: '#20261a',
  accent: '#ffd23e',
  danger: '#e2583e',
  smoke: '#9aa0a3',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best lap per stage is kept between visits (this browser only). */
export const BEST_KEY = 'rally-chaos.best-lap';
