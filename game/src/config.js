// The Cartographer's Vault — shared constants and level definitions.
// Every number the game balances on lives here so the other modules stay
// free of magic values.

export const VIEW_W = 1280;
export const VIEW_H = 720;

// The maze board occupies the left of the screen; the right rail is the
// cartographer's desk: minimap, compass, inventory and run counters.
export const BOARD = { x: 36, y: 96, w: 876, h: 588 };
export const RAIL = { x: 936, y: 96, w: 308, h: 588 };

export const LEVELS = [
  {
    name: 'I · The Ink Cellars',
    cols: 17, rows: 13, seed: 20261212,
    sentries: 1, gems: 6, torches: 3, timeLimit: 240,
    fog: 4.6, sentrySpeed: 1.55, loops: 7,
    blurb: 'Find the brass key. The vault door is sealed until you hold it.',
  },
  {
    name: 'II · The Brass Galleries',
    cols: 21, rows: 15, seed: 771203,
    sentries: 2, gems: 9, torches: 4, timeLimit: 300,
    fog: 4.1, sentrySpeed: 1.85, loops: 11,
    blurb: 'Two wardens patrol the galleries. Torches widen your lamplight.',
  },
  {
    name: 'III · The Vault of Charts',
    cols: 25, rows: 17, seed: 424242,
    sentries: 3, gems: 12, torches: 5, timeLimit: 360,
    fog: 3.7, sentrySpeed: 2.1, loops: 16,
    blurb: 'The master chart waits behind the last door. Mind the wardens.',
  },
];

export const PALETTE = {
  ink: '#0b0e1a',
  parchment: '#e8d9b0',
  parchmentDim: '#b8a678',
  brass: '#d9a441',
  brassBright: '#ffd97a',
  teal: '#2e8f86',
  tealDark: '#17504c',
  rust: '#c4532e',
  wallTop: '#3d4a7a',
  wallFace: '#27335c',
  wallEdge: '#141c38',
  floorA: '#1b2342',
  floorB: '#171e38',
  gem: '#57e6c9',
  danger: '#ff6b57',
  cream: '#f6ecd2',
};

export const SCORE = {
  gem: 150,
  torch: 40,
  key: 300,
  levelClear: 1000,
  heartBonus: 250,
  secondBonus: 5,
};
