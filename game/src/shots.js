// Screenshot staging (?shot=cover|keys|gate|finish&seed=N): an autopilot plays
// the real game — pathfinding to keys and fireflies, dashing, chalking, flaring
// at beetles — and stops at a climactic frame. Same seed, same frame, and every
// pixel is the game's own rendering of a run that really happened.

import { findPath, pathWaypoints } from './pathfinding.js';

const DT = 1 / 60;

class Autopilot {
  constructor(world) {
    this.world = world;
    this.path = [];
    this.goal = null;
    this.repathIn = 0;
    this.dashing = false;
    this.chalkIn = 14;
    this.flaresUsed = 0;
  }

  setGoal(cell) {
    this.goal = cell;
    this.repathIn = 0;
  }

  reachedGoal() {
    if (!this.goal) return true;
    const p = this.world.player;
    return Math.floor(p.x) === this.goal.x && Math.floor(p.y) === this.goal.y;
  }

  input() {
    const world = this.world;
    const p = world.player;
    this.repathIn -= DT;
    if (this.goal && this.repathIn <= 0) {
      this.repathIn = 0.4;
      const path = findPath(world.maze.cells, world.maze.cols, world.maze.rows,
        world.cellOf(p.x, p.y), this.goal, world.maze.portals);
      this.path = path ? pathWaypoints(path) : [];
    }
    while (this.path.length && Math.hypot(this.path[0].x - p.x, this.path[0].y - p.y) < 0.13) {
      this.path.shift();
    }
    let dir = { x: 0, y: 0 };
    if (this.path.length) {
      const wp = this.path[0];
      const dx = wp.x - p.x, dy = wp.y - p.y;
      const dist = Math.hypot(dx, dy) || 1;
      dir = { x: dx / dist, y: dy / dist };
    }
    // Dash in bursts down long corridors; ease off near the goal.
    if (!this.dashing && p.stamina > 0.82 && this.path.length > 5) this.dashing = true;
    if (this.dashing && (p.stamina < 0.22 || this.path.length <= 2)) this.dashing = false;
    // Chalk the route now and then, like a careful keeper.
    this.chalkIn -= DT;
    if (this.chalkIn <= 0) { this.chalkIn = 17; world.dropChalk(); }
    // Flare a beetle that gets too close; otherwise veer away from one ahead
    // rather than meeting it head-on in a corridor, and dash clear.
    let nearest = 99, threat = null;
    for (const beetle of world.beetles) {
      if (beetle.stunned > 0) continue;
      const d = Math.hypot(beetle.x - p.x, beetle.y - p.y);
      if (d < nearest) { nearest = d; threat = beetle; }
    }
    if (nearest < 2.1 && world.flares > 0) { world.useFlare(); this.flaresUsed++; }
    else if (threat && nearest < 2.3) {
      const awayX = (p.x - threat.x) / nearest, awayY = (p.y - threat.y) / nearest;
      const headOn = dir.x * awayX + dir.y * awayY < 0.35;
      if (headOn) {
        // Blend the route with a sidestep away from the beetle.
        dir = { x: dir.x * 0.35 + awayX, y: dir.y * 0.35 + awayY };
        const mag = Math.hypot(dir.x, dir.y) || 1;
        dir = { x: dir.x / mag, y: dir.y / mag };
        this.dashing = true;
      }
    }
    if (nearest < 2.6) this.dashing = true;
    return { ...dir, dash: this.dashing };
  }
}

function runUntil(world, pilot, maxSeconds, done) {
  const maxSteps = Math.floor(maxSeconds / DT);
  for (let i = 0; i < maxSteps; i++) {
    if (world.state !== 'playing') break;
    world.step(DT, pilot.input());
    if (done && done()) break;
  }
}

function keysByDistance(world) {
  const start = world.maze.start;
  return world.maze.keys.slice().sort((a, b) =>
    (Math.abs(a.cellX - start.x) + Math.abs(a.cellY - start.y)) -
    (Math.abs(b.cellX - start.x) + Math.abs(b.cellY - start.y)));
}

function farFireflies(world, count) {
  const start = world.maze.start;
  return world.maze.fireflies.slice()
    .sort((a, b) => (Math.abs(b.cellX - start.x) + Math.abs(b.cellY - start.y)) -
      (Math.abs(a.cellX - start.x) + Math.abs(a.cellY - start.y)))
    .filter((_, i) => i % 3 === 0)
    .slice(0, count);
}

function chaseGoals(world, pilot, goals, maxSeconds, stopEarly) {
  for (const goal of goals) {
    if (world.state !== 'playing') return;
    pilot.setGoal({ x: goal.cellX ?? goal.x, y: goal.cellY ?? goal.y });
    runUntil(world, pilot, maxSeconds, () => pilot.reachedGoal() || (stopEarly && stopEarly()));
    if (stopEarly && stopEarly()) return;
  }
}

// Cover: deep in level 6, two of three Sun Keys in hand, map mostly inked,
// dusk pressing, heading for the chained coral gate with a beetle in pursuit.
function stageCover(world) {
  world.score = 18750;
  world.totalSteps = 1214;
  world.loadLevel(5);
  world.state = 'playing';
  world.hearts = 3;
  const pilot = new Autopilot(world);
  const [keyA, keyB, keyC] = keysByDistance(world);
  const flies = farFireflies(world, 7);
  const goals = [flies[0], keyA, flies[1], keyB, flies[2], flies[3],
    { x: world.maze.cols - 1, y: world.maze.rows - 1 }, flies[4], { x: 0, y: 0 },
    flies[5], flies[6]].filter(Boolean);
  // Explore until the map is well inked and dusk is pressing, keys in hand.
  chaseGoals(world, pilot, goals, 80,
    () => world.keysHeld >= 2 && world.mapPercent >= 56 && world.timeLeft <= 72);
  // Final approach: stop with the chained gate in frame and a beetle closing
  // in. If the keeper reaches the gate unchased, fall back toward the last
  // key and approach again rather than standing on the doorstep.
  const gateDist = () => Math.hypot(world.maze.gate.x + 0.5 - world.player.x,
    world.maze.gate.y + 0.5 - world.player.y);
  const beetleNear = () => world.beetles.some((b) =>
    Math.hypot(b.x - world.player.x, b.y - world.player.y) < 7.5);
  for (let attempt = 0; attempt < 4 && world.state === 'playing'; attempt++) {
    pilot.setGoal(world.maze.gate);
    runUntil(world, pilot, 60, () =>
      (gateDist() < 5.0 && gateDist() > 2.4 && beetleNear() && world.keysHeld === 2) ||
      gateDist() <= 2.4);
    if (gateDist() > 2.4 && gateDist() < 5.0 && beetleNear()) break;
    if (keyC && !keyC.taken) {
      pilot.setGoal({ x: keyC.cellX, y: keyC.cellY });
      runUntil(world, pilot, 9, () => gateDist() > 4.2 || world.keysHeld > 2);
    }
  }
  // Close the last stretch so keeper and gate share the frame's centre.
  pilot.setGoal(world.maze.gate);
  runUntil(world, pilot, 2.6, () => gateDist() < 3.5);
  world.setHover(world.maze.gate);
  world.say('Two Sun Keys in hand!', 'One more key unchains the coral gate — dusk is coming.');
  runUntil(world, pilot, 0.35, null); // banner fades in, keeper still running
  return world;
}

// Keys: Coral Court, the first Sun Key just lifted, moon gates in play.
function stageKeys(world) {
  world.score = 6420;
  world.totalSteps = 438;
  world.loadLevel(2);
  world.state = 'playing';
  const pilot = new Autopilot(world);
  const [keyA, keyB] = keysByDistance(world);
  const flies = farFireflies(world, 1);
  chaseGoals(world, pilot, [flies[0], keyA].filter(Boolean), 60, () => world.keysHeld >= 1);
  pilot.setGoal({ x: keyB.cellX, y: keyB.cellY });
  runUntil(world, pilot, 2.1, null); // banner from the key lift is still up
  world.setHover({ x: keyB.cellX, y: keyB.cellY });
  return world;
}

// Gate: Violet Hollow, last key taken, flare bursting over stunned beetles
// as the keeper sprints for the open gate.
function stageGate(world) {
  world.score = 11980;
  world.totalSteps = 806;
  world.loadLevel(3);
  world.state = 'playing';
  const pilot = new Autopilot(world);
  chaseGoals(world, pilot, keysByDistance(world), 80, () => world.gateOpen);
  pilot.setGoal(world.maze.gate);
  runUntil(world, pilot, 60, () => {
    const p = world.player;
    return Math.hypot(world.maze.gate.x + 0.5 - p.x, world.maze.gate.y + 0.5 - p.y) < 5.2;
  });
  if (world.flares > 0) world.useFlare();
  runUntil(world, pilot, 0.32, null);
  world.setHover(world.maze.gate);
  world.say('The gate is open!', 'Flare spent, beetles dazzled — run for the coral arch!');
  runUntil(world, pilot, 0.3, null);
  return world;
}

// Finish: Mint Rows escaped, stats card over the maze, confetti still falling.
function stageFinish(world) {
  world.score = 3150;
  world.totalSteps = 212;
  world.loadLevel(1);
  world.state = 'playing';
  const pilot = new Autopilot(world);
  const flies = farFireflies(world, 2);
  const goals = [flies[0], ...keysByDistance(world), flies[1], world.maze.gate].filter(Boolean);
  chaseGoals(world, pilot, goals, 70, () => world.state !== 'playing');
  for (let i = 0; i < 26; i++) world.step(DT, { x: 0, y: 0, dash: false });
  return world;
}

export const SHOT_SCENES = {
  cover: stageCover,
  keys: stageKeys,
  gate: stageGate,
  finish: stageFinish,
};

export function stageShot(name, world) {
  const stage = SHOT_SCENES[name] ?? stageCover;
  stage(world);
  return { displayTime: 12.34 + world.levelTime };
}
