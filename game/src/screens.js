// Full-screen moments over the live maze: title, pause, level-complete stats,
// game over and victory. The maze and HUD stay visible underneath every one.

import { VIEW, LEVELS, formatClock } from './config.js';
import { roundRect } from './render.js';
import { wrapText } from './hud.js';

function dimMaze(ctx, alpha = 0.45) {
  ctx.fillStyle = `rgba(10,42,40,${alpha})`;
  ctx.fillRect(0, 0, VIEW.mazeWidth, VIEW.height);
}

function card(ctx, w, h) {
  const x = (VIEW.mazeWidth - w) / 2;
  const y = (VIEW.height - h) / 2;
  ctx.fillStyle = 'rgba(255,250,235,0.97)';
  roundRect(ctx, x, y, w, h, 24); ctx.fill();
  ctx.strokeStyle = '#ffb02e';
  ctx.lineWidth = 4;
  roundRect(ctx, x, y, w, h, 24); ctx.stroke();
  return { x, y, w, h, cx: VIEW.mazeWidth / 2 };
}

function button(ctx, cx, y, label, time) {
  ctx.font = 'bold 23px system-ui, sans-serif';
  const w = Math.max(340, ctx.measureText(label).width + 64), h = 56;
  const pulse = 1 + Math.sin(time * 4) * 0.015;
  ctx.save();
  ctx.translate(cx, y);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = '#ff7a59';
  roundRect(ctx, -w / 2, -h / 2, w, h, 28); ctx.fill();
  ctx.fillStyle = '#e4572e';
  roundRect(ctx, -w / 2, 6, w, h / 2 - 4, 24); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 23px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 1);
  ctx.restore();
}

export function drawTitleScreen(ctx, world, time) {
  dimMaze(ctx, 0.34);
  const c = card(ctx, 640, 520);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '54px system-ui, sans-serif';
  ctx.fillText('🏮', c.cx, c.y + 58);
  ctx.fillStyle = '#0d4f4a';
  ctx.font = 'bold 58px system-ui, sans-serif';
  ctx.fillText('LANTERNDEEP', c.cx, c.y + 122);
  ctx.fillStyle = '#c65b2e';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.fillText('Eight hedge mazes. One lantern. Dusk is coming.', c.cx, c.y + 162);
  ctx.fillStyle = '#33544f';
  ctx.font = '18.5px system-ui, sans-serif';
  wrapText(ctx, 'Hunt the Sun Keys hidden in far dead ends, unchain the coral gate, and escape before the dusk clock empties. Your map inks in as you walk — chalk your turns, flare the thorn beetles, and fold the maze through moon gates.',
    c.cx, c.y + 232, 540, 26);
  const rows = [
    ['⌨️  WASD / arrows', 'walk the hedges'],
    ['🖱️  Click a corridor', 'pathfind there (hover previews the route)'],
    ['⚡ Shift', 'dash  ·  🔥 F flare  ·  ✏️ C chalk mark'],
  ];
  rows.forEach(([keys, what], i) => {
    const y = c.y + 306 + i * 34;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#0d4f4a';
    ctx.font = 'bold 17.5px system-ui, sans-serif';
    ctx.fillText(keys, c.cx - 14, y);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#55706a';
    ctx.font = '17.5px system-ui, sans-serif';
    ctx.fillText(what, c.cx + 14, y);
  });
  button(ctx, c.cx, c.y + 448, '▶  ENTER THE HEDGE  (Enter)', time);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8a9a94';
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillText(`seed ${world.seed} · every run grows a new maze · M for sound`, c.cx, c.y + 492);
}

export function drawPauseScreen(ctx) {
  dimMaze(ctx, 0.5);
  const c = card(ctx, 460, 260);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#0d4f4a';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText('⏸  Paused', c.cx, c.y + 72);
  ctx.fillStyle = '#55706a';
  ctx.font = '18px system-ui, sans-serif';
  ctx.fillText('The lantern waits. Dusk does too.', c.cx, c.y + 122);
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillStyle = '#c65b2e';
  ctx.fillText('P / Esc to resume · R to restart the level', c.cx, c.y + 182);
}

export function drawLevelDoneScreen(ctx, world, time) {
  dimMaze(ctx, 0.3);
  const c = card(ctx, 560, 470);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const stars = world.starsForLevel();
  ctx.fillStyle = '#f08c00';
  ctx.font = '46px system-ui, sans-serif';
  ctx.fillText('★'.repeat(stars) + '☆'.repeat(3 - stars), c.cx, c.y + 56);
  ctx.fillStyle = '#0d4f4a';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.fillText(`${world.def.name} escaped!`, c.cx, c.y + 112);
  ctx.fillStyle = '#c65b2e';
  ctx.font = 'bold 18px system-ui, sans-serif';
  ctx.fillText(`Level ${world.levelIndex + 1} of ${LEVELS.length} · next hedge grows bigger and darker`, c.cx, c.y + 148);

  const bonus = world.lastBonus ?? { timeBonus: 0, mapBonus: 0 };
  const stats = [
    ['⏳ Dusk to spare', `${formatClock(world.timeLeft)}  (+${bonus.timeBonus})`],
    ['🗺  Map inked', `${world.mapPercent}%  (+${bonus.mapBonus})`],
    ['👣 Steps walked', `${world.steps}`],
    ['✨ Fireflies', `${world.firefliesCaught} of ${world.def.fireflies}`],
    ['🏆 Score so far', `${world.score.toLocaleString('en-US')}`],
  ];
  stats.forEach(([label, value], i) => {
    const y = c.y + 196 + i * 38;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#55706a';
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillText(label, c.x + 70, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#0d4f4a';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText(value, c.x + c.w - 70, y);
  });
  button(ctx, c.cx, c.y + 418, `▶  NEXT: ${LEVELS[world.levelIndex + 1]?.name ?? ''}  (Enter)`, time);
}

export function drawGameOverScreen(ctx, world, time) {
  dimMaze(ctx, 0.55);
  const c = card(ctx, 560, 420);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '52px system-ui, sans-serif';
  ctx.fillText('🌑', c.cx, c.y + 62);
  ctx.fillStyle = '#7d2b4d';
  ctx.font = 'bold 44px system-ui, sans-serif';
  ctx.fillText('The lantern went out', c.cx, c.y + 126);
  ctx.fillStyle = '#55706a';
  ctx.font = '18.5px system-ui, sans-serif';
  wrapText(ctx, `Dusk and thorn beetles claimed ${world.def.name} (level ${world.levelIndex + 1} of ${LEVELS.length}). The hedge remembers your chalk marks — try the run again.`,
    c.cx, c.y + 182, 470, 26);
  ctx.fillStyle = '#0d4f4a';
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillText(`Score ${world.score.toLocaleString('en-US')} · ${world.totalSteps} steps · ${formatClock(world.totalTime)} in the hedge`, c.cx, c.y + 248);
  button(ctx, c.cx, c.y + 330, '↻  RELIGHT THE LANTERN  (Enter)', time);
}

export function drawVictoryScreen(ctx, world, time) {
  dimMaze(ctx, 0.28);
  const c = card(ctx, 600, 470);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '54px system-ui, sans-serif';
  ctx.fillText('🌅🏮🌅', c.cx, c.y + 60);
  ctx.fillStyle = '#0d4f4a';
  ctx.font = 'bold 42px system-ui, sans-serif';
  ctx.fillText('Dawn over Lanterndeep!', c.cx, c.y + 124);
  ctx.fillStyle = '#c65b2e';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText('All eight hedge mazes escaped — keeper of the last lantern.', c.cx, c.y + 162);
  const stats = [
    ['🏆 Final score', `${world.score.toLocaleString('en-US')}`],
    ['👣 Total steps', `${world.totalSteps}`],
    ['⏱  Time in the hedge', formatClock(world.totalTime)],
    ['❤️  Hearts remaining', `${world.hearts}`],
  ];
  stats.forEach(([label, value], i) => {
    const y = c.y + 216 + i * 40;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#55706a';
    ctx.font = '18.5px system-ui, sans-serif';
    ctx.fillText(label, c.x + 80, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#0d4f4a';
    ctx.font = 'bold 21px system-ui, sans-serif';
    ctx.fillText(value, c.x + c.w - 80, y);
  });
  button(ctx, c.cx, c.y + 412, '↻  A NEW DAWN, A NEW MAZE  (Enter)', time);
}

export function drawScreen(ctx, world, time, paused) {
  if (paused && world.state === 'playing') { drawPauseScreen(ctx); return; }
  if (world.state === 'title') drawTitleScreen(ctx, world, time);
  else if (world.state === 'levelDone') drawLevelDoneScreen(ctx, world, time);
  else if (world.state === 'gameOver') drawGameOverScreen(ctx, world, time);
  else if (world.state === 'victory') drawVictoryScreen(ctx, world, time);
}
