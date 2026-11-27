// Farmer model: tractor with pitchfork, wheel spin animation, chase lead logic

import {
  CAM_Z,
  FARMER_BASE_SPEED_MULT,
  FARMER_CATCH_UP_RATE,
  FARMER_MAX_LEAD,
  FARMER_MIN_LEAD,
  FARMER_START_Z,
  LANE_WIDTH,
  PALETTE_RGB,
  RUN_CYCLE_MS,
  PLAYER_START_Z,
} from './config.js';

export function createFarmer(random) {
  // Position state
  let x = 0;
  let z = PLAYER_START_Z + FARMER_START_Z; // behind player
  let targetLane = 1;

  // Animation state
  let wheelPhase = 0;
  let pitchforkPhase = 0;
  let bodyBob = 0;

  // Chase state
  let currentLead = 8; // initial lead distance

  // Geometry parts (relative to farmer center at ground level)
  const TRACTOR_PARTS = [
    // Tractor body (main chassis)
    { x: 0, y: 0.6, z: 0, w: 1.0, h: 0.5, d: 1.8, color: 'tractor', colorDark: 'tractorDark' },
    // Cab
    { x: 0, y: 1.2, z: -0.3, w: 0.7, h: 0.6, d: 0.7, color: 'tractor', colorDark: 'tractorDark' },
    // Engine hood
    { x: 0, y: 0.5, z: 1.0, w: 0.8, h: 0.4, d: 0.8, color: 'tractorDark', colorDark: 'tractorDark' },
    // Exhaust pipe
    { x: 0.5, y: 1.0, z: 1.2, w: 0.08, h: 0.6, d: 0.08, color: 'tractorDark', colorDark: 'tractorDark' },
    // Rear wheels (large)
    { x: -0.7, y: 0.5, z: -0.7, w: 0.15, h: 0.5, d: 0.15, color: 'tractorDark', colorDark: 'tractorDark', isWheel: true, side: -1 },
    { x: 0.7, y: 0.5, z: -0.7, w: 0.15, h: 0.5, d: 0.15, color: 'tractorDark', colorDark: 'tractorDark', isWheel: true, side: 1 },
    // Front wheels (smaller)
    { x: -0.55, y: 0.4, z: 1.1, w: 0.1, h: 0.4, d: 0.1, color: 'tractorDark', colorDark: 'tractorDark', isWheel: true, side: -1, isFront: true },
    { x: 0.55, y: 0.4, z: 1.1, w: 0.1, h: 0.4, d: 0.1, color: 'tractorDark', colorDark: 'tractorDark', isWheel: true, side: 1, isFront: true },
  ];

  const FARMER_PARTS = [
    // Body
    { x: 0, y: 1.6, z: -0.3, w: 0.35, h: 0.5, d: 0.25, color: 'body', colorDark: 'body' },
    // Head
    { x: 0, y: 2.1, z: -0.3, w: 0.2, h: 0.2, d: 0.2, color: 'body', colorDark: 'body' },
    // Hat
    { x: 0, y: 2.3, z: -0.3, w: 0.28, h: 0.1, d: 0.28, color: 'hat', colorDark: 'hat' },
    // Hat brim
    { x: 0, y: 2.25, z: -0.3, w: 0.35, h: 0.03, d: 0.35, color: 'hat', colorDark: 'hat' },
    // Pitchfork (animated)
    { x: 0.35, y: 1.7, z: -0.5, w: 0.03, h: 1.2, d: 0.03, color: 'pitchfork', colorDark: 'pitchfork', isPitchfork: true },
    // Pitchfork tines (3 prongs)
    { x: 0.35, y: 2.3, z: -0.5, w: 0.15, h: 0.03, d: 0.03, color: 'pitchfork', colorDark: 'pitchfork', isPitchfork: true },
    { x: 0.25, y: 2.3, z: -0.5, w: 0.03, h: 0.03, d: 0.03, color: 'pitchfork', colorDark: 'pitchfork', isPitchfork: true },
    { x: 0.45, y: 2.3, z: -0.5, w: 0.03, h: 0.03, d: 0.03, color: 'pitchfork', colorDark: 'pitchfork', isPitchfork: true },
  ];

  function getColor(category, name, dark) {
    const key = dark ? name + 'Dark' : name;
    const rgb = PALETTE_RGB[category][key] || PALETTE_RGB[category][name];
    return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
  }

  function update(dt, playerX, playerZ, playerSpeed, worldSpeed) {
    // --- Chase lead logic ---
    // The farmer trails the player at currentLead meters. The lead shrinks
    // slowly over time (steady pressure) and grows back when the player stumbles.
    currentLead -= FARMER_CATCH_UP_RATE * dt;
    if (currentLead < FARMER_MIN_LEAD) currentLead = FARMER_MIN_LEAD;
    if (currentLead > FARMER_MAX_LEAD) currentLead = FARMER_MAX_LEAD;

    // Track the desired spot behind the player smoothly (no overshoot)
    const targetZ = Math.max(CAM_Z + 8, playerZ - currentLead);
    z += (targetZ - z) * Math.min(1, 3 * dt);
    const actualFarmerSpeed = playerSpeed; // drives wheel spin / bob only

    // --- Lane following (laggy, follows player's lane with delay) ---
    const playerLane = Math.round((playerX / LANE_WIDTH) + 1);
    const clampedPlayerLane = Math.max(0, Math.min(2, playerLane));

    // Farmer slowly changes lane toward player
    if (targetLane !== clampedPlayerLane) {
      const dir = clampedPlayerLane > targetLane ? 1 : -1;
      // Only change lane occasionally (every ~2 seconds)
      if (Math.random() < dt * 0.5) {
        targetLane += dir;
      }
    }

    // Lerp X position to target lane
    const targetX = (targetLane - 1) * LANE_WIDTH;
    x += (targetX - x) * Math.min(1, 4 * dt); // Slower than turkey

    // --- Animation ---
    // Wheel spin (based on farmer speed)
    wheelPhase += dt * (actualFarmerSpeed / 8) * Math.PI * 2 * (1000 / RUN_CYCLE_MS);

    // Pitchfork swing (threatening motion)
    pitchforkPhase += dt * 3;
    const pitchforkSwing = Math.sin(pitchforkPhase) * 0.3;

    // Body bob (tractor bounce)
    bodyBob += dt * 8;
    const bobY = Math.sin(bodyBob) * 0.03 * (actualFarmerSpeed / 8);

    return {
      x,
      y: bobY,
      z,
      lane: targetLane,
      wheelPhase,
      pitchforkSwing,
      currentLead,
      farmerSpeed: actualFarmerSpeed,
    };
  }

  function getGeometryState() {
    return { x, y: 0, z, wheelPhase, pitchforkPhase, targetLane };
  }

  function setPosition(newX, newZ) {
    x = newX;
    z = newZ;
  }

  function getPosition() {
    return { x, z };
  }

  function getCurrentLead() {
    return currentLead;
  }

  function setLead(lead) {
    currentLead = lead;
  }

  function reset() {
    x = 0;
    z = PLAYER_START_Z + FARMER_START_Z;
    targetLane = 1;
    wheelPhase = 0;
    pitchforkPhase = 0;
    bodyBob = 0;
    currentLead = 8;
  }

  // Player stumbled (hit an obstacle): the farmer falls back, granting breathing room
  function stumble(amount) {
    currentLead = Math.min(FARMER_MAX_LEAD, currentLead + (amount || 4));
  }

  return {
    update,
    getGeometryState,
    setPosition,
    getPosition,
    getCurrentLead,
    setLead,
    stumble,
    reset,
    // Constants for collision
    TRACTOR_RADIUS: 1.2,
    TRACTOR_HEIGHT: 1.5,
    TRACTOR_DEPTH: 2.0,
    FARMER_RADIUS: 0.4,
    FARMER_HEIGHT: 1.0,
  };
}

// Build 3D box geometry for farmer + tractor
export function buildFarmerGeometry(parts, state) {
  const { x, y, z, wheelPhase, pitchforkSwing } = state;
  const boxes = [];

  // Accept either a flat array of parts or the { farmer, tractor } group from main.js
  const list = Array.isArray(parts) ? parts : [].concat(parts.farmer || [], parts.tractor || []);

  for (const part of list) {
    let px = x + part.x;
    let py = y + part.y;
    let pz = z + part.z;

    // Wheel rotation
    if (part.isWheel) {
      const spin = wheelPhase + (part.side === -1 ? Math.PI : 0);
      // Wheels don't need vertex rotation for boxes, just track phase for render
      part.wheelSpin = spin;
    }

    // Pitchfork animation
    if (part.isPitchfork) {
      if (part.h === 1.2) { // Handle
        px += 0.1 * pitchforkSwing;
      } else { // Tines
        px += 0.15 * pitchforkSwing;
      }
    }

    const w = part.w * 0.5;
    const h = part.h * 0.5;
    const d = part.d * 0.5;

    const v = [
      { x: px - w, y: py - h, z: pz - d },
      { x: px + w, y: py - h, z: pz - d },
      { x: px + w, y: py + h, z: pz - d },
      { x: px - w, y: py + h, z: pz - d },
      { x: px - w, y: py - h, z: pz + d },
      { x: px + w, y: py - h, z: pz + d },
      { x: px + w, y: py + h, z: pz + d },
      { x: px - w, y: py + h, z: pz + d },
    ];

    const faces = [
      { indices: [4, 5, 6, 7], normal: { x: 0, y: 0, z: 1 } },
      { indices: [1, 0, 3, 2], normal: { x: 0, y: 0, z: -1 } },
      { indices: [3, 7, 6, 2], normal: { x: 0, y: 1, z: 0 } },
      { indices: [0, 4, 5, 1], normal: { x: 0, y: -1, z: 0 } },
      { indices: [5, 4, 7, 6], normal: { x: 1, y: 0, z: 0 } },
      { indices: [0, 1, 2, 3], normal: { x: -1, y: 0, z: 0 } },
    ];

    // Determine color category
    let category = 'farmer';
    if (part.color === 'tractor' || part.color === 'tractorDark') category = 'farmer';

    boxes.push({
      faces,
      color: getColor(category, part.color, false),
      colorDark: getColor(category, part.color, true),
      part,
    });
  }

  return boxes;
}

// Exhaust puff particles
export function createExhaustParticles(x, y, z, count) {
  const particles = [];
  for (let i = 0; i < count; i++) {
    particles.push({
      x: x + (Math.random() - 0.5) * 0.2,
      y: y + 1.0 + Math.random() * 0.3,
      z: z + 1.2 + Math.random() * 0.2,
      vx: (Math.random() - 0.5) * 0.5,
      vy: 1 + Math.random() * 2,
      vz: -0.5 + Math.random() * 0.5,
      size: 0.18 + Math.random() * 0.14,
      alpha: 0.3 + Math.random() * 0.3,
      life: 0.5 + Math.random() * 0.5,
      maxLife: 0.5 + Math.random() * 0.5,
      color: [80, 60, 40], // dark smoke
    });
  }
  return particles;
}

export function updateExhaustParticles(particles, dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    p.vy *= 0.98; // slow down
    p.alpha *= 0.95;
    p.life -= dt;
    p.size += dt * 10;
    if (p.life <= 0 || p.alpha < 0.02) {
      particles.splice(i, 1);
    }
  }
}

// Collision check: turkey vs farmer/tractor
export function checkFarmerCollision(turkey, farmer) {
  const { x: tx, y: ty, z: tz, radius: tr, height: th, duckHeight: tdh } = turkey;
  const { x: fx, z: fz } = farmer;

  const dx = tx - fx;
  const dz = tz - fz;
  const distXZ = Math.sqrt(dx * dx + dz * dz);

  // Broad phase: tractor collision radius
  if (distXZ > tr + 1.2) return false;

  // Narrow phase: check both tractor and farmer body
  const turkeyHeight = ty < 0.1 ? tdh : th;
  const turkeyBottom = ty < 0.1 ? ty : ty - th * 0.5;
  const turkeyTop = turkeyBottom + turkeyHeight;

  // Tractor body (ground to 1.5 high)
  if (turkeyBottom < 1.5 && turkeyTop > 0) {
    if (Math.abs(dx) < 1.0 + tr && Math.abs(dz) < 1.0 + tr) return true;
  }

  // Farmer body (at cab height ~1.6 to 2.5)
  if (turkeyBottom < 2.5 && turkeyTop > 1.6) {
    if (Math.abs(dx) < 0.4 + tr && Math.abs(dz) < 0.4 + tr) return true;
  }

  return false;
}