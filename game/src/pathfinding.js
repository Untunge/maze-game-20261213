// Grid pathfinding over the hedge cells: BFS distances for placing the gate and
// keys, and A* routes for click-to-move, the hover route preview and beetles.

export function cellKey(x, y, cols) { return y * cols + x; }

export function openNeighbours(cells, cols, rows, x, y) {
  const cell = cells[y * cols + x];
  const out = [];
  if (!cell.walls.n && y > 0) out.push({ x, y: y - 1 });
  if (!cell.walls.e && x < cols - 1) out.push({ x: x + 1, y });
  if (!cell.walls.s && y < rows - 1) out.push({ x, y: y + 1 });
  if (!cell.walls.w && x > 0) out.push({ x: x - 1, y });
  return out;
}

export function bfsDistances(cells, cols, rows, from) {
  const dist = new Map([[cellKey(from.x, from.y, cols), 0]]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const d = dist.get(cellKey(cur.x, cur.y, cols));
    for (const next of openNeighbours(cells, cols, rows, cur.x, cur.y)) {
      const key = cellKey(next.x, next.y, cols);
      if (!dist.has(key)) { dist.set(key, d + 1); queue.push(next); }
    }
  }
  return dist;
}

// A* from cell to cell. Returns the cell list (start excluded, goal included)
// or null when the goal is walled off (it never is in a carved maze). When
// portals are passed, stepping on a moon gate folds the route to its pair —
// click-to-move and the autopilot use them, beetles never do.
export function findPath(cells, cols, rows, from, to, portals = []) {
  if (from.x === to.x && from.y === to.y) return [];
  const open = [{ x: from.x, y: from.y, g: 0, f: 0 }];
  const cameFrom = new Map();
  const gScore = new Map([[cellKey(from.x, from.y, cols), 0]]);
  const heuristic = (x, y) => Math.abs(x - to.x) + Math.abs(y - to.y);
  open[0].f = heuristic(from.x, from.y);
  const closed = new Set();

  while (open.length) {
    let best = 0;
    for (let i = 1; i < open.length; i++) if (open[i].f < open[best].f) best = i;
    const cur = open.splice(best, 1)[0];
    const curKey = cellKey(cur.x, cur.y, cols);
    if (closed.has(curKey)) continue;
    closed.add(curKey);
    if (cur.x === to.x && cur.y === to.y) {
      const path = [];
      let key = curKey;
      while (key !== cellKey(from.x, from.y, cols)) {
        path.push({ x: key % cols, y: Math.floor(key / cols) });
        key = cameFrom.get(key);
      }
      return path.reverse();
    }
    const neighbours = openNeighbours(cells, cols, rows, cur.x, cur.y);
    for (const portal of portals) {
      if (portal.cellX === cur.x && portal.cellY === cur.y) {
        const pair = portals[portal.pair];
        neighbours.push({ x: pair.cellX, y: pair.cellY });
      }
    }
    for (const next of neighbours) {
      const key = cellKey(next.x, next.y, cols);
      const g = cur.g + 1;
      if (g < (gScore.get(key) ?? Infinity)) {
        gScore.set(key, g);
        cameFrom.set(key, curKey);
        open.push({ x: next.x, y: next.y, g, f: g + heuristic(next.x, next.y) });
      }
    }
  }
  return null;
}

// Smooth a cell path into waypoints, dropping points the keeper can cut across
// in a straight line without clipping a hedge corner.
export function pathWaypoints(path) {
  return path.map((c) => ({ x: c.x + 0.5, y: c.y + 0.5 }));
}
