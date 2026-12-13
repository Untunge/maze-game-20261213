// Maze growing: a recursive-backtracker hedge maze, braided with extra loops so
// a wrong turn is a detour rather than a dead stop, then dressed with the gate,
// Sun Keys in far dead ends, fireflies, thorn patches, portals and beetle dens.

import { makeRng, shuffle } from './random.js';
import { bfsDistances, cellKey } from './pathfinding.js';

export const DIRS = [
  { dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { dx: 1, dy: 0, wall: 'e', opposite: 'w' },
  { dx: 0, dy: 1, wall: 's', opposite: 'n' },
  { dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];

export function makeCell(x, y) {
  return { x, y, walls: { n: true, e: true, s: true, w: true }, visited: false };
}

export function carveMaze(cols, rows, rng) {
  const cells = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) cells.push(makeCell(x, y));
  const at = (x, y) => cells[y * cols + x];
  const stack = [at(0, rows - 1)];
  stack[0].visited = true;
  while (stack.length) {
    const cell = stack[stack.length - 1];
    const options = DIRS.filter((d) => {
      const nx = cell.x + d.dx, ny = cell.y + d.dy;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !at(nx, ny).visited;
    });
    if (!options.length) { stack.pop(); continue; }
    const dir = options[Math.floor(rng() * options.length)];
    const next = at(cell.x + dir.dx, cell.y + dir.dy);
    cell.walls[dir.wall] = false;
    next.walls[dir.opposite] = false;
    next.visited = true;
    stack.push(next);
  }
  return cells;
}

// Knock through a share of the remaining internal hedges: loops give
// beetle-dodging routes, shorten the winding perfect-maze paths to a race
// rather than a slog, and make flare/chalk about choosing a route.
export function braidMaze(cells, cols, rows, fraction, rng) {
  const at = (x, y) => cells[y * cols + x];
  const closedEdges = [];
  for (const cell of cells) {
    if (cell.walls.e && cell.x < cols - 1) closedEdges.push({ cell, dir: DIRS[1] });
    if (cell.walls.s && cell.y < rows - 1) closedEdges.push({ cell, dir: DIRS[2] });
  }
  const target = Math.floor(closedEdges.length * fraction);
  let opened = 0;
  for (const { cell, dir } of shuffle(rng, closedEdges)) {
    if (opened >= target) break;
    const next = at(cell.x + dir.dx, cell.y + dir.dy);
    cell.walls[dir.wall] = false;
    next.walls[dir.opposite] = false;
    opened++;
  }
  return opened;
}

// Unique wall segments as thin rectangles (in cell units) for collision + drawing.
export function wallRectangles(cells, cols, rows) {
  const t = 0.16; // hedge thickness
  const rects = [];
  for (const cell of cells) {
    if (cell.walls.n) rects.push({ x: cell.x - t / 2, y: cell.y - t / 2, w: 1 + t, h: t, horizontal: true, cx: cell.x, cy: cell.y });
    if (cell.walls.w) rects.push({ x: cell.x - t / 2, y: cell.y - t / 2, w: t, h: 1 + t, horizontal: false, cx: cell.x, cy: cell.y });
    if (cell.y === rows - 1 && cell.walls.s) rects.push({ x: cell.x - t / 2, y: cell.y + 1 - t / 2, w: 1 + t, h: t, horizontal: true, cx: cell.x, cy: cell.y });
    if (cell.x === cols - 1 && cell.walls.e) rects.push({ x: cell.x + 1 - t / 2, y: cell.y - t / 2, w: t, h: 1 + t, horizontal: false, cx: cell.x, cy: cell.y });
  }
  return rects;
}

function farthestCells(distances, cols, count, minGap, taken, avoid = [], avoidDist = 0) {
  const ranked = [...distances.entries()]
    .map(([key, dist]) => ({ x: key % cols, y: Math.floor(key / cols), dist }))
    .sort((a, b) => b.dist - a.dist);
  const chosen = [];
  for (const cand of ranked) {
    if (chosen.length >= count) break;
    if (taken.has(cellKey(cand.x, cand.y, cols))) continue;
    if (chosen.some((c) => Math.abs(c.x - cand.x) + Math.abs(c.y - cand.y) < minGap)) continue;
    if (avoid.some((a) => Math.abs(a.x - cand.x) + Math.abs(a.y - cand.y) < avoidDist)) continue;
    chosen.push(cand);
    taken.add(cellKey(cand.x, cand.y, cols));
  }
  // If the avoid rule starved the list, top up without it rather than ship short.
  if (chosen.length < count && avoidDist > 0) {
    return chosen.concat(farthestCells(distances, cols, count - chosen.length, minGap, taken));
  }
  return chosen;
}

export function generateLevel(levelDef, levelIndex, seed) {
  const rng = makeRng(seed * 2654435761 + levelIndex * 40503 + 17);
  const { cols, rows } = levelDef;
  const cells = carveMaze(cols, rows, rng);
  braidMaze(cells, cols, rows, levelDef.braid, rng);

  const start = { x: 0, y: rows - 1 };
  const fromStart = bfsDistances(cells, cols, rows, start);
  const taken = new Set([cellKey(start.x, start.y, cols)]);

  // The gate stands in the cell the maze makes hardest to reach.
  const [gateCell] = farthestCells(fromStart, cols, 1, 0, taken);
  const gate = { x: gateCell.x, y: gateCell.y };

  // Sun Keys hide in far cells, spread apart and away from the gate, so each
  // is its own expedition and none is a freebie on the doorstep.
  const keys = farthestCells(fromStart, cols, levelDef.keys, Math.floor(cols / 3), taken, [gate], 5)
    .map((c, i) => ({ id: i, x: c.x + 0.5, y: c.y + 0.5, cellX: c.x, cellY: c.y, taken: false }));

  const freeCell = (minDist) => {
    for (let tries = 0; tries < 300; tries++) {
      const x = Math.floor(rng() * cols), y = Math.floor(rng() * rows);
      const key = cellKey(x, y, cols);
      if (taken.has(key)) continue;
      if ((fromStart.get(key) ?? 0) < minDist) continue;
      taken.add(key);
      return { x, y };
    }
    return null;
  };

  const scatter = (count, minDist, make) => {
    const out = [];
    for (let i = 0; i < count; i++) {
      const cell = freeCell(minDist);
      if (cell) out.push(make(cell, i));
    }
    return out;
  };

  const fireflies = scatter(levelDef.fireflies, 3, (c, i) => ({
    id: i, x: c.x + 0.5, y: c.y + 0.5, cellX: c.x, cellY: c.y, taken: false, phase: rng() * 6.28,
  }));
  const thorns = scatter(levelDef.thorns, 6, (c, i) => ({
    id: i, x: c.x + 0.5, y: c.y + 0.5, cellX: c.x, cellY: c.y,
  }));
  const hourglasses = scatter(2, 8, (c, i) => ({
    id: i, x: c.x + 0.5, y: c.y + 0.5, cellX: c.x, cellY: c.y, taken: false,
  }));
  const flarePickups = scatter(2, 6, (c, i) => ({
    id: i, x: c.x + 0.5, y: c.y + 0.5, cellX: c.x, cellY: c.y, taken: false,
  }));

  let portals = [];
  if (levelDef.portals) {
    const a = freeCell(Math.floor(cols * 0.7));
    const b = freeCell(4);
    if (a && b) portals = [
      { x: a.x + 0.5, y: a.y + 0.5, cellX: a.x, cellY: a.y, pair: 1 },
      { x: b.x + 0.5, y: b.y + 0.5, cellX: b.x, cellY: b.y, pair: 0 },
    ];
  }

  const beetleDens = farthestCells(fromStart, cols, levelDef.beetles, 5, taken,
    [gate, ...keys.map((k) => ({ x: k.cellX, y: k.cellY }))], 4)
    .map((c) => ({ x: c.x + 0.5, y: c.y + 0.5, cellX: c.x, cellY: c.y }));

  return {
    cols, rows, cells, start, gate, keys, fireflies, thorns,
    hourglasses, flarePickups, portals, beetleDens,
    walls: wallRectangles(cells, cols, rows),
    solutionLength: fromStart.get(cellKey(gate.x, gate.y, cols)) ?? 0,
  };
}
