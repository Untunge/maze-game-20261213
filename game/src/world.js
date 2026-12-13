// The living run: keeper movement and hedge collision, beetle hunting, pickups,
// thorn patches, portals, the dusk clock, the inked map and the score. Pure
// simulation — rendering reads this state, input feeds it, shots.js drives it.

import { LEVELS, PLAYER, BEETLE, TOOLS, SCORE } from './config.js';
import { generateLevel } from './maze-generator.js';
import { findPath, pathWaypoints, cellKey } from './pathfinding.js';
import { makeRng } from './random.js';

export const EVENT = {
  key: 1, firefly: 2, hourglass: 4, flarePickup: 8, hurt: 16,
  gateOpen: 32, levelDone: 64, timeUp: 128, portal: 256, thorn: 512,
  flareUsed: 1024, chalk: 2048, heart: 4096,
};

export class World {
  constructor(seed = 1) {
    this.seed = seed;
    this.rng = makeRng(seed * 7919 + 13);
    this.levelIndex = 0;
    this.score = 0;
    this.hearts = 3;
    this.totalSteps = 0;
    this.totalTime = 0;
    this.state = 'title'; // title | playing | levelDone | gameOver | victory
    this.loadLevel(0, true);
  }

  loadLevel(index, freshRun = false) {
    this.levelIndex = index;
    this.def = LEVELS[index];
    this.maze = generateLevel(this.def, index, this.seed);
    const { start } = this.maze;
    this.player = {
      x: start.x + 0.5, y: start.y + 0.5, vx: 0, vy: 0,
      facing: 1, walkPhase: 0, moving: false,
      stamina: 1, invulnerable: 0, thornCooldown: 0, portalCooldown: 0,
    };
    this.beetles = this.maze.beetleDens.map((den, i) => ({
      id: i, x: den.x, y: den.y, vx: 0, vy: 0, path: [], repath: i * 0.13,
      stunned: 0, hunting: false, legPhase: i * 1.7, patrolTarget: null,
      speed: BEETLE.baseSpeed + index * BEETLE.speedPerLevel + (i % 3) * 0.09,
    }));
    this.keysHeld = 0;
    this.gateOpen = false;
    this.timeLeft = this.def.seconds;
    this.levelTime = 0;
    this.steps = 0;
    this.lastCell = { x: start.x, y: start.y };
    this.explored = new Set();
    this.chalkMarks = [];
    this.flares = TOOLS.startFlares;
    this.chalk = TOOLS.startChalk;
    this.clickPath = [];
    this.hoverCell = null;
    this.hoverPath = [];
    this.particles = [];
    this.banner = null; // { text, sub, until }
    this.flareRing = null; // { x, y, t }
    this.portalArmed = true;
    this.shake = 0;
    this.levelScore = 0;
    this.firefliesCaught = 0;
    this.heartPickup = null;
    if (index >= 2 && this.hearts < 5) {
      const cell = this.maze.fireflies[0];
      if (cell) this.heartPickup = { x: cell.x, y: cell.y, cellX: cell.cellX, cellY: cell.cellY, taken: false };
    }
    if (freshRun) { this.score = 0; this.hearts = 3; this.totalSteps = 0; this.totalTime = 0; }
    this.revealAround(this.player.x, this.player.y, PLAYER.revealRadius);
    this.say(`${this.def.name}`, `Find ${this.def.keys} Sun Keys, then reach the coral gate before dusk.`);
  }

  get mapPercent() {
    return Math.round((this.explored.size / (this.maze.cols * this.maze.rows)) * 100);
  }

  get objective() {
    if (this.gateOpen) return 'The gate is open — run for the coral arch!';
    const left = this.def.keys - this.keysHeld;
    return `Find ${left} more Sun Key${left === 1 ? '' : 's'} to unchain the gate`;
  }

  say(text, sub = '', seconds = 3.4) {
    this.banner = { text, sub, since: this.levelTime, until: this.levelTime + seconds };
  }

  revealAround(x, y, radius) {
    const { cols, rows } = this.maze;
    const x0 = Math.max(0, Math.floor(x - radius)), x1 = Math.min(cols - 1, Math.ceil(x + radius));
    const y0 = Math.max(0, Math.floor(y - radius)), y1 = Math.min(rows - 1, Math.ceil(y + radius));
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
      const dx = cx + 0.5 - x, dy = cy + 0.5 - y;
      if (dx * dx + dy * dy <= radius * radius) this.explored.add(cellKey(cx, cy, cols));
    }
  }

  isExplored(x, y) { return this.explored.has(cellKey(x, y, this.maze.cols)); }

  cellOf(x, y) {
    return {
      x: Math.min(this.maze.cols - 1, Math.max(0, Math.floor(x))),
      y: Math.min(this.maze.rows - 1, Math.max(0, Math.floor(y))),
    };
  }

  // Circle vs hedge rectangles, axis-separated so the keeper slides along walls.
  moveActor(actor, dx, dy, radius) {
    actor.x += dx;
    for (const rect of this.maze.walls) {
      if (Math.abs(rect.x + rect.w / 2 - actor.x) > 1.4 || Math.abs(rect.y + rect.h / 2 - actor.y) > 1.4) continue;
      const nearX = Math.max(rect.x, Math.min(actor.x, rect.x + rect.w));
      const nearY = Math.max(rect.y, Math.min(actor.y, rect.y + rect.h));
      const ddx = actor.x - nearX, ddy = actor.y - nearY;
      const dist2 = ddx * ddx + ddy * ddy;
      if (dist2 < radius * radius && dist2 > 0.000001) {
        const dist = Math.sqrt(dist2);
        actor.x += (ddx / dist) * (radius - dist);
      } else if (dist2 <= 0.000001) {
        actor.x += dx >= 0 ? -0.02 : 0.02;
      }
    }
    actor.y += dy;
    for (const rect of this.maze.walls) {
      if (Math.abs(rect.x + rect.w / 2 - actor.x) > 1.4 || Math.abs(rect.y + rect.h / 2 - actor.y) > 1.4) continue;
      const nearX = Math.max(rect.x, Math.min(actor.x, rect.x + rect.w));
      const nearY = Math.max(rect.y, Math.min(actor.y, rect.y + rect.h));
      const ddx = actor.x - nearX, ddy = actor.y - nearY;
      const dist2 = ddx * ddx + ddy * ddy;
      if (dist2 < radius * radius && dist2 > 0.000001) {
        const dist = Math.sqrt(dist2);
        actor.y += (ddy / dist) * (radius - dist);
      } else if (dist2 <= 0.000001) {
        actor.y += dy >= 0 ? -0.02 : 0.02;
      }
    }
    actor.x = Math.min(this.maze.cols - radius, Math.max(radius, actor.x));
    actor.y = Math.min(this.maze.rows - radius, Math.max(radius, actor.y));
  }

  setClickTarget(cell) {
    const from = this.cellOf(this.player.x, this.player.y);
    const path = findPath(this.maze.cells, this.maze.cols, this.maze.rows, from, cell, this.maze.portals);
    this.clickPath = path ? pathWaypoints(path) : [];
    return this.clickPath.length > 0;
  }

  setHover(cell) {
    this.hoverCell = cell;
    if (!cell) { this.hoverPath = []; return; }
    const from = this.cellOf(this.player.x, this.player.y);
    const path = findPath(this.maze.cells, this.maze.cols, this.maze.rows, from, cell, this.maze.portals);
    this.hoverPath = path ? pathWaypoints(path) : [];
  }

  useFlare() {
    if (this.state !== 'playing' || this.flares <= 0) return 0;
    this.flares--;
    this.flareRing = { x: this.player.x, y: this.player.y, t: 0 };
    this.revealAround(this.player.x, this.player.y, PLAYER.flareRevealRadius);
    let stunned = 0;
    for (const beetle of this.beetles) {
      const d = Math.hypot(beetle.x - this.player.x, beetle.y - this.player.y);
      if (d < PLAYER.flareRevealRadius) { beetle.stunned = BEETLE.stunSeconds; stunned++; }
    }
    this.burst(this.player.x, this.player.y, '#ffd34d', 42, 3.4);
    this.say('Lantern flare!', stunned ? `${stunned} beetle${stunned === 1 ? '' : 's'} dazzled — the map drinks the light.` : 'The map drinks the light.');
    return EVENT.flareUsed;
  }

  dropChalk() {
    if (this.state !== 'playing' || this.chalk <= 0) return 0;
    const cell = this.cellOf(this.player.x, this.player.y);
    if (this.chalkMarks.some((m) => m.x === cell.x && m.y === cell.y)) return 0;
    this.chalk--;
    this.chalkMarks.push({ x: cell.x, y: cell.y, dir: this.player.facing });
    if (this.chalkMarks.length > TOOLS.maxChalkMarks) this.chalkMarks.shift();
    this.addScore(SCORE.chalk);
    return EVENT.chalk;
  }

  addScore(points) { this.score += points; this.levelScore += points; }

  burst(x, y, colour, count, speed = 2) {
    for (let i = 0; i < count; i++) {
      const angle = this.rng() * Math.PI * 2;
      const v = (0.3 + this.rng() * 0.7) * speed;
      this.particles.push({
        x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 0.6,
        life: 0.5 + this.rng() * 0.7, age: 0, colour, size: 0.05 + this.rng() * 0.09,
      });
    }
  }

  floatText(x, y, text, colour = '#7a4b00') {
    this.particles.push({ x, y, vx: 0, vy: -0.9, life: 1.25, age: 0, colour, size: 0, text });
  }

  startRun() {
    this.loadLevel(0, true);
    this.state = 'playing';
  }

  nextLevel() {
    if (this.levelIndex + 1 >= LEVELS.length) { this.state = 'victory'; return; }
    this.loadLevel(this.levelIndex + 1);
    this.state = 'playing';
  }

  retryLevel() {
    this.score -= this.levelScore;
    this.loadLevel(this.levelIndex);
    this.state = 'playing';
  }

  // input: { x, y } desired direction (any magnitude), dash boolean.
  step(dt, input) {
    let events = 0;
    if (this.state !== 'playing') { this.updateParticles(dt); return events; }
    this.levelTime += dt;
    this.totalTime += dt;
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.hearts--;
      events |= EVENT.timeUp;
      if (this.hearts <= 0) this.state = 'gameOver';
      else { this.say('Dusk fell!', 'A heart guttered out — the maze regrows, same seed.'); this.retryLevel(); }
      return events;
    }

    const p = this.player;
    p.invulnerable = Math.max(0, p.invulnerable - dt);
    p.thornCooldown = Math.max(0, p.thornCooldown - dt);
    p.portalCooldown = Math.max(0, p.portalCooldown - dt);
    this.shake = Math.max(0, this.shake - dt * 2.4);
    if (this.flareRing) { this.flareRing.t += dt; if (this.flareRing.t > 0.9) this.flareRing = null; }

    // --- keeper movement: keys beat the click route, click route otherwise ---
    let dirX = input.x, dirY = input.y;
    const keyMag = Math.hypot(dirX, dirY);
    if (keyMag > 0.01) {
      dirX /= keyMag; dirY /= keyMag;
      this.clickPath = [];
    } else if (this.clickPath.length) {
      const target = this.clickPath[0];
      const dx = target.x - p.x, dy = target.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.12) this.clickPath.shift();
      else { dirX = dx / dist; dirY = dy / dist; }
    } else { dirX = 0; dirY = 0; }

    const onThorns = this.maze.thorns.some((t) => Math.hypot(t.x - p.x, t.y - p.y) < 0.42);
    const wantDash = input.dash && p.stamina > 0.02 && (dirX || dirY);
    if (wantDash) p.stamina = Math.max(0, p.stamina - PLAYER.dashDrain * dt);
    else p.stamina = Math.min(1, p.stamina + PLAYER.dashRegen * dt);
    let speed = wantDash ? PLAYER.dashSpeed : PLAYER.walkSpeed;
    if (onThorns) speed *= TOOLS.thornSlowFactor;
    p.moving = Boolean(dirX || dirY);
    if (p.moving) {
      if (Math.abs(dirX) > 0.1) p.facing = dirX > 0 ? 1 : -1;
      p.walkPhase += dt * speed * 2.6;
      this.moveActor(p, dirX * speed * dt, dirY * speed * dt, PLAYER.radius);
      if (wantDash && this.rng() < 0.65) {
        this.particles.push({ x: p.x, y: p.y + 0.18, vx: -dirX * 0.7, vy: 0.25, life: 0.42, age: 0, colour: '#ffd34d', size: 0.07 });
      }
    }
    p.vx = dirX * speed; p.vy = dirY * speed;

    const cell = this.cellOf(p.x, p.y);
    if (cell.x !== this.lastCell.x || cell.y !== this.lastCell.y) {
      this.steps++; this.totalSteps++;
      this.lastCell = cell;
    }
    this.revealAround(p.x, p.y, PLAYER.revealRadius);

    if (onThorns && p.thornCooldown <= 0 && p.invulnerable <= 0) {
      p.thornCooldown = TOOLS.thornDamageCooldown;
      this.timeLeft = Math.max(1, this.timeLeft - 3);
      this.shake = Math.max(this.shake, 0.35);
      this.burst(p.x, p.y, '#c0392b', 10, 1.6);
      this.floatText(p.x, p.y - 0.5, '-3s thorns!', '#c0392b');
      events |= EVENT.thorn;
    }

    events |= this.collectPickups();
    events |= this.updatePortals();
    events |= this.updateBeetles(dt);
    this.updateParticles(dt);

    // --- the gate ---
    const gate = this.maze.gate;
    if (cell.x === gate.x && cell.y === gate.y) {
      if (this.gateOpen) {
        const timeBonus = Math.round(this.timeLeft) * SCORE.gateBonusPerSecond;
        const mapBonus = this.mapPercent * SCORE.mapPercentBonus;
        this.addScore(timeBonus + mapBonus);
        this.lastBonus = { timeBonus, mapBonus };
        this.burst(gate.x + 0.5, gate.y + 0.5, '#ff7a59', 70, 3.6);
        this.burst(gate.x + 0.5, gate.y + 0.5, '#ffd34d', 50, 2.6);
        this.state = this.levelIndex + 1 >= LEVELS.length ? 'victory' : 'levelDone';
        events |= EVENT.levelDone;
      } else if (!this.gateWarnedAt || this.levelTime - this.gateWarnedAt > 4) {
        this.gateWarnedAt = this.levelTime;
        this.say('Chained shut', this.objective);
      }
    }
    return events;
  }

  collectPickups() {
    let events = 0;
    const p = this.player;
    const near = (item, r = 0.52) => !item.taken && Math.hypot(item.x - p.x, item.y - p.y) < r;

    for (const key of this.maze.keys) {
      if (!near(key, 0.58)) continue;
      key.taken = true;
      this.keysHeld++;
      this.addScore(SCORE.sunKey);
      this.burst(key.x, key.y, '#ffb02e', 34, 2.8);
      this.floatText(key.x, key.y - 0.55, `Sun Key ${this.keysHeld}/${this.def.keys}`, '#9a6200');
      events |= EVENT.key;
      if (this.keysHeld >= this.def.keys && !this.gateOpen) {
        this.gateOpen = true;
        this.say('The gate is open!', 'Follow the coral glow on your map — before dusk.');
        this.revealAround(this.maze.gate.x + 0.5, this.maze.gate.y + 0.5, 1.6);
        events |= EVENT.gateOpen;
      } else {
        this.say(`Sun Key ${this.keysHeld} of ${this.def.keys}`, this.objective);
      }
    }
    for (const fly of this.maze.fireflies) {
      if (!near(fly, 0.5)) continue;
      fly.taken = true;
      this.firefliesCaught++;
      this.addScore(SCORE.firefly);
      this.burst(fly.x, fly.y, '#ffe066', 12, 1.7);
      this.floatText(fly.x, fly.y - 0.45, `+${SCORE.firefly}`, '#8a6d00');
      events |= EVENT.firefly;
    }
    for (const glass of this.maze.hourglasses) {
      if (!near(glass)) continue;
      glass.taken = true;
      this.timeLeft += TOOLS.hourglassSeconds;
      this.addScore(SCORE.hourglass);
      this.burst(glass.x, glass.y, '#4dabf7', 22, 2.2);
      this.floatText(glass.x, glass.y - 0.55, `+${TOOLS.hourglassSeconds}s`, '#1864ab');
      events |= EVENT.hourglass;
    }
    for (const pickup of this.maze.flarePickups) {
      if (!near(pickup)) continue;
      pickup.taken = true;
      this.flares++;
      this.addScore(SCORE.flare);
      this.floatText(pickup.x, pickup.y - 0.55, '+1 flare [F]', '#9a6200');
      events |= EVENT.flarePickup;
    }
    if (this.heartPickup && near(this.heartPickup)) {
      this.heartPickup.taken = true;
      this.hearts = Math.min(5, this.hearts + 1);
      this.addScore(SCORE.heart);
      this.floatText(this.heartPickup.x, this.heartPickup.y - 0.55, '+1 heart', '#c2255c');
      events |= EVENT.heart;
    }
    return events;
  }

  updatePortals() {
    const p = this.player;
    if (!this.maze.portals.length) return 0;
    if (!this.portalArmed) {
      const clear = this.maze.portals.every((portal) =>
        Math.hypot(portal.x - p.x, portal.y - p.y) > 1.15);
      if (clear) this.portalArmed = true;
      return 0;
    }
    if (p.portalCooldown > 0) return 0;
    for (const portal of this.maze.portals) {
      if (Math.hypot(portal.x - p.x, portal.y - p.y) < 0.4) {
        const other = this.maze.portals[portal.pair];
        this.burst(p.x, p.y, '#9775fa', 26, 2.4);
        p.x = other.x; p.y = other.y;
        p.portalCooldown = 1.4;
        this.portalArmed = false;
        this.clickPath = [];
        this.revealAround(p.x, p.y, PLAYER.revealRadius + 0.6);
        this.burst(p.x, p.y, '#9775fa', 26, 2.4);
        this.say('Moon gate!', 'The maze folds — check your map.');
        return EVENT.portal;
      }
    }
    return 0;
  }

  updateBeetles(dt) {
    let events = 0;
    const p = this.player;
    for (const beetle of this.beetles) {
      if (beetle.stunned > 0) { beetle.stunned -= dt; beetle.vx = 0; beetle.vy = 0; continue; }
      beetle.repath -= dt;
      const distToPlayer = Math.hypot(p.x - beetle.x, p.y - beetle.y);
      beetle.hunting = distToPlayer < BEETLE.senseRadius;
      if (beetle.repath <= 0) {
        beetle.repath = BEETLE.repathSeconds;
        let target;
        if (beetle.hunting) target = this.cellOf(p.x, p.y);
        else {
          if (!beetle.patrolTarget || (Math.floor(beetle.x) === beetle.patrolTarget.x && Math.floor(beetle.y) === beetle.patrolTarget.y)) {
            beetle.patrolTarget = {
              x: Math.floor(this.rng() * this.maze.cols),
              y: Math.floor(this.rng() * this.maze.rows),
            };
          }
          target = beetle.patrolTarget;
        }
        const path = findPath(this.maze.cells, this.maze.cols, this.maze.rows,
          this.cellOf(beetle.x, beetle.y), target);
        beetle.path = path ? pathWaypoints(path) : [];
      }
      // A hunting beetle in the same corridor lunges straight at the keeper.
      let tx = null, ty = null;
      if (beetle.hunting && distToPlayer < 1.6) { tx = p.x; ty = p.y; }
      else if (beetle.path.length) {
        const wp = beetle.path[0];
        if (Math.hypot(wp.x - beetle.x, wp.y - beetle.y) < 0.14) beetle.path.shift();
        else { tx = wp.x; ty = wp.y; }
      }
      if (tx !== null) {
        const dx = tx - beetle.x, dy = ty - beetle.y;
        const dist = Math.hypot(dx, dy) || 1;
        const speed = beetle.speed * (beetle.hunting ? 1.06 : 0.68);
        beetle.vx = (dx / dist) * speed;
        beetle.vy = (dy / dist) * speed;
        beetle.legPhase += dt * speed * 7;
        this.moveActor(beetle, beetle.vx * dt, beetle.vy * dt, BEETLE.radius);
      } else { beetle.vx = 0; beetle.vy = 0; }

      if (distToPlayer < 0.58 && p.invulnerable <= 0) {
        this.hearts--;
        p.invulnerable = PLAYER.invulnerableSeconds;
        this.timeLeft = Math.max(1, this.timeLeft - BEETLE.hitTimePenalty);
        this.shake = 0.8;
        const dx = p.x - beetle.x, dy = p.y - beetle.y;
        const dist = Math.hypot(dx, dy) || 1;
        this.moveActor(p, (dx / dist) * 1.1, (dy / dist) * 1.1, PLAYER.radius);
        this.burst(p.x, p.y, '#e64980', 26, 2.6);
        this.floatText(p.x, p.y - 0.6, `-${BEETLE.hitTimePenalty}s  ouch!`, '#c2255c');
        beetle.stunned = Math.max(beetle.stunned, 1.8);
        events |= EVENT.hurt;
        if (this.hearts <= 0) this.state = 'gameOver';
        else this.say('Thorn beetle bite!', `${this.hearts} heart${this.hearts === 1 ? '' : 's'} left — dash [Shift] or flare [F] to shake them.`);
      }
    }
    return events;
  }

  updateParticles(dt) {
    for (const particle of this.particles) {
      particle.age += dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += (particle.text ? 0 : 1.6) * dt;
      particle.vx *= 0.96;
    }
    this.particles = this.particles.filter((particle) => particle.age < particle.life);
  }

  starsForLevel() {
    const timeShare = this.timeLeft / this.def.seconds;
    const flyShare = this.def.fireflies ? this.firefliesCaught / this.def.fireflies : 0;
    return 1 + (timeShare > 0.22 ? 1 : 0) + (flyShare > 0.45 || this.mapPercent > 72 ? 1 : 0);
  }
}
