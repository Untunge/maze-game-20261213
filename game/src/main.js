// Lanterndeep entry point: wires the world, renderer, HUD, input and sound
// into one fixed-timestep loop. ?seed=N regrows every maze; ?shot=cover|keys|
// gate|finish stages a screenshot scene played by the autopilot in shots.js.

import { VIEW, formatClock } from './config.js';
import { World, EVENT } from './world.js';
import { Renderer } from './render.js';
import { drawHud } from './hud.js';
import { drawScreen } from './screens.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const statusLine = document.getElementById('status');

const params = new URLSearchParams(location.search);
const seed = Number.parseInt(params.get('seed') ?? '', 10) || (Date.now() % 100000);
const shotName = params.get('shot');

const world = new World(seed);
const renderer = new Renderer(canvas);
const sound = new SoundBank();
let paused = false;
let displayTime = 0;

if (shotName) {
  const staged = stageShot(shotName, world);
  displayTime = staged.displayTime;
  renderer.snapCamera(world);
  drawFrame();
} else {
  renderer.snapCamera(world);
}

function announce(text) { if (statusLine) statusLine.textContent = text; }

function playEventSounds(events) {
  if (events & EVENT.key) sound.sunKey();
  if (events & EVENT.firefly) sound.firefly();
  if (events & EVENT.hourglass) sound.hourglass();
  if (events & EVENT.flarePickup) sound.flarePickup();
  if (events & EVENT.heart) sound.heart();
  if (events & EVENT.hurt) sound.hurt();
  if (events & EVENT.thorn) sound.thorn();
  if (events & EVENT.portal) sound.portal();
  if (events & EVENT.gateOpen) sound.gateOpen();
  if (events & EVENT.levelDone) sound.levelDone();
  if (events & EVENT.timeUp) sound.timeUp();
}

function confirm() {
  sound.ensureStarted();
  if (world.state === 'title' || world.state === 'gameOver' || world.state === 'victory') {
    world.startRun();
    renderer.snapCamera(world);
    sound.click();
    announce(`Level 1: ${world.def.name}. ${world.objective}.`);
  } else if (world.state === 'levelDone') {
    world.nextLevel();
    renderer.snapCamera(world);
    sound.click();
    announce(`Level ${world.levelIndex + 1}: ${world.def.name}. ${world.objective}.`);
  }
}

const input = new Input(canvas, {
  onAnyInput: () => sound.ensureStarted(),
  screenToCell: (x, y) => renderer.screenToCell(x, y, world),
  onHoverCell: (cell) => { if (!shotName) world.setHover(cell); },
  onClickCell: (cell) => {
    if (world.state !== 'playing' || paused) { confirm(); return; }
    if (world.setClickTarget(cell)) sound.click();
  },
  onAction: (action) => {
    sound.ensureStarted();
    if (action === 'confirm' || (action === 'confirm-or-dash' && world.state !== 'playing')) confirm();
    else if (action === 'pause' && world.state === 'playing') paused = !paused;
    else if (action === 'mute') announce(`Sound ${sound.toggleMute() ? 'off' : 'on'}`);
    else if (action === 'restart' && world.state === 'playing') {
      world.retryLevel();
      renderer.snapCamera(world);
    } else if (action === 'flare' && !paused) {
      if (world.useFlare()) sound.flareUsed();
    } else if (action === 'chalk' && !paused) {
      if (world.dropChalk()) sound.chalk();
    }
  },
});

function drawFrame() {
  renderer.draw(world, displayTime);
  drawHud(renderer.ctx, world, displayTime, sound.muted);
  drawScreen(renderer.ctx, world, displayTime, paused);
}

// Fixed-timestep simulation (120 Hz substeps) so movement and beetle paths
// feel identical on any refresh rate; rendering follows the display.
let lastStamp = performance.now();
let accumulator = 0;
const STEP = 1 / 120;
let statusIn = 0;

function frame(stamp) {
  requestAnimationFrame(frame);
  if (shotName) return; // staged scene: one frozen, deterministic frame
  const dt = Math.min(0.1, (stamp - lastStamp) / 1000);
  lastStamp = stamp;
  displayTime += dt;
  if (!paused) {
    accumulator += dt;
    const direction = input.direction();
    let events = 0;
    while (accumulator >= STEP) {
      events |= world.step(STEP, direction);
      accumulator -= STEP;
    }
    if (events) playEventSounds(events);
    renderer.updateCamera(world, dt);
    statusIn -= dt;
    if (statusIn <= 0 && world.state === 'playing') {
      statusIn = 5;
      announce(`${world.def.name}: ${world.objective}. ${formatClock(world.timeLeft)} of dusk left, map ${world.mapPercent}% inked, ${world.steps} steps.`);
    }
  }
  drawFrame();
}
requestAnimationFrame(frame);

// Exposed for local play-testing and screenshot checks.
window.lanterndeep = { world, renderer, seed };
