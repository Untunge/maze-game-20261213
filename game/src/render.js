// Drawing the maze itself: hedge walls with leaf speckle, checkerboard paths,
// the coral gate, Sun Keys, thorn beetles, the lantern keeper, particles and
// the lantern's glow. The camera follows the keeper, clamped to the maze.

import { VIEW, CELL_PX } from './config.js';
import { cellHash } from './random.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.camera = { x: 0, y: 0 }; // top-left of the view, in cells
  }

  updateCamera(world, dt) {
    const viewW = VIEW.mazeWidth / CELL_PX;
    const viewH = VIEW.height / CELL_PX;
    const targetX = clamp(world.player.x - viewW / 2, 0, Math.max(0, world.maze.cols - viewW));
    const targetY = clamp(world.player.y - viewH / 2, 0, Math.max(0, world.maze.rows - viewH));
    if (dt === 0) { this.camera.x = targetX; this.camera.y = targetY; return; }
    const ease = 1 - Math.exp(-dt * 7);
    this.camera.x += (targetX - this.camera.x) * ease;
    this.camera.y += (targetY - this.camera.y) * ease;
  }

  snapCamera(world) { this.updateCamera(world, 0); }

  toScreen(x, y) {
    return { x: (x - this.camera.x) * CELL_PX, y: (y - this.camera.y) * CELL_PX };
  }

  screenToCell(px, py, world) {
    if (px < 0 || px >= VIEW.mazeWidth || py < 0 || py >= VIEW.height) return null;
    const cx = Math.floor(px / CELL_PX + this.camera.x);
    const cy = Math.floor(py / CELL_PX + this.camera.y);
    if (cx < 0 || cy < 0 || cx >= world.maze.cols || cy >= world.maze.rows) return null;
    return { x: cx, y: cy };
  }

  draw(world, time) {
    const { ctx } = this;
    const theme = world.def.theme;
    const shakeX = world.shake > 0 ? (Math.random() - 0.5) * world.shake * 14 : 0;
    const shakeY = world.shake > 0 ? (Math.random() - 0.5) * world.shake * 14 : 0;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, VIEW.mazeWidth, VIEW.height);
    ctx.clip();
    ctx.translate(shakeX, shakeY);

    const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
    sky.addColorStop(0, theme.sky);
    sky.addColorStop(1, theme.floorB);
    ctx.fillStyle = sky;
    ctx.fillRect(-20, -20, VIEW.mazeWidth + 40, VIEW.height + 40);

    this.drawFloor(world, theme);
    this.drawHedges(world, theme);
    this.drawRoutePreview(world, time);
    this.drawChalkMarks(world);
    this.drawThorns(world, time);
    this.drawPortals(world, time);
    this.drawGate(world, time);
    this.drawPickups(world, time);
    for (const beetle of world.beetles) this.drawBeetle(world, beetle, time);
    this.drawKeeper(world, time);
    this.drawParticles(world);
    this.drawLanternGlow(world, time);
    ctx.restore();

    this.drawDuskVignette(world);
    this.drawBanner(world);
  }

  visibleRange(world) {
    return {
      x0: Math.max(0, Math.floor(this.camera.x) - 1),
      y0: Math.max(0, Math.floor(this.camera.y) - 1),
      x1: Math.min(world.maze.cols - 1, Math.ceil(this.camera.x + VIEW.mazeWidth / CELL_PX) + 1),
      y1: Math.min(world.maze.rows - 1, Math.ceil(this.camera.y + VIEW.height / CELL_PX) + 1),
    };
  }

  drawFloor(world, theme) {
    const { ctx } = this;
    const { x0, y0, x1, y1 } = this.visibleRange(world);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const pos = this.toScreen(x, y);
      ctx.fillStyle = (x + y) % 2 === 0 ? theme.floorA : theme.floorB;
      ctx.fillRect(pos.x, pos.y, CELL_PX + 1, CELL_PX + 1);
      // stepping stones and tiny flowers, stable per cell
      const h = cellHash(x, y, world.levelIndex + 3);
      if (h > 0.72) {
        ctx.fillStyle = 'rgba(120,100,70,0.16)';
        ctx.beginPath();
        ctx.ellipse(pos.x + CELL_PX * (0.3 + h * 0.4), pos.y + CELL_PX * 0.68, 9, 5, 0.4, 0, Math.PI * 2);
        ctx.fill();
      } else if (h < 0.12) {
        ctx.fillStyle = theme.accent;
        for (let petal = 0; petal < 5; petal++) {
          const a = (petal / 5) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(pos.x + 14 + Math.cos(a) * 4, pos.y + 14 + Math.sin(a) * 4, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#fff3b0';
        ctx.beginPath(); ctx.arc(pos.x + 14, pos.y + 14, 2.6, 0, Math.PI * 2); ctx.fill();
      }
      // un-inked cells sit under a soft dusk wash: the map fills as you walk
      if (!world.isExplored(x, y)) {
        ctx.fillStyle = 'rgba(38,44,84,0.20)';
        ctx.fillRect(pos.x, pos.y, CELL_PX + 1, CELL_PX + 1);
      }
    }
  }

  drawHedges(world, theme) {
    const { ctx } = this;
    const { x0, y0, x1, y1 } = this.visibleRange(world);
    for (const rect of world.maze.walls) {
      if (rect.cx < x0 - 1 || rect.cx > x1 + 1 || rect.cy < y0 - 1 || rect.cy > y1 + 1) continue;
      const raw = this.toScreen(rect.x, rect.y);
      const grow = 5.5; // hedges draw chunkier than their collision line
      const pos = { x: raw.x - grow, y: raw.y - grow };
      const w = rect.w * CELL_PX + grow * 2, h = rect.h * CELL_PX + grow * 2;
      // drop shadow, body, sunlit top edge
      ctx.fillStyle = 'rgba(30,40,30,0.22)';
      roundRect(ctx, pos.x + 2, pos.y + 6, w, h, 9); ctx.fill();
      ctx.fillStyle = theme.hedge;
      roundRect(ctx, pos.x, pos.y, w, h, 9); ctx.fill();
      ctx.fillStyle = theme.hedgeLight;
      if (rect.horizontal) roundRect(ctx, pos.x + 2, pos.y + 1.5, w - 4, Math.max(3, h * 0.38), 4);
      else roundRect(ctx, pos.x + 1.5, pos.y + 2, Math.max(3, w * 0.38), h - 4, 4);
      ctx.fill();
      // leaf speckle + the odd berry
      const speckles = rect.horizontal ? 5 : 5;
      for (let i = 0; i < speckles; i++) {
        const t = cellHash(rect.cx * 3 + i, rect.cy * 7 + (rect.horizontal ? 1 : 2), 9);
        const sx = rect.horizontal ? pos.x + 6 + t * (w - 12) : pos.x + w / 2 + (t - 0.5) * 5;
        const sy = rect.horizontal ? pos.y + h / 2 + (t - 0.5) * 5 : pos.y + 6 + t * (h - 12);
        ctx.fillStyle = i === 0 && t > 0.8 ? '#ff5d8f' : theme.hedgeDark;
        ctx.beginPath(); ctx.arc(sx, sy, i === 0 && t > 0.8 ? 3 : 2.4, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  drawRoutePreview(world, time) {
    const { ctx } = this;
    const path = world.clickPath.length ? world.clickPath : world.hoverPath;
    if (!path.length || world.state !== 'playing') return;
    ctx.save();
    ctx.fillStyle = world.clickPath.length ? '#ff7a59' : 'rgba(18,128,138,0.75)';
    path.forEach((wp, i) => {
      if (i % 1 !== 0) return;
      const pos = this.toScreen(wp.x, wp.y);
      const pulse = 3.4 + Math.sin(time * 6 - i * 0.7) * 1.1;
      ctx.beginPath(); ctx.arc(pos.x, pos.y, Math.max(2, pulse), 0, Math.PI * 2); ctx.fill();
    });
    const end = this.toScreen(path[path.length - 1].x, path[path.length - 1].y);
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(end.x, end.y, 13 + Math.sin(time * 6) * 2, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  drawChalkMarks(world) {
    const { ctx } = this;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (const mark of world.chalkMarks) {
      const pos = this.toScreen(mark.x + 0.5, mark.y + 0.5);
      ctx.beginPath();
      ctx.moveTo(pos.x - 10, pos.y - 10); ctx.lineTo(pos.x + 10, pos.y + 10);
      ctx.moveTo(pos.x + 10, pos.y - 10); ctx.lineTo(pos.x - 10, pos.y + 10);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath();
      ctx.moveTo(pos.x + mark.dir * 20, pos.y);
      ctx.lineTo(pos.x + mark.dir * 11, pos.y - 6);
      ctx.lineTo(pos.x + mark.dir * 11, pos.y + 6);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  drawThorns(world, time) {
    const { ctx } = this;
    for (const thorn of world.maze.thorns) {
      const pos = this.toScreen(thorn.x, thorn.y);
      if (pos.x < -60 || pos.y < -60 || pos.x > VIEW.mazeWidth + 60 || pos.y > VIEW.height + 60) continue;
      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.fillStyle = 'rgba(90,40,60,0.18)';
      ctx.beginPath(); ctx.ellipse(0, 6, 22, 13, 0, 0, Math.PI * 2); ctx.fill();
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + cellHash(thorn.cellX, thorn.cellY, i) * 0.5;
        const lean = Math.sin(time * 2 + i) * 1.5;
        ctx.strokeStyle = '#7d2b4d';
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 6, Math.sin(a) * 4 + 6);
        ctx.quadraticCurveTo(Math.cos(a) * 14, Math.sin(a) * 9 - 6, Math.cos(a) * 19 + lean, Math.sin(a) * 12 - 15);
        ctx.stroke();
        ctx.fillStyle = '#e64980';
        ctx.beginPath(); ctx.arc(Math.cos(a) * 19 + lean, Math.sin(a) * 12 - 15, 2.6, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }

  drawPortals(world, time) {
    const { ctx } = this;
    for (const portal of world.maze.portals) {
      const pos = this.toScreen(portal.x, portal.y);
      ctx.save();
      ctx.translate(pos.x, pos.y);
      const pulse = 1 + Math.sin(time * 3.4 + portal.pair * 2) * 0.07;
      ctx.scale(pulse, pulse);
      const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, 24);
      grad.addColorStop(0, 'rgba(230,220,255,0.95)');
      grad.addColorStop(0.55, 'rgba(151,117,250,0.75)');
      grad.addColorStop(1, 'rgba(151,117,250,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#845ef7';
      ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(0, 0, 16, time * 1.8, time * 1.8 + Math.PI * 1.5); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, 10, -time * 2.4, -time * 2.4 + Math.PI * 1.4); ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('☾', 0, 1);
      ctx.restore();
    }
  }

  drawGate(world, time) {
    const { ctx } = this;
    const gate = world.maze.gate;
    const pos = this.toScreen(gate.x + 0.5, gate.y + 0.5);
    if (pos.x < -90 || pos.y < -90 || pos.x > VIEW.mazeWidth + 90 || pos.y > VIEW.height + 90) return;
    ctx.save();
    ctx.translate(pos.x, pos.y);
    // beacon of light so the way out is always worth finding
    const beam = ctx.createLinearGradient(0, -190, 0, 24);
    beam.addColorStop(0, 'rgba(255,176,46,0)');
    beam.addColorStop(1, world.gateOpen ? 'rgba(255,176,46,0.5)' : 'rgba(255,122,89,0.34)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(-9, 20); ctx.lineTo(-30, -190); ctx.lineTo(30, -190); ctx.lineTo(9, 20);
    ctx.closePath(); ctx.fill();
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 58);
    glow.addColorStop(0, world.gateOpen ? 'rgba(255,209,102,0.75)' : 'rgba(255,122,89,0.45)');
    glow.addColorStop(1, 'rgba(255,176,46,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, 58 + Math.sin(time * 3) * 5, 0, Math.PI * 2); ctx.fill();

    // coral arch: two pillars, a lintel and a sun emblem
    ctx.fillStyle = '#e4572e';
    roundRect(ctx, -25, -22, 11, 48, 5); ctx.fill();
    roundRect(ctx, 14, -22, 11, 48, 5); ctx.fill();
    ctx.fillStyle = '#ff7a59';
    roundRect(ctx, -29, -34, 58, 15, 7); ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(0, -27, 9.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffb02e'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + time * 0.5;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 12, -27 + Math.sin(a) * 12);
      ctx.lineTo(Math.cos(a) * 16.5, -27 + Math.sin(a) * 16.5);
      ctx.stroke();
    }
    // doorway: bright when open, chained with one lock per missing key
    ctx.fillStyle = world.gateOpen ? '#fff3b0' : '#5b3a4a';
    roundRect(ctx, -14, -19, 28, 45, 12); ctx.fill();
    if (world.gateOpen) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('EXIT', 0, 8);
    } else {
      ctx.strokeStyle = '#ced4da'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(-16, -6); ctx.lineTo(16, 8); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-16, 10); ctx.lineTo(16, -4); ctx.stroke();
      const missing = world.def.keys - world.keysHeld;
      for (let i = 0; i < missing; i++) {
        const lx = (i - (missing - 1) / 2) * 17;
        ctx.fillStyle = '#ffd34d';
        roundRect(ctx, lx - 6, 0, 12, 11, 3); ctx.fill();
        ctx.strokeStyle = '#e8a100'; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(lx, 0, 4.6, Math.PI, 0); ctx.stroke();
        ctx.fillStyle = '#7a4b00';
        ctx.beginPath(); ctx.arc(lx, 5.5, 2.1, 0, Math.PI * 2); ctx.fill();
      }
    }
    // label ribbon
    ctx.fillStyle = world.gateOpen ? '#2f9e44' : '#c2255c';
    roundRect(ctx, -47, 30, 94, 19, 9); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(world.gateOpen ? 'GATE OPEN!' : `GATE  ${world.keysHeld}/${world.def.keys} KEYS`, 0, 40);
    ctx.restore();
  }

  drawPickups(world, time) {
    const { ctx } = this;
    for (const fly of world.maze.fireflies) {
      if (fly.taken) continue;
      const bob = Math.sin(time * 2.6 + fly.phase) * 5;
      const pos = this.toScreen(fly.x, fly.y);
      const glow = ctx.createRadialGradient(pos.x, pos.y + bob, 1, pos.x, pos.y + bob, 17);
      glow.addColorStop(0, 'rgba(255,224,102,0.95)');
      glow.addColorStop(1, 'rgba(255,224,102,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(pos.x, pos.y + bob, 17, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#8a6d00';
      ctx.beginPath(); ctx.ellipse(pos.x, pos.y + bob, 4.6, 3.4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      const flap = Math.sin(time * 22 + fly.phase) * 0.7;
      ctx.beginPath(); ctx.ellipse(pos.x - 5, pos.y + bob - 4, 5.5, 2.6, -0.6 + flap, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(pos.x + 5, pos.y + bob - 4, 5.5, 2.6, 0.6 - flap, 0, Math.PI * 2); ctx.fill();
    }
    for (const key of world.maze.keys) {
      if (key.taken) continue;
      const pos = this.toScreen(key.x, key.y);
      const bob = Math.sin(time * 3 + key.id * 2) * 4;
      ctx.save();
      ctx.translate(pos.x, pos.y + bob);
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 34);
      glow.addColorStop(0, 'rgba(255,176,46,0.8)');
      glow.addColorStop(1, 'rgba(255,176,46,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(0, 0, 34, 0, Math.PI * 2); ctx.fill();
      ctx.rotate(Math.sin(time * 2.2 + key.id) * 0.22 - 0.5);
      ctx.strokeStyle = '#e8a100'; ctx.lineWidth = 5.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(-8, -8, 8, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-2.5, -2.5); ctx.lineTo(15, 15); ctx.stroke();
      ctx.lineWidth = 4.5;
      ctx.beginPath(); ctx.moveTo(9, 9); ctx.lineTo(16, 4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(14, 14); ctx.lineTo(21, 9); ctx.stroke();
      ctx.fillStyle = '#fff3b0';
      ctx.beginPath(); ctx.arc(-11, -11, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      // key label so the objective reads at a glance
      ctx.fillStyle = 'rgba(122,75,0,0.92)';
      roundRect(ctx, pos.x - 30, pos.y + 16, 60, 17, 8); ctx.fill();
      ctx.fillStyle = '#ffe8a3';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('SUN KEY', pos.x, pos.y + 25);
    }
    for (const glass of world.maze.hourglasses) {
      if (glass.taken) continue;
      const pos = this.toScreen(glass.x, glass.y);
      ctx.save(); ctx.translate(pos.x, pos.y + Math.sin(time * 2.4) * 3);
      ctx.fillStyle = '#1864ab';
      roundRect(ctx, -10, -15, 20, 5, 2); ctx.fill();
      roundRect(ctx, -10, 10, 20, 5, 2); ctx.fill();
      ctx.fillStyle = 'rgba(165,216,255,0.9)';
      ctx.beginPath();
      ctx.moveTo(-7, -10); ctx.lineTo(7, -10); ctx.lineTo(2, 0); ctx.lineTo(7, 10);
      ctx.lineTo(-7, 10); ctx.lineTo(-2, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffd34d';
      ctx.beginPath(); ctx.moveTo(-5, 9); ctx.lineTo(5, 9); ctx.lineTo(0, 2); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    for (const pickup of world.maze.flarePickups) {
      if (pickup.taken) continue;
      const pos = this.toScreen(pickup.x, pickup.y);
      ctx.save(); ctx.translate(pos.x, pos.y + Math.sin(time * 3.1) * 3);
      ctx.fillStyle = '#f08c00';
      ctx.beginPath();
      ctx.moveTo(0, -15); ctx.quadraticCurveTo(10, -2, 7, 7);
      ctx.quadraticCurveTo(4, 14, 0, 14); ctx.quadraticCurveTo(-4, 14, -7, 7);
      ctx.quadraticCurveTo(-10, -2, 0, -15); ctx.fill();
      ctx.fillStyle = '#ffe066';
      ctx.beginPath(); ctx.ellipse(0, 5, 4, 6.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    if (world.heartPickup && !world.heartPickup.taken) {
      const pos = this.toScreen(world.heartPickup.x, world.heartPickup.y);
      drawHeart(ctx, pos.x, pos.y + Math.sin(time * 3.4) * 3, 13, '#e64980');
    }
  }

  drawBeetle(world, beetle, time) {
    const { ctx } = this;
    const pos = this.toScreen(beetle.x, beetle.y);
    if (pos.x < -70 || pos.y < -70 || pos.x > VIEW.mazeWidth + 70 || pos.y > VIEW.height + 70) return;
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.fillStyle = 'rgba(40,20,50,0.25)';
    ctx.beginPath(); ctx.ellipse(0, 15, 19, 7, 0, 0, Math.PI * 2); ctx.fill();
    const heading = Math.atan2(beetle.vy, beetle.vx || 0.001);
    ctx.rotate(beetle.vx || beetle.vy ? heading : 0);
    // scuttling legs
    ctx.strokeStyle = '#3b2a52'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    for (let side = -1; side <= 1; side += 2) {
      for (let leg = 0; leg < 3; leg++) {
        const swing = Math.sin(beetle.legPhase + leg * 2.1 + (side > 0 ? Math.PI : 0)) * 6;
        ctx.beginPath();
        ctx.moveTo(-6 + leg * 7, side * 9);
        ctx.lineTo(-10 + leg * 8 + swing, side * 19);
        ctx.stroke();
      }
    }
    // thorn shell
    const shell = ctx.createRadialGradient(-5, -6, 3, 0, 0, 22);
    shell.addColorStop(0, beetle.hunting ? '#b197fc' : '#9775fa');
    shell.addColorStop(1, '#5f3dc4');
    ctx.fillStyle = shell;
    ctx.beginPath(); ctx.ellipse(0, 0, 20, 15.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#452b8f'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(-19, 0); ctx.lineTo(13, 0); ctx.stroke();
    ctx.fillStyle = '#452b8f';
    for (let i = 0; i < 5; i++) {
      const sx = -13 + i * 6.5;
      ctx.beginPath();
      ctx.moveTo(sx, -7); ctx.lineTo(sx + 3, -16); ctx.lineTo(sx + 6, -6);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(sx, 7); ctx.lineTo(sx + 3, 16); ctx.lineTo(sx + 6, 6);
      ctx.closePath(); ctx.fill();
    }
    // head, horns and eyes
    ctx.fillStyle = '#3b2a52';
    ctx.beginPath(); ctx.arc(17, 0, 9, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3b2a52'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(22, -6); ctx.quadraticCurveTo(31, -13, 35, -8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(22, 6); ctx.quadraticCurveTo(31, 13, 35, 8); ctx.stroke();
    if (beetle.stunned > 0) {
      ctx.fillStyle = '#ffd34d';
      ctx.font = 'bold 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      for (let i = 0; i < 3; i++) {
        const a = time * 5 + (i / 3) * Math.PI * 2;
        ctx.fillText('✦', 17 + Math.cos(a) * 13, Math.sin(a) * 10 - 8);
      }
    } else {
      ctx.fillStyle = beetle.hunting ? '#ff4757' : '#ffe066';
      ctx.beginPath(); ctx.arc(20, -4, 2.8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(20, 4, 2.8, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    if (beetle.hunting && beetle.stunned <= 0) {
      ctx.fillStyle = '#e03131';
      ctx.font = 'bold 19px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('!', pos.x, pos.y - 30 + Math.sin(time * 8) * 2);
    }
  }

  drawKeeper(world, time) {
    const { ctx } = this;
    const p = world.player;
    const pos = this.toScreen(p.x, p.y);
    const blink = p.invulnerable > 0 && Math.floor(time * 14) % 2 === 0;
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.scale(1.14, 1.14);
    ctx.fillStyle = 'rgba(60,40,20,0.28)';
    ctx.beginPath(); ctx.ellipse(0, 19, 16, 6, 0, 0, Math.PI * 2); ctx.fill();
    if (blink) ctx.globalAlpha = 0.45;
    const bob = p.moving ? Math.abs(Math.sin(p.walkPhase)) * 3.4 : Math.sin(time * 2.2) * 1.2;
    ctx.translate(0, -bob);
    ctx.scale(p.facing, 1);
    // boots
    ctx.fillStyle = '#7a4b2a';
    const stride = p.moving ? Math.sin(p.walkPhase) * 7 : 0;
    roundRect(ctx, -11 + stride, 12, 10, 7, 3); ctx.fill();
    roundRect(ctx, 2 - stride, 12, 10, 7, 3); ctx.fill();
    // teal cloak body
    const cloak = ctx.createLinearGradient(0, -16, 0, 18);
    cloak.addColorStop(0, '#12b5a5');
    cloak.addColorStop(1, '#0b7a74');
    ctx.fillStyle = cloak;
    ctx.beginPath();
    ctx.moveTo(-13, 16);
    ctx.quadraticCurveTo(-16, -6, -7, -13);
    ctx.lineTo(8, -13);
    ctx.quadraticCurveTo(16, -4, 13, 16);
    ctx.quadraticCurveTo(0, 20, -13, 16);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd166';
    roundRect(ctx, -13, 7, 26, 5, 2.5); ctx.fill(); // belt
    // face
    ctx.fillStyle = '#ffd9b3';
    ctx.beginPath(); ctx.arc(1, -17, 10.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#263238';
    ctx.beginPath(); ctx.arc(5.5, -18, 1.9, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#b06a3b'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(4, -13.5, 3.6, 0.25, Math.PI * 0.75); ctx.stroke();
    ctx.fillStyle = 'rgba(255,120,120,0.55)';
    ctx.beginPath(); ctx.arc(9.5, -14.5, 3, 0, Math.PI * 2); ctx.fill();
    // pointed keeper hat with a star
    ctx.fillStyle = '#f08c00';
    ctx.beginPath();
    ctx.moveTo(-13, -23);
    ctx.quadraticCurveTo(2, -30, 13, -23);
    ctx.quadraticCurveTo(8, -38, 20, -46);
    ctx.quadraticCurveTo(4, -40, -4, -33);
    ctx.quadraticCurveTo(-10, -28, -13, -23);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8590c';
    ctx.beginPath(); ctx.ellipse(0, -23, 15, 4.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3b0';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('★', 18, -42);
    // arm + swinging lantern
    const swing = Math.sin(p.walkPhase * 0.9 + time * 1.6) * (p.moving ? 0.34 : 0.14);
    ctx.strokeStyle = '#0b7a74'; ctx.lineWidth = 6.5;
    ctx.beginPath(); ctx.moveTo(9, -6); ctx.lineTo(19, 2); ctx.stroke();
    ctx.save();
    ctx.translate(19, 2);
    ctx.rotate(swing);
    ctx.strokeStyle = '#7a4b00'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 7); ctx.stroke();
    const lampGlow = ctx.createRadialGradient(0, 15, 1, 0, 15, 26);
    lampGlow.addColorStop(0, 'rgba(255,224,102,0.95)');
    lampGlow.addColorStop(1, 'rgba(255,176,46,0)');
    ctx.fillStyle = lampGlow;
    ctx.beginPath(); ctx.arc(0, 15, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8a5a00';
    roundRect(ctx, -6.5, 6, 13, 4, 2); ctx.fill();
    roundRect(ctx, -6.5, 21, 13, 4, 2); ctx.fill();
    ctx.fillStyle = '#ffe066';
    roundRect(ctx, -5, 9.5, 10, 12, 3); ctx.fill();
    ctx.fillStyle = '#fff8db';
    ctx.beginPath(); ctx.ellipse(0, 15.5, 2.8, 4.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.restore();
  }

  drawParticles(world) {
    const { ctx } = this;
    for (const particle of world.particles) {
      const pos = this.toScreen(particle.x, particle.y);
      const fade = 1 - particle.age / particle.life;
      if (particle.text) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, fade * 1.6);
        ctx.font = 'bold 17px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.strokeText(particle.text, pos.x, pos.y);
        ctx.fillStyle = particle.colour;
        ctx.fillText(particle.text, pos.x, pos.y);
        ctx.restore();
      } else {
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.fillStyle = particle.colour;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, particle.size * CELL_PX * (0.5 + fade * 0.5), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    if (world.flareRing) {
      const ring = world.flareRing;
      const pos = this.toScreen(ring.x, ring.y);
      ctx.save();
      ctx.globalAlpha = 1 - ring.t / 0.9;
      ctx.strokeStyle = '#ffd34d';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, ring.t * 5.2 * CELL_PX, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  drawLanternGlow(world, time) {
    const { ctx } = this;
    const pos = this.toScreen(world.player.x, world.player.y);
    const radius = CELL_PX * (3.1 + Math.sin(time * 5.2) * 0.12);
    const glow = ctx.createRadialGradient(pos.x, pos.y, 10, pos.x, pos.y, radius);
    glow.addColorStop(0, 'rgba(255,224,140,0.30)');
    glow.addColorStop(0.6, 'rgba(255,200,90,0.12)');
    glow.addColorStop(1, 'rgba(255,200,90,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(pos.x - radius, pos.y - radius, radius * 2, radius * 2);
    // drifting motes in the light
    ctx.fillStyle = 'rgba(255,240,190,0.8)';
    for (let i = 0; i < 14; i++) {
      const a = time * 0.24 + i * 2.4;
      const r = 34 + (i % 5) * 26 + Math.sin(time * 1.7 + i) * 9;
      ctx.beginPath();
      ctx.arc(pos.x + Math.cos(a) * r, pos.y + Math.sin(a) * r * 0.72 - 8, 1.9, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawDuskVignette(world) {
    const { ctx } = this;
    const share = world.timeLeft / world.def.seconds;
    if (share > 0.34 || world.state !== 'playing') return;
    const strength = (0.34 - share) / 0.34;
    const grad = ctx.createRadialGradient(
      VIEW.mazeWidth / 2, VIEW.height / 2, VIEW.height * 0.34,
      VIEW.mazeWidth / 2, VIEW.height / 2, VIEW.height * 0.86);
    grad.addColorStop(0, 'rgba(43,32,92,0)');
    grad.addColorStop(1, `rgba(43,32,92,${0.16 + strength * 0.4})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW.mazeWidth, VIEW.height);
  }

  drawBanner(world) {
    if (!world.banner || world.levelTime > world.banner.until || world.state !== 'playing') return;
    const { ctx } = this;
    const remaining = world.banner.until - world.levelTime;
    const age = world.levelTime - (world.banner.since ?? world.levelTime);
    const alpha = Math.min(1, remaining / 0.5, age / 0.22);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    const w = 560, x = (VIEW.mazeWidth - w) / 2, y = 16;
    ctx.fillStyle = 'rgba(16,64,62,0.92)';
    roundRect(ctx, x, y, w, world.banner.sub ? 66 : 46, 16); ctx.fill();
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.5;
    roundRect(ctx, x, y, w, world.banner.sub ? 66 : 46, 16); ctx.stroke();
    ctx.fillStyle = '#fff7e0';
    ctx.font = 'bold 25px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(world.banner.text, VIEW.mazeWidth / 2, y + 24);
    if (world.banner.sub) {
      ctx.fillStyle = '#bfe8df';
      ctx.font = '16px system-ui, sans-serif';
      ctx.fillText(world.banner.sub, VIEW.mazeWidth / 2, y + 50);
    }
    ctx.restore();
  }
}

export function clamp(value, lo, hi) { return Math.min(hi, Math.max(lo, value)); }

export function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function drawHeart(ctx, x, y, size, colour) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 14, size / 14);
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(0, 10);
  ctx.bezierCurveTo(-15, -2, -9, -13, -3.5, -13);
  ctx.bezierCurveTo(-1, -13, 0, -10.5, 0, -8.5);
  ctx.bezierCurveTo(0, -10.5, 1, -13, 3.5, -13);
  ctx.bezierCurveTo(9, -13, 15, -2, 0, 10);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.ellipse(-5, -7, 3, 2, -0.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export function drawKeyIcon(ctx, x, y, filled, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.rotate(-0.6);
  ctx.strokeStyle = filled ? '#ffb02e' : 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(-6, -6, 6.4, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-1.5, -1.5); ctx.lineTo(12, 12); ctx.stroke();
  ctx.lineWidth = 3.6;
  ctx.beginPath(); ctx.moveTo(7, 7); ctx.lineTo(13, 3); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(11, 11); ctx.lineTo(17, 7); ctx.stroke();
  ctx.restore();
}
