// Turkey model: shaded 3D box/cylinder composite geometry, run leg animation, wing flap,
// jump arc, duck pose, golden feather shield glow

import {
  LANE_WIDTH,
  TURKEY_RADIUS,
  TURKEY_HEIGHT,
  TURKEY_DUCK_HEIGHT,
  RUN_CYCLE_MS,
  WING_FLAP_MS,
  JUMP_DURATION,
  JUMP_HEIGHT,
  DUCK_DURATION,
  DUCK_HEIGHT,
  LANE_LERP_SPEED,
  PALETTE_RGB,
  PLAYER_START_Z,
} from './config.js';

// Turkey geometry parts (relative to body center)
// Each part: { x, y, z, w, h, d, color, colorDark }
// Coordinates: x=left/right, y=up, z=forward

const BODY_PARTS = [
  // Main body (box)
  { x: 0, y: 0.6, z: 0, w: 0.7, h: 0.9, d: 1.0, color: 'body', colorDark: 'bodyDark' },
  // Head (box)
  { x: 0, y: 1.35, z: 0.65, w: 0.4, h: 0.4, d: 0.4, color: 'head', colorDark: 'head' },
  // Beak (box, pointed)
  { x: 0, y: 1.35, z: 0.85, w: 0.15, h: 0.1, d: 0.25, color: 'beak', colorDark: 'beak' },
  // Wattle (small box under beak)
  { x: 0, y: 1.25, z: 0.75, w: 0.2, h: 0.15, d: 0.1, color: 'wattle', colorDark: 'wattle' },
  // Tail feathers (fan of boxes)
  { x: -0.42, y: 1.05, z: -0.5, w: 0.24, h: 0.85, d: 0.1, color: 'feather', colorDark: 'featherDark' },
  { x: 0, y: 1.15, z: -0.55, w: 0.24, h: 1.0, d: 0.1, color: 'feather', colorDark: 'featherDark' },
  { x: 0.42, y: 1.05, z: -0.5, w: 0.24, h: 0.85, d: 0.1, color: 'feather', colorDark: 'featherDark' },
  // Wings (boxes, animated)
  { x: -0.5, y: 0.6, z: 0, w: 0.15, h: 0.6, d: 0.5, color: 'body', colorDark: 'bodyDark', isWing: true, side: -1 },
  { x: 0.5, y: 0.6, z: 0, w: 0.15, h: 0.6, d: 0.5, color: 'body', colorDark: 'bodyDark', isWing: true, side: 1 },
  // Legs (cylinders, animated)
  { x: -0.2, y: 0.15, z: 0.15, w: 0.1, h: 0.5, d: 0.1, color: 'leg', colorDark: 'leg', isLeg: true, side: -1 },
  { x: 0.2, y: 0.15, z: 0.15, w: 0.1, h: 0.5, d: 0.1, color: 'leg', colorDark: 'leg', isLeg: true, side: 1 },
  // Feet (boxes at bottom of legs)
  { x: -0.2, y: -0.1, z: 0.2, w: 0.2, h: 0.05, d: 0.2, color: 'leg', colorDark: 'leg', isFoot: true, side: -1 },
  { x: 0.2, y: -0.1, z: 0.2, w: 0.2, h: 0.05, d: 0.2, color: 'leg', colorDark: 'leg', isFoot: true, side: 1 },
];

// Shield glow particles
const SHIELD_PARTICLES = 12;

export function createTurkey() {
  // Position state
  let targetLane = 1; // 0, 1, 2
  let currentLane = 1;
  let x = 0; // world X (lerped)
  let y = 0; // world Y (jump/duck)
  let z = PLAYER_START_Z; // world Z (distance) - start in front of camera

  // Animation state
  let runPhase = 0;
  let wingPhase = 0;
  let jumpTime = 0;
  let isJumping = false;
  let jumpStartY = 0;
  let duckTime = 0;
  let isDucking = false;
  let shieldTime = 0;
  let shieldParticles = [];

  // Initialize shield particles
  for (let i = 0; i < SHIELD_PARTICLES; i++) {
    shieldParticles.push({
      angle: (i / SHIELD_PARTICLES) * Math.PI * 2,
      radius: 0.7 + Math.random() * 0.3,
      height: (Math.random() - 0.5) * 1.5,
      speed: 2 + Math.random() * 2,
      phase: Math.random() * Math.PI * 2,
    });
  }

  // Get color helper
  function getColor(name, dark) {
    const key = dark ? name + 'Dark' : name;
    const rgb = PALETTE_RGB.turkey[key] || PALETTE_RGB.turkey[name];
    return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
  }

  // Project 3D world point to screen (called from render)
  // This is a placeholder - actual projection happens in render.js
  // We just provide the 3D geometry data

  function update(dt, input, worldSpeed) {
    // Lane switching (lerp)
    const dir = input.direction();
    if (dir !== 0) {
      targetLane = Math.max(0, Math.min(2, targetLane + dir));
    }
    const targetX = (targetLane - 1) * LANE_WIDTH;
    x += (targetX - x) * Math.min(1, LANE_LERP_SPEED * dt);

    // Run cycle (only when on ground and not ducking)
    if (!isJumping && !isDucking) {
      runPhase += dt * (1000 / RUN_CYCLE_MS) * Math.PI * 2 * (worldSpeed / 8);
      wingPhase += dt * (1000 / WING_FLAP_MS) * Math.PI * 2;
    }

    // Jump
    if (input.takeActions() & 4) { // ACTION_JUMP
      if (!isJumping && !isDucking) {
        isJumping = true;
        jumpTime = 0;
        jumpStartY = y;
      }
    }

    if (isJumping) {
      jumpTime += dt;
      const t = jumpTime / JUMP_DURATION;
      if (t >= 1) {
        isJumping = false;
        jumpTime = 0;
        y = 0;
      } else {
        // Parabolic arc
        y = jumpStartY + Math.sin(t * Math.PI) * JUMP_HEIGHT;
      }
    }

    // Duck
    const actions = input.takeActions();
    const duckHeld = input.isDuckHeld();

    if ((actions & 8) && !isJumping && !isDucking) { // ACTION_DUCK
      isDucking = true;
      duckTime = 0;
    }

    if (isDucking) {
      duckTime += dt;
      if (!duckHeld || duckTime >= DUCK_DURATION) {
        isDucking = false;
        duckTime = 0;
      }
    }

    // Shield
    if (shieldTime > 0) {
      shieldTime -= dt;
      // Update shield particles
      for (const p of shieldParticles) {
        p.angle += p.speed * dt;
        p.phase += dt * 3;
        p.radius = 0.7 + Math.sin(p.phase) * 0.15;
      }
    }

    return {
      x,
      y: isDucking ? -DUCK_HEIGHT : y,
      z,
      lane: targetLane,
      isJumping,
      isDucking,
      runPhase,
      wingPhase,
      shieldTime,
      shieldParticles,
    };
  }

  function activateShield() {
    shieldTime = 6; // SHIELD_DURATION from config
  }

  function hasShield() {
    return shieldTime > 0;
  }

  function setPosition(newX, newY, newZ) {
    x = newX;
    y = newY;
    z = newZ;
  }

  function getPosition() {
    return { x, y, z };
  }

  function getBodyParts() {
    return BODY_PARTS;
  }

  function getGeometryState() {
    return {
      x,
      y: isDucking ? -DUCK_HEIGHT : y,
      z,
      runPhase,
      wingPhase,
      isJumping,
      isDucking,
      jumpHeight: isJumping ? y : 0,
      duckHeight: isDucking ? DUCK_HEIGHT : 0,
      shieldTime,
      shieldParticles,
    };
  }

  function reset() {
    targetLane = 1;
    currentLane = 1;
    x = 0;
    y = 0;
    z = PLAYER_START_Z;
    runPhase = 0;
    wingPhase = 0;
    isJumping = false;
    jumpTime = 0;
    isDucking = false;
    duckTime = 0;
    shieldTime = 0;
  }

  return {
    update,
    activateShield,
    hasShield,
    setPosition,
    getPosition,
    getBodyParts,
    getGeometryState,
    reset,
    // Constants for collision
    RADIUS: TURKEY_RADIUS,
    HEIGHT: TURKEY_HEIGHT,
    DUCK_HEIGHT: TURKEY_DUCK_HEIGHT,
  };
}

// Helper to draw a 3D box (called from render.js with projected points)
// Returns array of faces: each face = { vertices: [v0,v1,v2,v3], color, colorDark, normal }
// where each vertex is { x, y, z } in world space

// Module-level color helper (used by exported geometry builders)
function getColor(name, dark) {
  const key = dark ? name + 'Dark' : name;
  const rgb = PALETTE_RGB.turkey[key] || PALETTE_RGB.turkey[name];
  return rgb ? `rgb(${rgb[0]},${rgb[1]},${rgb[2]})` : 'rgb(212,165,122)';
}

export function buildBoxGeometry(parts, state) {
  const { x, y, z, runPhase, wingPhase, isDucking } = state;
  const boxes = [];

  for (const part of parts) {
    let px = x + part.x;
    let py = y + part.y;
    let pz = z + part.z;

    // Leg animation
    if (part.isLeg) {
      const legPhase = runPhase + (part.side === -1 ? Math.PI : 0);
      const swing = Math.sin(legPhase) * 0.3;
      const lift = Math.max(0, Math.sin(legPhase)) * 0.2;
      px += swing * 0.2;
      py += lift;
      // Foot follows leg
    } else if (part.isFoot) {
      const legPhase = runPhase + (part.side === -1 ? Math.PI : 0);
      const swing = Math.sin(legPhase) * 0.3;
      const lift = Math.max(0, Math.sin(legPhase)) * 0.2;
      px += swing * 0.3;
      py += lift - 0.05;
    }

    // Wing animation
    if (part.isWing) {
      const flap = Math.sin(wingPhase) * 0.5;
      px += part.side * (0.1 + flap * 0.3);
      py += Math.abs(flap) * 0.1;
    }

    // Duck pose - lower body
    if (isDucking && !part.isLeg && !part.isFoot) {
      py -= 0.4;
    }

    const w = part.w * 0.5;
    const h = part.h * 0.5;
    const d = part.d * 0.5;

    // 8 vertices of the box
    const v = [
      { x: px - w, y: py - h, z: pz - d }, // 0: left, bottom, back
      { x: px + w, y: py - h, z: pz - d }, // 1: right, bottom, back
      { x: px + w, y: py + h, z: pz - d }, // 2: right, top, back
      { x: px - w, y: py + h, z: pz - d }, // 3: left, top, back
      { x: px - w, y: py - h, z: pz + d }, // 4: left, bottom, front
      { x: px + w, y: py - h, z: pz + d }, // 5: right, bottom, front
      { x: px + w, y: py + h, z: pz + d }, // 6: right, top, front
      { x: px - w, y: py + h, z: pz + d }, // 7: left, top, front
    ];

    // Faces (CCW from outside)
    // Each face: vertices indices, normal for shading
    const faces = [
      // Front (+z)
      { indices: [4, 5, 6, 7], normal: { x: 0, y: 0, z: 1 } },
      // Back (-z)
      { indices: [1, 0, 3, 2], normal: { x: 0, y: 0, z: -1 } },
      // Top (+y)
      { indices: [3, 7, 6, 2], normal: { x: 0, y: 1, z: 0 } },
      // Bottom (-y)
      { indices: [0, 4, 5, 1], normal: { x: 0, y: -1, z: 0 } },
      // Right (+x)
      { indices: [5, 4, 7, 6], normal: { x: 1, y: 0, z: 0 } },
      // Left (-x)
      { indices: [0, 1, 2, 3], normal: { x: -1, y: 0, z: 0 } },
    ];

    boxes.push({
      faces,
      color: getColor(part.color, false),
      colorDark: getColor(part.color, true),
      part,
    });
  }

  return boxes;
}

// Shield glow geometry (particles as small quads)
export function buildShieldGeometry(state) {
  if (state.shieldTime <= 0) return [];

  const { x, y, z, shieldParticles } = state;
  const quads = [];

  for (const p of shieldParticles) {
    const px = x + Math.cos(p.angle) * p.radius;
    const py = y + 0.5 + p.height;
    const pz = z + Math.sin(p.angle) * p.radius;
    const size = 0.15 + Math.sin(p.phase * 2) * 0.05;

    // Simple billboard quad (always faces camera - handled in render)
    quads.push({
      center: { x: px, y: py, z: pz },
      size,
      alpha: 0.4 + Math.sin(p.phase) * 0.2,
    });
  }

  return quads;
}