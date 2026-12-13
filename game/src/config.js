// Lanterndeep — level table, palettes and tuning constants.
// Every level is a fresh hedge maze: bigger, darker and more patrolled than the last,
// with more Sun Keys between the keeper and the coral gate.

export const VIEW = { width: 1280, height: 720, mazeWidth: 896, panelX: 896 };
export const CELL_PX = 56; // world pixels per maze cell at zoom 1

export const PLAYER = {
  radius: 0.3,
  walkSpeed: 4.35, // cells per second
  dashSpeed: 7.4,
  dashDrain: 0.55, // stamina per second while dashing
  dashRegen: 0.34,
  invulnerableSeconds: 2.2,
  revealRadius: 1.7, // cells of map inked around the lantern
  flareRevealRadius: 4.4,
};

export const SCORE = {
  firefly: 50,
  sunKey: 300,
  hourglass: 25,
  chalk: 10,
  flare: 10,
  heart: 100,
  gateBonusPerSecond: 12,
  mapPercentBonus: 4,
  stepPenalty: 0,
};

// name, grid size, keys, beetles, seconds, braid (extra loops), theme
export const LEVELS = [
  { name: 'Dawn Hedge',      cols: 15, rows: 11, keys: 2, beetles: 1, seconds: 85, braid: 0.18, fireflies: 10, thorns: 3, portals: false,
    theme: { floorA: '#fdf3d8', floorB: '#f7e7bd', hedge: '#2e8b74', hedgeDark: '#1f6a57', hedgeLight: '#57b894', accent: '#ff7a59', sky: '#fff7e0' } },
  { name: 'Mint Rows',       cols: 17, rows: 12, keys: 2, beetles: 2, seconds: 95, braid: 0.16, fireflies: 12, thorns: 5, portals: false,
    theme: { floorA: '#eefbe8', floorB: '#d9f2cf', hedge: '#2f9e63', hedgeDark: '#1e7a49', hedgeLight: '#63c98a', accent: '#ff8a3d', sky: '#f2ffe9' } },
  { name: 'Coral Court',     cols: 19, rows: 13, keys: 3, beetles: 2, seconds: 115, braid: 0.15, fireflies: 14, thorns: 7, portals: true,
    theme: { floorA: '#fff0e6', floorB: '#ffe0cc', hedge: '#c65b4e', hedgeDark: '#9c4238', hedgeLight: '#e58a76', accent: '#12808a', sky: '#fff4ec' } },
  { name: 'Violet Hollow',   cols: 21, rows: 14, keys: 3, beetles: 3, seconds: 125, braid: 0.14, fireflies: 16, thorns: 9, portals: true,
    theme: { floorA: '#f1eaff', floorB: '#e0d2fb', hedge: '#6c4ab0', hedgeDark: '#4f3386', hedgeLight: '#9678d6', accent: '#ffb02e', sky: '#f6f0ff' } },
  { name: 'Golden Thicket',  cols: 23, rows: 15, keys: 3, beetles: 3, seconds: 140, braid: 0.13, fireflies: 18, thorns: 11, portals: true,
    theme: { floorA: '#fff8d6', floorB: '#ffedb0', hedge: '#b8860b', hedgeDark: '#8a6508', hedgeLight: '#e3b83e', accent: '#d64570', sky: '#fffbe8' } },
  { name: 'Teal Deepwood',   cols: 25, rows: 16, keys: 3, beetles: 4, seconds: 150, braid: 0.12, fireflies: 20, thorns: 13, portals: true,
    theme: { floorA: '#e2f7f4', floorB: '#c4ece6', hedge: '#14707c', hedgeDark: '#0d525c', hedgeLight: '#3ea3ae', accent: '#ff6b4a', sky: '#eafffb' } },
  { name: 'Ember Maze',      cols: 27, rows: 17, keys: 4, beetles: 5, seconds: 170, braid: 0.11, fireflies: 22, thorns: 16, portals: true,
    theme: { floorA: '#ffeee2', floorB: '#ffdcc4', hedge: '#a63d2a', hedgeDark: '#7d2b1d', hedgeLight: '#cf6a4a', accent: '#1b8a8f', sky: '#fff5ee' } },
  { name: 'The Last Lantern', cols: 29, rows: 18, keys: 4, beetles: 6, seconds: 195, braid: 0.10, fireflies: 26, thorns: 19, portals: true,
    theme: { floorA: '#e8ecff', floorB: '#cfd8fb', hedge: '#35479e', hedgeDark: '#26336f', hedgeLight: '#5d74cc', accent: '#ffb02e', sky: '#eef1ff' } },
];

export const BEETLE = {
  radius: 0.34,
  baseSpeed: 1.72, // + per level, always slower than a walking keeper
  speedPerLevel: 0.11,
  senseRadius: 5.6, // cells: inside this, a beetle hunts instead of patrolling
  repathSeconds: 0.45,
  stunSeconds: 3.2,
  hitTimePenalty: 6, // seconds knocked off the dusk clock
};

export const TOOLS = {
  startFlares: 2,
  startChalk: 5,
  maxChalkMarks: 8,
  hourglassSeconds: 18,
  thornSlowFactor: 0.45,
  thornDamageCooldown: 1.6,
};

export function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
