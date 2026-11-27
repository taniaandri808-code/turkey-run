// Obstacle models: 5 types as shaded 3D composites, duckable flags, collision bounds

import { OBSTACLE_TYPE } from './world.js';
import { LANE_WIDTH, PALETTE_RGB } from './config.js';

// Obstacle geometry builders — each returns { boxes: [], collision: { radius, height, depth, duckable } }
// Projector function signature: project(x, y, z) -> { x, y, scale } (screen space)

// --- HAY BALE ---
function buildHayBale(x, y, z, projector) {
  const boxes = [];
  const color = PALETTE_RGB.obstacle.hay;
  const colorDark = PALETTE_RGB.obstacle.hayDark;
  const w = 0.6, h = 0.5, d = 0.6;

  // Main body
  boxes.push({
    vertices: buildBoxVertices(x, y + h, z, w, h, d),
    color: `rgb(${color[0]},${color[1]},${color[2]})`,
    colorDark: `rgb(${colorDark[0]},${colorDark[1]},${colorDark[2]})`,
  });

  // Cross-hatch texture lines (as thin boxes)
  for (let i = -1; i <= 1; i++) {
    boxes.push({
      vertices: buildBoxVertices(x + i * 0.3, y + h + 0.02, z, 0.02, 0.02, d + 0.05),
      color: `rgb(${colorDark[0]},${colorDark[1]},${colorDark[2]})`,
      colorDark: `rgb(${colorDark[0]},${colorDark[1]},${colorDark[2]})`,
    });
    boxes.push({
      vertices: buildBoxVertices(x, y + h + 0.02, z + i * 0.3, w + 0.05, 0.02, 0.02),
      color: `rgb(${colorDark[0]},${colorDark[1]},${colorDark[2]})`,
      colorDark: `rgb(${colorDark[0]},${colorDark[1]},${colorDark[2]})`,
    });
  }

  return {
    boxes,
    collision: { radius: 0.65, height: 1.0, depth: 0.65, duckable: false },
  };
}

// --- WOODEN FENCE ---
function buildFence(x, y, z, projector) {
  const boxes = [];
  const color = PALETTE_RGB.obstacle.fence;
  const colorDark = PALETTE_RGB.obstacle.fenceDark;
  const postW = 0.08, postH = 0.7, postD = 0.08;
  const railW = 1.2, railH = 0.06, railD = 0.08;
  const railY = [0.3, 0.65];

  // Posts (3 posts)
  for (let i = -1; i <= 1; i++) {
    const px = x + i * railW * 0.5;
    boxes.push({
      vertices: buildBoxVertices(px, y + postH * 0.5, z, postW, postH, postD),
      color: `rgb(${color[0]},${color[1]},${color[2]})`,
      colorDark: `rgb(${colorDark[0]},${colorDark[1]},${colorDark[2]})`,
    });
  }

  // Rails (2 horizontal rails)
  for (const ry of railY) {
    boxes.push({
      vertices: buildBoxVertices(x, y + ry, z, railW, railH, railD),
      color: `rgb(${color[0]},${color[1]},${color[2]})`,
      colorDark: `rgb(${colorDark[0]},${colorDark[1]},${colorDark[2]})`,
    });
  }

  return {
    boxes,
    collision: { radius: 1.3, height: 1.4, depth: 0.2, duckable: false },
  };
}

// --- ROOSTER PEN (full block, tall wire mesh) ---
function buildPen(x, y, z, projector) {
  const boxes = [];
  const color = PALETTE_RGB.obstacle.pen;
  const colorDark = PALETTE_RGB.obstacle.penDark;
  const w = 1.0, h = 2.0, d = 1.5;
  const postW = 0.06, postH = h;
  const wireW = w, wireH = 0.03, wireD = d;

  // 4 corner posts
  for (let ix = -1; ix <= 1; ix += 2) {
    for (let iz = -1; iz <= 1; iz += 2) {
      boxes.push({
        vertices: buildBoxVertices(x + ix * w * 0.5, y + postH * 0.5, z + iz * d * 0.5, postW, postH, postW),
        color: `rgb(${color[0]},${color[1]},${color[2]})`,
        colorDark: `rgb(${colorDark[0]},${colorDark[1]},${colorDark[2]})`,
      });
    }
  }

  // Horizontal wires (mesh)
  for (let i = 0; i <= 8; i++) {
    const wy = y + (i / 8) * h;
    // Front/back wires
    boxes.push({
      vertices: buildBoxVertices(x, wy, z + d * 0.5 + 0.02, wireW, wireH, wireH),
      color: `rgb(${colorDark[0]},${colorDark[1]},${colorDark[2]})`,
      colorDark: `rgb(${colorDark[0]},${colorDark[1]},${colorDark[2]})`,
    });
    boxes.push({
      vertices: buildBoxVertices(x, wy, z - d * 0.5 - 0.02, wireW, wireH, wireH),
      color: `rgb(${colorDark[0]},${colorDark[1]},${colorDark[2]})`,
      colorDark: `rgb(${colorDark[0]},${colorDark[1]},${colorDark[2]})`,
    });
    // Side wires
    boxes.push({
      vertices: buildBoxVertices(x + w * 0.5 + 0.02, wy, z, wireH, wireH, wireD),
      color: `rgb(${colorDark[0]},${colorDark[1]},${colorDark[2]})`,
      colorDark: `rgb(${colorDark[0]},${colorDark[1]},${colorDark[2]})`,
    });
    boxes.push({
      vertices: buildBoxVertices(x - w * 0.5 - 0.02, wy, z, wireH, wireH, wireD),
      color: `rgb(${colorDark[0]},${colorDark[1]},${colorDark[2]})`,
      colorDark: `rgb(${colorDark[0]},${colorDark[1]},${colorDark[2]})`,
    });
  }

  // Roof
  boxes.push({
    vertices: buildBoxVertices(x, y + h + 0.1, z, w + 0.2, 0.1, d + 0.2),
    color: `rgb(${color[0]},${color[1]},${color[2]})`,
    colorDark: `rgb(${colorDark[0]},${colorDark[1]},${colorDark[2]})`,
  });

  return {
    boxes,
    collision: { radius: 1.1, height: 2.1, depth: 1.6, duckable: false },
  };
}

// --- SLAMMING OVEN (jump over, door slams) ---
function buildOven(x, y, z, projector, animPhase) {
  const boxes = [];
  const color = PALETTE_RGB.obstacle.oven;
  const colorDark = PALETTE_RGB.obstacle.ovenDark;
  const doorColor = PALETTE_RGB.obstacle.ovenDoor;
  const w = 0.9, h = 0.8, d = 0.75;
  const bodyH = 1.6;

  // Oven body
  boxes.push({
    vertices: buildBoxVertices(x, y + bodyH * 0.5, z, w, bodyH, d),
    color: `rgb(${color[0]},${color[1]},${color[2]})`,
    colorDark: `rgb(${colorDark[0]},${colorDark[1]},${colorDark[2]})`,
  });

  // Chimney
  boxes.push({
    vertices: buildBoxVertices(x + 0.4, y + bodyH + 0.25, z - 0.2, 0.15, 0.5, 0.15),
    color: `rgb(${colorDark[0]},${colorDark[1]},${colorDark[2]})`,
    colorDark: `rgb(${colorDark[0]},${colorDark[1]},${colorDark[2]})`,
  });

  // Door (animated - slams open/shut)
  const doorAngle = Math.sin(animPhase * 4) * 0.8; // -0.8 to 0.8 rad
  const doorW = 0.5, doorH = 1.2, doorD = 0.05;
  const doorX = x + w * 0.5 + doorD * 0.5 + Math.sin(doorAngle) * 0.3;
  const doorZ = z + Math.cos(doorAngle) * 0.3;

  boxes.push({
    vertices: buildBoxVertices(doorX, y + doorH * 0.5, doorZ, doorD, doorH, doorW * Math.cos(doorAngle)),
    color: `rgb(${doorColor[0]},${doorColor[1]},${doorColor[2]})`,
    colorDark: `rgb(${doorColor[0]},${doorColor[1]},${doorColor[2]})`,
  });

  // Door handle
  boxes.push({
    vertices: buildBoxVertices(doorX + Math.sign(doorAngle) * 0.03, y + 0.3, doorZ, 0.02, 0.1, 0.02),
    color: `rgb(${colorDark[0]},${colorDark[1]},${colorDark[2]})`,
    colorDark: `rgb(${colorDark[0]},${colorDark[1]},${colorDark[2]})`,
  });

  return {
    boxes,
    collision: { radius: 0.95, height: 1.6, depth: 0.8, duckable: false },
  };
}

// --- SWINGING CARVING KNIFE (swings across 2 lanes, duckable) ---
function buildKnife(x, y, z, projector, swingOffset) {
  const boxes = [];
  const color = PALETTE_RGB.obstacle.knife;
  const edgeColor = PALETTE_RGB.obstacle.knifeEdge;
  const bladeL = 1.4, bladeW = 0.02, bladeH = 0.15;
  const handleL = 0.3, handleW = 0.04, handleH = 0.08;

  // Blade (rotated by swingOffset horizontally)
  const cos = Math.cos(swingOffset);
  const sin = Math.sin(swingOffset);

  // Blade as thin box, rotated
  // We'll approximate with a few boxes for the rotated blade
  const segments = 4;
  for (let i = 0; i < segments; i++) {
    const t = (i + 0.5) / segments;
    const lx = t * bladeL * cos;
    const lz = t * bladeL * sin;
    boxes.push({
      vertices: buildBoxVertices(x + lx, y + bladeH * 0.5, z + lz, bladeW, bladeH, bladeL / segments * 1.1),
      color: `rgb(${color[0]},${color[1]},${color[2]})`,
      colorDark: `rgb(${edgeColor[0]},${edgeColor[1]},${edgeColor[2]})`,
    });
  }

  // Handle
  boxes.push({
    vertices: buildBoxVertices(x, y + handleH * 0.5, z, handleW, handleH, handleL),
    color: `rgb(${color[0]},${color[1]},${color[2]})`,
    colorDark: `rgb(${colorDark[0]},${colorDark[1]},${colorDark[2]})`,
  });

  // Guard
  boxes.push({
    vertices: buildBoxVertices(x, y + handleH + 0.02, z + handleL * 0.5, 0.12, 0.04, 0.04),
    color: `rgb(${colorDark[0]},${colorDark[1]},${colorDark[2]})`,
    colorDark: `rgb(${colorDark[0]},${colorDark[1]},${colorDark[2]})`,
  });

  return {
    boxes,
    collision: { radius: 1.4, height: 0.2, depth: 0.1, duckable: true },
  };
}

// Build 8 vertices of a box centered at (x,y,z) with half-extents (w,h,d)
function buildBoxVertices(x, y, z, w, h, d) {
  return [
    { x: x - w, y: y - h, z: z - d },
    { x: x + w, y: y - h, z: z - d },
    { x: x + w, y: y + h, z: z - d },
    { x: x - w, y: y + h, z: z - d },
    { x: x - w, y: y - h, z: z + d },
    { x: x + w, y: y - h, z: z + d },
    { x: x + w, y: y + h, z: z + d },
    { x: x - w, y: y + h, z: z + d },
  ];
}

// Factory: returns obstacle builder for a given type
export function createObstacleBuilder(type) {
  switch (type) {
    case OBSTACLE_TYPE.HAY:
      return buildHayBale;
    case OBSTACLE_TYPE.FENCE:
      return buildFence;
    case OBSTACLE_TYPE.PEN:
      return buildPen;
    case OBSTACLE_TYPE.OVEN:
      return buildOven;
    case OBSTACLE_TYPE.KNIFE:
      return buildKnife;
    default:
      return buildHayBale;
  }
}

// Build all geometry for an obstacle instance
export function buildObstacleGeometry(obstacle, projector) {
  const builder = createObstacleBuilder(obstacle.type);
  const animPhase = obstacle.knifePhase || 0;
  const swingOffset = obstacle.swingOffset || 0;
  return builder(obstacle.x, 0, obstacle.z, projector, animPhase, swingOffset);
}

// Collision check: turkey vs obstacle
export function checkObstacleCollision(turkey, obstacle) {
  const { x: tx, y: ty, z: tz, radius: tr, height: th, duckHeight: tdh } = turkey;
  const { x: ox, z: oz, collision } = obstacle;

  const dx = tx - ox;
  const dz = tz - oz;
  const distXZ = Math.sqrt(dx * dx + dz * dz);

  // Broad phase: quick radius check
  if (distXZ > tr + collision.radius) return false;

  // Narrow phase: AABB check
  const turkeyHeight = ty < 0.1 ? tdh : th;
  const turkeyBottom = ty < 0.1 ? ty : ty - th * 0.5;
  const turkeyTop = turkeyBottom + turkeyHeight;

  const obsBottom = 0;
  const obsTop = collision.height;

  // Check vertical overlap
  if (turkeyBottom >= obsTop || turkeyTop <= obsBottom) {
    // If duckable and turkey is ducked, allow pass
    if (collision.duckable && ty < 0.1) return false;
    return false;
  }

  // Check horizontal overlap (depth)
  const halfDepth = collision.depth * 0.5;
  if (Math.abs(dz) > halfDepth + tr) return false;

  // If duckable and turkey is ducked, no collision
  if (collision.duckable && ty < 0.1) return false;

  return true;
}