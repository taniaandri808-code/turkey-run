// Pickup models: corn cob rows, golden feather, sparkle particles on pickup

import { PICKUP_TYPE } from './world.js';
import { PALETTE_RGB, MAX_SPARKLES } from './config.js';

// Pickup geometry builders — returns { boxes: [], collision: { radius, height }, particles: [] }
// Projector function signature: project(x, y, z) -> { x, y, scale }

// --- CORN COB ---
function buildCorn(x, y, z, projector, bobPhase) {
  const boxes = [];
  const color = PALETTE_RGB.pickup.corn;
  const colorDark = PALETTE_RGB.pickup.cornDark;
  const kernelColor = PALETTE_RGB.pickup.cornKernel;
  const cobRadius = 0.12, cobHeight = 0.5;

  // Bob animation
  const bobY = Math.sin(bobPhase) * 0.15;

  // Cob body (cylinder approximated as boxes)
  const segments = 6;
  for (let i = 0; i < segments; i++) {
    const angle = (i / segments) * Math.PI * 2;
    const kx = Math.cos(angle) * cobRadius;
    const kz = Math.sin(angle) * cobRadius;
    boxes.push({
      vertices: buildBoxVertices(x + kx, y + bobY + cobHeight * 0.5, z + kz, cobRadius * 0.6, cobHeight * 0.5, cobRadius * 0.6),
      color: `rgb(${color[0]},${color[1]},${color[2]})`,
      colorDark: `rgb(${colorDark[0]},${colorDark[1]},${colorDark[2]})`,
    });
  }

  // Kernels (small boxes on surface)
  for (let row = 0; row < 4; row++) {
    const ry = bobY + (row / 3) * cobHeight;
    for (let k = 0; k < 8; k++) {
      const angle = (k / 8) * Math.PI * 2;
      const kx = Math.cos(angle) * (cobRadius + 0.02);
      const kz = Math.sin(angle) * (cobRadius + 0.02);
      boxes.push({
        vertices: buildBoxVertices(x + kx, y + ry, z + kz, 0.03, 0.03, 0.03),
        color: `rgb(${kernelColor[0]},${kernelColor[1]},${kernelColor[2]})`,
        colorDark: `rgb(${kernelColor[0]},${kernelColor[1]},${kernelColor[2]})`,
      });
    }
  }

  // Husk leaves at bottom (2-3 leaves)
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const lx = Math.cos(angle) * cobRadius * 1.5;
    const lz = Math.sin(angle) * cobRadius * 1.5;
    boxes.push({
      vertices: buildBoxVertices(x + lx, y + bobY + 0.1, z + lz, 0.03, 0.2, 0.08),
      color: `rgb(${color[0]},${color[1]},${color[2]})`,
      colorDark: `rgb(${colorDark[0]},${colorDark[1]},${colorDark[2]})`,
    });
  }

  return {
    boxes,
    collision: { radius: 0.25, height: 0.5 },
    particleSpawn: { x, y: y + bobY + cobHeight * 0.5, z },
  };
}

// --- GOLDEN FEATHER ---
function buildFeather(x, y, z, projector, bobPhase, rotation) {
  const boxes = [];
  const color = PALETTE_RGB.pickup.feather;
  const glowColor = PALETTE_RGB.pickup.featherGlow;
  const length = 0.5, width = 0.15, thickness = 0.02;

  // Bob + gentle rotation
  const bobY = Math.sin(bobPhase) * 0.2;
  const rotY = rotation;

  // Main quill (center spine)
  boxes.push({
    vertices: buildBoxVerticesRotated(x, y + bobY, z, 0.015, length * 0.5, thickness, rotY),
    color: `rgb(${glowColor[0]},${glowColor[1]},${glowColor[2]})`,
    colorDark: `rgb(${glowColor[0]},${glowColor[1]},${glowColor[2]})`,
  });

  // Barbs (feather vanes) - multiple thin boxes fanning out
  const barbCount = 12;
  for (let i = 0; i < barbCount; i++) {
    const t = (i + 0.5) / barbCount; // 0 to 1 along quill
    const angle = rotY + (i % 2 === 0 ? -0.8 : 0.8); // alternate sides
    const barbLength = Math.sin(t * Math.PI) * width;
    const bx = x + Math.cos(angle) * t * length * 0.3;
    const bz = z + Math.sin(angle) * t * length * 0.3;
    const by = y + bobY + (t - 0.5) * length;

    boxes.push({
      vertices: buildBoxVerticesRotated(bx, by, bz, barbLength, 0.02, thickness, angle),
      color: `rgb(${color[0]},${color[1]},${color[2]})`,
      colorDark: `rgb(${glowColor[0]},${glowColor[1]},${glowColor[2]})`,
    });
  }

  // Glow particles around feather
  const particles = [];
  for (let i = 0; i < 6; i++) {
    particles.push({
      angle: (i / 6) * Math.PI * 2 + bobPhase * 2,
      radius: 0.3 + Math.sin(bobPhase * 3 + i) * 0.1,
      height: (Math.random() - 0.5) * 0.4,
      size: 3 + Math.random() * 4,
      alpha: 0.4 + Math.random() * 0.3,
    });
  }

  return {
    boxes,
    collision: { radius: 0.3, height: 0.6 },
    particles,
    particleSpawn: { x, y: y + bobY, z },
  };
}

// --- SPARKLE PARTICLES (on pickup) ---
function createSparkleParticles(x, y, z, color, count) {
  const particles = [];
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 2 + Math.random() * 4;
    const life = 0.4 + Math.random() * 0.4;
    particles.push({
      x, y, z,
      vx: Math.cos(angle) * speed,
      vy: 2 + Math.random() * 3,
      vz: Math.sin(angle) * speed,
      size: 3 + Math.random() * 5,
      color: `rgb(${color[0]},${color[1]},${color[2]})`,
      life,
      maxLife: life,
      gravity: -10,
    });
  }
  return particles;
}

export function updateSparkleParticles(particles, dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    p.vy += p.gravity * dt;
    p.life -= dt;
    if (p.life <= 0) {
      particles.splice(i, 1);
    }
  }
}

// Build box vertices with rotation around Y axis
function buildBoxVerticesRotated(x, y, z, w, h, d, rotY) {
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const hw = w * 0.5, hh = h * 0.5, hd = d * 0.5;

  const localVerts = [
    { x: -hw, y: -hh, z: -hd },
    { x: hw, y: -hh, z: -hd },
    { x: hw, y: hh, z: -hd },
    { x: -hw, y: hh, z: -hd },
    { x: -hw, y: -hh, z: hd },
    { x: hw, y: -hh, z: hd },
    { x: hw, y: hh, z: hd },
    { x: -hw, y: hh, z: hd },
  ];

  return localVerts.map(v => ({
    x: x + v.x * cos - v.z * sin,
    y: y + v.y,
    z: z + v.x * sin + v.z * cos,
  }));
}

function buildBoxVertices(x, y, z, w, h, d) {
  return buildBoxVerticesRotated(x, y, z, w, h, d, 0);
}

// Factory: returns pickup builder for a given type
export function createPickupBuilder(type) {
  switch (type) {
    case PICKUP_TYPE.CORN:
      return buildCorn;
    case PICKUP_TYPE.FEATHER:
      return buildFeather;
    default:
      return buildCorn;
  }
}

// Build all geometry for a pickup instance
export function buildPickupGeometry(pickup, projector) {
  const builder = createPickupBuilder(pickup.type);
  const bobPhase = pickup.bobPhase || 0;
  const rotation = pickup.rotation || 0;
  return builder(pickup.x, 0, pickup.z, projector, bobPhase, rotation);
}

// Collision check: turkey vs pickup
export function checkPickupCollision(turkey, pickup) {
  const { x: tx, y: ty, z: tz, radius: tr } = turkey;
  const { x: px, z: pz, collision } = pickup;

  const dx = tx - px;
  const dz = tz - pz;
  const distXZ = Math.sqrt(dx * dx + dz * dz);

  if (distXZ > tr + collision.radius) return false;

  // Vertical check (pickups float above ground)
  const pickupBottom = 0.3;
  const pickupTop = pickupBottom + collision.height;
  const turkeyBottom = ty - (ty < 0.1 ? 0.35 : 0.8);
  const turkeyTop = turkeyBottom + (ty < 0.1 ? 0.7 : 1.6);

  if (turkeyBottom >= pickupTop || turkeyTop <= pickupBottom) return false;

  return true;
}

// Create sparkle burst for corn pickup
export function createCornSparkles(x, y, z) {
  return createSparkleParticles(x, y + 0.5, z, PALETTE_RGB.pickup.sparkle, 8);
}

// Create sparkle burst for feather pickup (more, gold)
export function createFeatherSparkles(x, y, z) {
  return createSparkleParticles(x, y + 0.5, z, PALETTE_RGB.pickup.featherGlow, 15);
}