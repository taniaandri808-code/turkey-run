// Entrypoint: rAF loop, input, state, world, collisions, farmer, audio, debug, screenshots

import { createInput, ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_JUMP, ACTION_DUCK } from './input.js';
import { createState, STATE, GAMEOVER_REASON } from './state.js';
import { createWorld } from './world.js';
import { createTurkey } from './turkey.js';
import { createSky } from './sky.js';
import { createFarmer } from './farmer.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_TITLE, SCREEN_PLAYING, SCREEN_GAMEOVER } from './render.js';
import { createHUD } from './hud.js';
import { stageShot } from './shots.js';

// --- Constants ---
const MAX_FRAME = 0.05; // dt clamp max (50ms)
const MIN_FRAME = 0.016; // dt clamp min (~60fps)
const STEP_DT = 1 / 60; // fixed timestep for physics

// --- URL params for screenshot harness ---
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

// --- Canvas & core systems ---
const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');

// Size canvas to viewport with devicePixelRatio
function resizeCanvas() {
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  canvas.style.width = rect.width + 'px';
  canvas.style.height = rect.height + 'px';
}
resizeCanvas();
window.addEventListener('resize', resizeCanvas);

const input = createInput(canvas);
const state = createState();
const world = createWorld(() => Math.random()); // random fn
const turkey = createTurkey();
const sky = createSky(() => Math.random(), canvas.width, canvas.height);
const farmer = createFarmer(() => Math.random());
const audio = createAudio();
const render = createRenderer(canvas);
render.setTurkey(turkey);
const hud = createHUD(canvas, render);

// --- Screen management ---
let currentScreen = SCREEN_TITLE;
let bestScore = 0;
let accumulator = 0;
let lastTime = performance.now();
let isPaused = false;

// --- Game state for render frame ---
// Farmer parts (static geometry definitions)
const farmerParts = {
  farmer: [
    { x: 0, y: 1.6, z: -0.3, w: 0.35, h: 0.5, d: 0.25, color: 'body', colorDark: 'body' },
    { x: 0, y: 2.1, z: -0.3, w: 0.2, h: 0.2, d: 0.2, color: 'body', colorDark: 'body' },
    { x: 0, y: 2.3, z: -0.3, w: 0.28, h: 0.1, d: 0.28, color: 'hat', colorDark: 'hat' },
    { x: 0, y: 2.25, z: -0.3, w: 0.35, h: 0.03, d: 0.35, color: 'hat', colorDark: 'hat' },
    { x: 0.35, y: 1.7, z: -0.5, w: 0.03, h: 1.2, d: 0.03, color: 'pitchfork', colorDark: 'pitchfork', isPitchfork: true },
    { x: 0.35, y: 2.3, z: -0.5, w: 0.15, h: 0.03, d: 0.03, color: 'pitchfork', colorDark: 'pitchfork', isPitchfork: true },
    { x: 0.25, y: 2.3, z: -0.5, w: 0.03, h: 0.03, d: 0.03, color: 'pitchfork', colorDark: 'pitchfork', isPitchfork: true },
    { x: 0.45, y: 2.3, z: -0.5, w: 0.03, h: 0.03, d: 0.03, color: 'pitchfork', colorDark: 'pitchfork', isPitchfork: true },
  ],
  tractor: [
    { x: 0, y: 0.6, z: 0, w: 1.0, h: 0.5, d: 1.8, color: 'tractor', colorDark: 'tractorDark' },
    { x: 0, y: 1.2, z: -0.3, w: 0.7, h: 0.6, d: 0.7, color: 'tractor', colorDark: 'tractorDark' },
    { x: 0, y: 0.5, z: 1.0, w: 0.8, h: 0.4, d: 0.8, color: 'tractorDark', colorDark: 'tractorDark' },
    { x: 0.5, y: 1.0, z: 1.2, w: 0.08, h: 0.6, d: 0.08, color: 'tractorDark', colorDark: 'tractorDark' },
    { x: -0.7, y: 0.5, z: -0.7, w: 0.15, h: 0.5, d: 0.15, color: 'tractorDark', colorDark: 'tractorDark', isWheel: true, side: -1 },
    { x: 0.7, y: 0.5, z: -0.7, w: 0.15, h: 0.5, d: 0.15, color: 'tractorDark', colorDark: 'tractorDark', isWheel: true, side: 1 },
    { x: -0.55, y: 0.4, z: 1.1, w: 0.1, h: 0.4, d: 0.1, color: 'tractorDark', colorDark: 'tractorDark', isWheel: true, side: -1, isFront: true },
    { x: 0.55, y: 0.4, z: 1.1, w: 0.1, h: 0.4, d: 0.1, color: 'tractorDark', colorDark: 'tractorDark', isWheel: true, side: 1, isFront: true },
  ],
};

const frameData = {
  state: SCREEN_TITLE,
  turkey: { state: null, parts: turkey.getBodyParts(), x: 0, z: 0 },
  farmer: { state: null, parts: farmerParts },
  world: { obstacles: [], pickups: [], props: [], currentStage: 0, currentSpeed: 8 },
  sky: {},
  hud: {},
  screenShake: false,
  dustPuffs: [],
  sparkleParticles: [],
  exhaustParticles: [],
};

// --- Debug export ---
window.__dbg = {
  getState: () => state,
  getWorld: () => world,
  getTurkey: () => turkey,
  getFarmer: () => farmer,
  getInput: () => input,
  getAudio: () => audio,
  getRender: () => render,
  getHud: () => hud,
  setSeed: (s) => location.search = `?seed=${s}`,
  triggerShake: () => render.triggerShake(),
  addDustPuff: (x, z) => render.addDustPuff(x, z),
};

// --- Exhaust particles (managed in main) ---
let exhaustParticles = [];

function updateExhaustParticles(dt) {
  for (let i = exhaustParticles.length - 1; i >= 0; i--) {
    const p = exhaustParticles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    p.vy *= 0.98;
    p.alpha *= 0.95;
    p.life -= dt;
    p.size += dt * 0.6;
    if (p.life <= 0 || p.alpha < 0.02) exhaustParticles.splice(i, 1);
  }
}

// --- Screenshot harness support ---
function runShot(name) {
  const scene = stageShot(name, world, turkey, state, seed);
  let painted = 0;
  function paint() {
    // Build frame data for render
    const turkeyState = turkey.getGeometryState();
    const farmerState = farmer.getGeometryState();
    frameData.state = scene.screen;
    frameData.turkey = { state: turkeyState, parts: turkey.getBodyParts(), x: turkeyState.x, z: turkeyState.z };
    frameData.farmer = { state: farmerState, parts: farmerParts };
    frameData.world = {
      obstacles: world.getObstacles(),
      pickups: world.getPickups(),
      props: world.getProps(),
      currentStage: world.getCurrentStage(),
      currentSpeed: world.getCurrentSpeed(),
    };
    frameData.hud = {
      score: state.score,
      distance: state.distance,
      lives: state.lives,
      stage: state.stage,
      speed: world.getCurrentSpeed(),
      cornCombo: state.cornCombo,
      shieldTime: state.shieldTime,
      bestScore: scene.best,
      gameOverReason: state.gameOverReason,
      state: frameData.state,
    };
    frameData.exhaustParticles = exhaustParticles;
    frameData.skyState = sky.getSkyState();
    render.render(frameData);
    hud.draw(frameData.hud);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

// --- Helpers ---
function announce(message) {
  if (statusEl) statusEl.textContent = message;
}

function startGame() {
  state.startGame();
  turkey.reset();
  world.reset();
  farmer.reset();
  exhaustParticles = [];
  sky.update(0, 8, 0); // reset sky
  audio.playTitleJingle();
  audio.startTractorRumble(1);
  currentScreen = SCREEN_PLAYING;
  accumulator = 0;
  lastTime = performance.now();
  announce('Running! Dodge obstacles, catch corn!');
}

function endGame(reason) {
  state.gameOver(reason);
  currentScreen = SCREEN_GAMEOVER;
  audio.stopTractorRumble();
  if (reason === GAMEOVER_REASON.CAUGHT) {
    audio.playGameOver(false);
    render.triggerShake();
    announce(`Caught! Score: ${state.score}. Best: ${state.bestScore}.`);
  } else {
    audio.playGameOver(true);
    announce(`Escaped! Score: ${state.score}. Best: ${state.bestScore}.`);
  }
}

function handleInput() {
  const actions = input.takeActions();

  if (actions & ACTION_CONFIRM) {
    if (currentScreen === SCREEN_TITLE || currentScreen === SCREEN_GAMEOVER) {
      startGame();
    } else if (currentScreen === SCREEN_PLAYING && isPaused) {
      isPaused = false;
      announce('Resumed.');
    }
  }

  if (actions & ACTION_PAUSE) {
    if (currentScreen === SCREEN_PLAYING) {
      isPaused = !isPaused;
      announce(isPaused ? 'Paused.' : 'Resumed.');
    }
  }

  if (actions & ACTION_MUTE) {
    const muted = audio.toggleMute();
    announce(muted ? 'Muted.' : 'Unmuted.');
  }
}

function fixedStep(dt) {
  // Update world (spawning, obstacle movement, stage transitions)
  const worldSpeed = world.step(dt, state.distance, turkey.getPosition().z);

  // Update turkey physics
  const turkeyState = turkey.update(dt, input, worldSpeed);

  // Update farmer chase
  const farmerState = farmer.update(dt, turkeyState.x, turkeyState.z, worldSpeed, worldSpeed);

  // Add exhaust particles periodically
  if (Math.random() < dt * 10) {
    const fx = farmerState.x;
    const fz = farmerState.z;
    for (let i = 0; i < 2; i++) {
      exhaustParticles.push({
        x: fx + 0.5 + (Math.random() - 0.5) * 0.2,
        y: 1.0 + Math.random() * 0.3,
        z: fz + 1.2 + Math.random() * 0.2,
        vx: (Math.random() - 0.5) * 0.5,
        vy: 1 + Math.random() * 2,
        vz: -0.5 + Math.random() * 0.5,
        size: 0.18 + Math.random() * 0.14,
        alpha: 0.15 + Math.random() * 0.15,
        life: 0.5 + Math.random() * 0.5,
        maxLife: 0.5 + Math.random() * 0.5,
        color: [150, 110, 70],
      });
    }
  }

  // Update exhaust particles
  updateExhaustParticles(dt);

  // Update sky
  sky.update(dt, worldSpeed, turkeyState.x);

  // Update state (distance, stage, shield, farmer lead)
  state.addDistance(worldSpeed * dt);
  const newStage = world.getCurrentStage();
  if (newStage !== state.stage) {
    state.setStage(newStage);
    hud.showStageBanner(newStage);
  }
  state.updateShield(dt);
  state.updateFarmerLead(dt, worldSpeed, farmerState.farmerSpeed);

  // --- Collision checks ---
  const tPos = turkeyState;
  const tRad = turkey.RADIUS;
  const tHeight = tPos.isDucking ? turkey.DUCK_HEIGHT : turkey.HEIGHT;

  // Turkey vs Obstacles
  const obstacles = world.getObstacles();
  for (const obs of obstacles) {
    if (!obs.active) continue;

    // Import collision check from obstacles module
    // We'll do inline check here since we have the data
    const dx = tPos.x - obs.x;
    const dz = tPos.z - obs.z;
    const distXZ = Math.sqrt(dx * dx + dz * dz);

    // Get collision bounds from obstacle type
    let collRadius, collHeight, collDepth, duckable;
    if (obs.type === 0) { // HAY
      collRadius = 0.65; collHeight = 1.0; collDepth = 0.65; duckable = false;
    } else if (obs.type === 1) { // FENCE
      collRadius = 1.3; collHeight = 1.4; collDepth = 0.2; duckable = false;
    } else if (obs.type === 2) { // PEN
      collRadius = 1.1; collHeight = 2.1; collDepth = 1.6; duckable = false;
    } else if (obs.type === 3) { // OVEN
      collRadius = 0.95; collHeight = 1.6; collDepth = 0.8; duckable = false;
    } else if (obs.type === 4) { // KNIFE
      collRadius = 1.4; collHeight = 0.2; collDepth = 0.1; duckable = true;
    }

    if (distXZ < tRad + collRadius) {
      const turkeyBottom = tPos.y < 0.1 ? tPos.y : tPos.y - tHeight * 0.5;
      const turkeyTop = turkeyBottom + tHeight;
      const obsBottom = 0;
      const obsTop = collHeight;

      if (turkeyBottom < obsTop && turkeyTop > obsBottom) {
        if (Math.abs(dz) < collDepth * 0.5 + tRad) {
          if (!(duckable && tPos.isDucking)) {
            if (!state.hasShield()) {
              state.loseLife();
              audio.playHitThud();
              render.triggerShake();
              render.addDustPuff(tPos.x, tPos.z);
              farmer.stumble(4); // stumble cost: the farmer gains ground later
              if (state.lives <= 0) {
                endGame(GAMEOVER_REASON.CAUGHT);
              }
            }
            obs.active = false; // destroy obstacle on hit
          }
        }
      }
    }
  }

  // Turkey vs Pickups
  const pickups = world.getPickups();
  for (const pup of pickups) {
    if (!pup.active) continue;
    const dx = tPos.x - pup.x;
    const dz = tPos.z - pup.z;
    const distXZ = Math.sqrt(dx * dx + dz * dz);

    const collRadius = pup.type === 0 ? 0.25 : 0.3; // corn or feather
    const collHeight = pup.type === 0 ? 0.5 : 0.6;

    if (distXZ < tRad + collRadius) {
      const turkeyBottom = tPos.y < 0.1 ? tPos.y : tPos.y - tHeight * 0.5;
      const turkeyTop = turkeyBottom + tHeight;
      const pupBottom = 0.3;
      const pupTop = pupBottom + collHeight;

      if (turkeyBottom < pupTop && turkeyTop > pupBottom) {
        // Pickup collected!
        pup.active = false;
        if (pup.type === 0) { // CORN
          state.addScore(50);
          state.incrementCornCombo();
          audio.playCornPling(state.cornCombo - 1);
          // Sparkles
          const sparkles = [];
          for (let i = 0; i < 8; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 2 + Math.random() * 4;
            sparkles.push({
              x: pup.x, y: pup.y + 0.5, z: pup.z,
              vx: Math.cos(angle) * speed, vy: 2 + Math.random() * 3, vz: Math.sin(angle) * speed,
              size: 3 + Math.random() * 5, color: 'rgb(255,248,200)', life: 0.4 + Math.random() * 0.4, maxLife: 0.4 + Math.random() * 0.4, gravity: -10
            });
          }
          frameData.sparkleParticles.push(...sparkles);

          if (state.cornCombo >= 5) {
            state.addScore(250);
            state.resetCornCombo();
            state.activateShield();
            audio.playShieldActivate();
            hud.showCombo(5);
          }
        } else { // FEATHER
          state.addScore(500);
          state.activateShield();
          audio.playFeatherPickup();
          const sparkles = [];
          for (let i = 0; i < 15; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 2 + Math.random() * 4;
            sparkles.push({
              x: pup.x, y: pup.y + 0.5, z: pup.z,
              vx: Math.cos(angle) * speed, vy: 2 + Math.random() * 3, vz: Math.sin(angle) * speed,
              size: 0.18 + Math.random() * 0.14, color: 'rgb(255,240,168)', life: 0.5 + Math.random() * 0.5, maxLife: 0.5 + Math.random() * 0.5, gravity: -10
            });
          }
          frameData.sparkleParticles.push(...sparkles);
        }
      }
    }
  }

  // Turkey vs Farmer
  const fPos = farmer.getPosition();
  const dx = tPos.x - fPos.x;
  const dz = tPos.z - fPos.z;
  const distXZ = Math.sqrt(dx * dx + dz * dz);
  if (distXZ < tRad + 1.2) { // tractor radius
    const turkeyBottom = tPos.y < 0.1 ? tPos.y : tPos.y - tHeight * 0.5;
    const turkeyTop = turkeyBottom + tHeight;
    if (turkeyBottom < 1.5 && turkeyTop > 0) {
      if (!state.hasShield()) {
        endGame(GAMEOVER_REASON.CAUGHT);
      }
    }
  }

  // Check escape
  if (world.isEscaped(state.distance)) {
    endGame(GAMEOVER_REASON.ESCAPED);
  }

  // Update audio
  audio.setTractorSpeed(worldSpeed / 8);
  if (input.isJumpHeld() && !turkeyState.isJumping && !turkeyState.isDucking) {
    // Jump sound handled in turkey update via action
  }
  if (input.takeActions() & ACTION_JUMP) {
    audio.playJumpWhoosh();
  }

  // Update particles
  // Sparkles
  for (let i = frameData.sparkleParticles.length - 1; i >= 0; i--) {
    const p = frameData.sparkleParticles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    p.vy += p.gravity * dt;
    p.life -= dt;
    if (p.life <= 0) frameData.sparkleParticles.splice(i, 1);
  }

  // Exhaust
  if (farmerState.exhaustParticles) {
    for (let i = farmerState.exhaustParticles.length - 1; i >= 0; i--) {
      const p = farmerState.exhaustParticles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy *= 0.98;
      p.alpha *= 0.95;
      p.life -= dt;
      p.size += dt * 0.6;
      if (p.life <= 0 || p.alpha < 0.02) farmerState.exhaustParticles.splice(i, 1);
    }
  }
}

function frame(now) {
  requestAnimationFrame(frame);

  // dt clamp
  let dt = (now - lastTime) / 1000;
  lastTime = now;
  if (!(dt > 0)) dt = MIN_FRAME;
  dt = Math.min(dt, MAX_FRAME);

  handleInput();

  if (currentScreen === SCREEN_PLAYING && !isPaused) {
    accumulator += dt;
    while (accumulator >= STEP_DT) {
      fixedStep(STEP_DT);
      accumulator -= STEP_DT;
    }

    // Interpolated render (using current turkey/farmer state)
    const turkeyState = turkey.getGeometryState();
    const farmerState = farmer.getGeometryState();

    frameData.state = currentScreen;
    frameData.turkey = { state: turkeyState, parts: turkey.getBodyParts(), x: turkeyState.x, z: turkeyState.z };
    frameData.farmer = { state: farmerState, parts: farmerParts };
    frameData.world = {
      obstacles: world.getObstacles(),
      pickups: world.getPickups(),
      props: world.getProps(),
      currentStage: world.getCurrentStage(),
      currentSpeed: world.getCurrentSpeed(),
    };
    frameData.hud = {
      score: state.score,
      distance: state.distance,
      lives: state.lives,
      stage: state.stage,
      speed: world.getCurrentSpeed(),
      cornCombo: state.cornCombo,
      shieldTime: state.shieldTime,
      bestScore: state.bestScore,
      gameOverReason: state.gameOverReason,
      state: currentScreen,
    };
    frameData.exhaustParticles = exhaustParticles;
    frameData.skyState = sky.getSkyState();

    render.update(dt, world.getCurrentSpeed(), turkeyState.x);
    render.render(frameData);
    hud.draw(frameData.hud);
    hud.update(dt);
  } else if (currentScreen === SCREEN_TITLE) {
    // Title screen: idle animation
    world.step(STEP_DT, 0, true);
    sky.update(dt, 8, 0);
    updateExhaustParticles(dt);

    const turkeyState = turkey.getGeometryState();
    const farmerState = farmer.getGeometryState();
    frameData.state = SCREEN_TITLE;
    frameData.turkey = { state: turkeyState, parts: turkey.getBodyParts(), x: turkeyState.x, z: turkeyState.z };
    frameData.farmer = { state: farmerState, parts: farmerParts };
    frameData.world = { obstacles: [], pickups: [], props: [], currentStage: 0, currentSpeed: 8 };
    frameData.hud = { bestScore: state.bestScore, score: 0, distance: 0, lives: 3, stage: 0, speed: 8, cornCombo: 0, shieldTime: 0, gameOverReason: 0, state: SCREEN_TITLE };
    frameData.exhaustParticles = exhaustParticles;
    frameData.skyState = sky.getSkyState();

    render.update(dt, 8, 0);
    render.render(frameData);
    hud.draw(frameData.hud);
  } else if (currentScreen === SCREEN_GAMEOVER) {
    // Game over screen
    const turkeyState = turkey.getGeometryState();
    const farmerState = farmer.getGeometryState();
    frameData.state = SCREEN_GAMEOVER;
    frameData.turkey = { state: turkeyState, parts: turkey.getBodyParts(), x: turkeyState.x, z: turkeyState.z };
    frameData.farmer = { state: farmerState, parts: farmerParts };
    frameData.hud = {
      score: state.score,
      distance: state.distance,
      lives: state.lives,
      stage: state.stage,
      speed: world.getCurrentSpeed(),
      cornCombo: state.cornCombo,
      shieldTime: state.shieldTime,
      bestScore: state.bestScore,
      gameOverReason: state.gameOverReason,
      state: SCREEN_GAMEOVER,
    };
    frameData.exhaustParticles = exhaustParticles;
    frameData.skyState = sky.getSkyState();

    render.update(dt, world.getCurrentSpeed(), turkeyState.x);
    render.render(frameData);
    hud.draw(frameData.hud);
  }
}

// --- Visibility handling ---
document.addEventListener('visibilitychange', () => {
  if (document.hidden && currentScreen === SCREEN_PLAYING) {
    isPaused = true;
    announce('Paused (tab hidden).');
  }
});

// --- Start ---
function init() {
  // Load best score
  // state.bestScore is a getter only: the state module loads its own best score from localStorage

  announce('Turkey Run: The Great Escape. Press Enter or click to start.');
  if (shot) {
    runShot(shot);
  } else {
    requestAnimationFrame(frame);
  }
}

init();