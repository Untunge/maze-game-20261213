// The side panel: dusk clock, score, hearts, Sun Keys, the objective, the map
// that inks in as the keeper walks, run counters and the three route tools.

import { VIEW, LEVELS, formatClock } from './config.js';
import { roundRect, drawHeart, drawKeyIcon } from './render.js';

const PANEL = { x: VIEW.panelX, w: VIEW.width - VIEW.panelX, pad: 24 };

export function drawHud(ctx, world, time, muted) {
  const { x, w, pad } = PANEL;
  const theme = world.def.theme;
  const grad = ctx.createLinearGradient(x, 0, x + w, VIEW.height);
  grad.addColorStop(0, '#0d4f4a');
  grad.addColorStop(1, '#08332f');
  ctx.fillStyle = grad;
  ctx.fillRect(x, 0, w, VIEW.height);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(x, 0, 4, VIEW.height);

  ctx.textBaseline = 'middle';
  // Title + level
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 27px system-ui, sans-serif';
  ctx.fillText('🏮 LANTERNDEEP', x + pad, 34);
  ctx.fillStyle = '#bfe8df';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText(`LEVEL ${world.levelIndex + 1}/${LEVELS.length}  ·  ${world.def.name}`, x + pad, 64);

  // Dusk clock: big numerals, a draining bar, red pulse when dusk is close
  const urgent = world.timeLeft < 30 && world.state === 'playing';
  ctx.fillStyle = urgent && Math.floor(time * 2.4) % 2 === 0 ? '#ff8787' : '#ffffff';
  ctx.font = 'bold 46px system-ui, sans-serif';
  ctx.fillText(`⏳ ${formatClock(world.timeLeft)}`, x + pad, 108);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffe8a3';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.fillText(`${world.score.toLocaleString('en-US')}`, x + w - pad, 102);
  ctx.fillStyle = '#8fd0c4';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('SCORE', x + w - pad, 128);
  ctx.textAlign = 'left';

  const barW = w - pad * 2;
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(ctx, x + pad, 138, barW, 13, 6); ctx.fill();
  const share = Math.max(0, world.timeLeft / world.def.seconds);
  ctx.fillStyle = urgent ? '#ff6b6b' : share < 0.45 ? '#ffb02e' : '#51cf66';
  if (share > 0.01) { roundRect(ctx, x + pad, 138, barW * share, 13, 6); ctx.fill(); }
  ctx.fillStyle = '#bfe8df';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.fillText('DUSK CLOCK — reach the gate before it empties', x + pad, 166);

  // Hearts + Sun Keys
  for (let i = 0; i < 5; i++) {
    drawHeart(ctx, x + pad + 14 + i * 34, 196, 15, i < world.hearts ? '#ff5d8f' : 'rgba(255,255,255,0.16)');
  }
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffe8a3';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText(`SUN KEYS ${world.keysHeld}/${world.def.keys}`, x + w - pad, 182);
  for (let i = 0; i < world.def.keys; i++) {
    drawKeyIcon(ctx, x + w - pad - 16 - (world.def.keys - 1 - i) * 40, 208, i < world.keysHeld, 1.05);
  }
  ctx.textAlign = 'left';

  // Objective card
  ctx.fillStyle = world.gateOpen ? 'rgba(47,158,68,0.9)' : 'rgba(255,209,102,0.16)';
  roundRect(ctx, x + pad, 228, barW, 48, 12); ctx.fill();
  ctx.strokeStyle = world.gateOpen ? '#b2f2bb' : '#ffd166';
  ctx.lineWidth = 2;
  roundRect(ctx, x + pad, 228, barW, 48, 12); ctx.stroke();
  ctx.fillStyle = world.gateOpen ? '#ffffff' : '#ffe8a3';
  ctx.font = 'bold 17.5px system-ui, sans-serif';
  wrapText(ctx, `${world.gateOpen ? '🚪 ' : '🎯 '}${world.objective}`, x + pad + barW / 2, 252, barW - 28, 21, 'center');

  drawMinimap(ctx, world, time, x + pad, 292, barW, 196, theme);

  // Counters row: steps, fireflies, elapsed — the run, counted
  const counters = [
    ['👣 STEPS', `${world.steps}`],
    ['✨ FIREFLIES', `${world.firefliesCaught}/${world.def.fireflies}`],
    ['⏱ RUN', formatClock(world.levelTime)],
  ];
  counters.forEach(([label, value], i) => {
    const cx = x + pad + (barW / 3) * i + barW / 6;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#8fd0c4';
    ctx.font = 'bold 12.5px system-ui, sans-serif';
    ctx.fillText(label, cx, 512);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px system-ui, sans-serif';
    ctx.fillText(value, cx, 538);
  });
  ctx.textAlign = 'left';

  // Tools: dash stamina, flares, chalk
  ctx.fillStyle = '#bfe8df';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText('⚡ DASH [Shift]', x + pad, 572);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(ctx, x + pad + 118, 565, 118, 13, 6); ctx.fill();
  ctx.fillStyle = '#ffd34d';
  if (world.player.stamina > 0.02) {
    roundRect(ctx, x + pad + 118, 565, 118 * world.player.stamina, 13, 6); ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText(`🔥 Flare ×${world.flares} [F]`, x + pad + 248, 572);

  ctx.fillStyle = '#bfe8df';
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillText(`✏️ Chalk ×${world.chalk} [C]   ·   click a corridor to walk there`, x + pad, 600);
  ctx.fillStyle = '#7fb8ad';
  ctx.font = '14.5px system-ui, sans-serif';
  ctx.fillText('WASD / arrows move · P pause · R restart', x + pad, 630);
  ctx.fillText(`M sound ${muted ? 'off' : 'on'} · moon gates ☾ fold the maze`, x + pad, 654);
  ctx.fillStyle = '#5d968c';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('Thorn beetles bite: −1 heart, −6s. Thorns: −3s.', x + pad, 682);
  ctx.fillText('Hourglasses +18s · fireflies +50 · keys +300', x + pad, 702);
}

function drawMinimap(ctx, world, time, x, y, w, h, theme) {
  ctx.fillStyle = '#062622';
  roundRect(ctx, x - 6, y - 6, w + 12, h + 12, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.55)';
  ctx.lineWidth = 2;
  roundRect(ctx, x - 6, y - 6, w + 12, h + 12, 14); ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillText('🗺  MAP', x + 4, y + 12);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText(`${world.mapPercent}% inked`, x + w - 4, y + 12);
  ctx.textAlign = 'left';

  const mapY = y + 28;
  const mapH = h - 34;
  const { cols, rows } = world.maze;
  const cell = Math.min(w / cols, mapH / rows);
  const mapW = cell * cols;
  const ox = x + (w - mapW) / 2;
  const oy = mapY + (mapH - cell * rows) / 2;

  // un-inked parchment
  ctx.fillStyle = '#123b36';
  ctx.fillRect(ox, oy, mapW, cell * rows);
  for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) {
    if (!world.isExplored(cx, cy)) continue;
    ctx.fillStyle = (cx + cy) % 2 === 0 ? '#fdf3d8' : '#f3dfae';
    ctx.fillRect(ox + cx * cell, oy + cy * cell, cell + 0.5, cell + 0.5);
  }
  // hedge walls of inked cells
  ctx.strokeStyle = theme.hedgeDark;
  ctx.lineWidth = Math.max(1.6, cell * 0.22);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const cellDef of world.maze.cells) {
    if (!world.isExplored(cellDef.x, cellDef.y)) continue;
    const px = ox + cellDef.x * cell, py = oy + cellDef.y * cell;
    if (cellDef.walls.n) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
    if (cellDef.walls.w) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
    if (cellDef.walls.s) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
    if (cellDef.walls.e) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
  }
  ctx.stroke();

  const dot = (cx, cy, r, colour) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(ox + (cx + 0.5) * cell, oy + (cy + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
  };
  // chalk marks
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  for (const mark of world.chalkMarks) {
    const px = ox + (mark.x + 0.5) * cell, py = oy + (mark.y + 0.5) * cell;
    const s = Math.max(3, cell * 0.32);
    ctx.beginPath();
    ctx.moveTo(px - s, py - s); ctx.lineTo(px + s, py + s);
    ctx.moveTo(px + s, py - s); ctx.lineTo(px - s, py + s);
    ctx.stroke();
  }
  // portals, keys and beetles only once inked (the map is earned)
  for (const portal of world.maze.portals) {
    if (world.isExplored(portal.cellX, portal.cellY)) dot(portal.cellX, portal.cellY, Math.max(3, cell * 0.3), '#9775fa');
  }
  for (const key of world.maze.keys) {
    if (!key.taken && world.isExplored(key.cellX, key.cellY)) {
      dot(key.cellX, key.cellY, Math.max(3.4, cell * 0.34), '#ffb02e');
      ctx.strokeStyle = '#7a4b00'; ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(ox + (key.cellX + 0.5) * cell, oy + (key.cellY + 0.5) * cell, Math.max(3.4, cell * 0.34), 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  for (const beetle of world.beetles) {
    const bc = world.cellOf(beetle.x, beetle.y);
    if (world.isExplored(bc.x, bc.y) && beetle.hunting) dot(bc.x, bc.y, Math.max(3, cell * 0.3), '#e03131');
  }
  // the gate: always a coral beacon once the keys are in, else once inked
  const gate = world.maze.gate;
  { // the coral gate is always marked: the way out is known, the keys are not
    const gx = ox + (gate.x + 0.5) * cell, gy = oy + (gate.y + 0.5) * cell;
    const pulse = Math.max(4.5, cell * 0.42) + Math.sin(time * 4.5) * 1.6;
    ctx.fillStyle = 'rgba(255,122,89,0.4)';
    ctx.beginPath(); ctx.arc(gx, gy, pulse + 4, 0, Math.PI * 2); ctx.fill();
    dot(gate.x, gate.y, Math.max(4, cell * 0.38), '#ff5a36');
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.max(9, cell * 0.62)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('⌂', gx, gy + 0.5);
    ctx.textAlign = 'left';
  }
  // keeper dot with a soft pulse
  const p = world.player;
  const px = ox + p.x * cell, py = oy + p.y * cell;
  ctx.fillStyle = 'rgba(18,181,165,0.45)';
  ctx.beginPath(); ctx.arc(px, py, Math.max(6, cell * 0.55) + Math.sin(time * 4) * 1.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#0b7a74';
  ctx.beginPath(); ctx.arc(px, py, Math.max(4, cell * 0.36), 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(px, py, Math.max(4, cell * 0.36), 0, Math.PI * 2); ctx.stroke();
}

export function wrapText(ctx, text, cx, cy, maxWidth, lineHeight, align = 'center') {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) { lines.push(line); line = word; }
    else line = trial;
  }
  if (line) lines.push(line);
  ctx.textAlign = align;
  lines.forEach((l, i) => {
    ctx.fillText(l, cx, cy + (i - (lines.length - 1) / 2) * lineHeight);
  });
  return lines.length;
}
