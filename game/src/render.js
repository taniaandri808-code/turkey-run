/**
 * STAGE 3a: Visual Core — render.js
 *
 * Perspective projector (focal = width * 0.92, camY = 2.8 above all geometry).
 * Ground: projected low-poly mesh quads drawn far-to-near with per-face sun shading
 *         + warm fog (FOG rgb 232,163,92), stroke each quad with its own fillStyle
 *         lineWidth 0.8 to close hairline gaps.
 * Ground palette shifts per stage (farmyard orange-brown / harvest green / kitchen brick).
 * Turkey geometry drawn from turkey.js exports.
 * Dust puffs, screen shake, vignette effects.
 * Exports projector factory for obstacles/farmer/pickups to use.
 * try/catch per object, Math.round for all RGB values.
 */

import {
  LANES,
  LANE_WIDTH,
  TRACK_WIDTH,
  PALETTE_RGB,
  FOCAL_MULT,
  CAM_Y,
  CAM_Z,
  HORIZON_MULT,
  ROWS,
  FAR_Z,
  NEAR_Z,
  SHAKE_DURATION,
  SHAKE_MAGNITUDE,
  MAX_DUST_PUFFS,
} from './config.js';
import { createTurkey, buildBoxGeometry, buildShieldGeometry } from './turkey.js';
import { drawSky } from './sky.js';
import { buildObstacleGeometry } from './obstacles.js';
import { buildPickupGeometry } from './pickups.js';
import { buildFarmerGeometry } from './farmer.js';

// Deterministic 0..1 hash for world-anchored texture variation
function hash01(n) {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Creates a perspective projector for 3D -> 2D screen projection.
 * Camera at (0, CAM_Y, 0) looking down +Z.
 * focal = canvasWidth * FOCAL_MULT (0.92)
 * Returns projection functions and constants for other modules to use.
 */
export function createProjector(canvasWidth, canvasHeight) {
  const focal = canvasWidth * FOCAL_MULT;
  const camY = CAM_Y;
  const horizonY = canvasHeight * HORIZON_MULT;

  // Project world point (x, y, z) to screen (sx, sy, scale)
  // z > 0 is in front of camera
  function project(x, y, z) {
    const dz = z - CAM_Z;
    if (dz <= 0.001) return { x: canvasWidth / 2, y: -1000, scale: 0, visible: false };
    const scale = focal / dz;
    const sx = canvasWidth / 2 + x * scale;
    const sy = horizonY - (y - camY) * scale;
    return { x: sx, y: sy, scale, visible: dz > 0.5 && scale > 0.01 };
  }

  // Project a quad (4 vertices) to screen polygon
  function projectQuad(v0, v1, v2, v3) {
    return [
      project(v0.x, v0.y, v0.z),
      project(v1.x, v1.y, v1.z),
      project(v2.x, v2.y, v2.z),
      project(v3.x, v3.y, v3.z),
    ];
  }

  // Get screen Y for a given world Y, Z
  function getScreenY(worldY, worldZ) {
    return project(0, worldY, worldZ).y;
  }

  // Get scale at a given world Z
  function getScale(worldZ) {
    return focal / Math.max(0.001, worldZ);
  }

  return {
    focal,
    camY,
    horizonY,
    canvasWidth,
    canvasHeight,
    project,
    projectQuad,
    getScreenY,
    getScale,
  };
}

/**
 * Creates ground renderer with per-stage palette, sun shading, warm fog.
 * Draws quads far-to-near (painter's algorithm) with stroke to close gaps.
 */
export function createGroundRenderer(projector) {
  const { project, projectQuad, canvasWidth, canvasHeight, horizonY } = projector;

  // Sun direction for per-face shading (from upper right, slightly down/forward)
  const sunDir = { x: 0.6, y: -0.4, z: -0.7 };
  const sunLen = Math.hypot(sunDir.x, sunDir.y, sunDir.z);
  sunDir.x /= sunLen; sunDir.y /= sunLen; sunDir.z /= sunLen;

  // Warm fog color (rgb 232,163,92)
  const fogR = 232, fogG = 163, fogB = 92;

  // Precompute row Z positions (far to near), camera-space span relative to the player
  const rowZ = new Array(ROWS);
  for (let i = 0; i < ROWS; i++) {
    const t = i / (ROWS - 1);
    rowZ[i] = FAR_Z + (CAM_Z + NEAR_Z - CAM_Z - FAR_Z) * t;
  }

  const halfW = TRACK_WIDTH / 2;

  function lerpColor(c1, c2, t) {
    return [
      Math.round(c1[0] + (c2[0] - c1[0]) * t),
      Math.round(c1[1] + (c2[1] - c1[1]) * t),
      Math.round(c1[2] + (c2[2] - c1[2]) * t),
    ];
  }

  function rgbToCss(rgb) {
    return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
  }

  function applyFog(rgb, depth) {
    // depth: 0 (near) to 1 (far), non-linear for more realistic fog
    const f = Math.pow(depth, 0.7);
    return [
      Math.round(rgb[0] + (fogR - rgb[0]) * f),
      Math.round(rgb[1] + (fogG - rgb[1]) * f),
      Math.round(rgb[2] + (fogB - rgb[2]) * f),
    ];
  }

  function computeFaceNormal(v0, v1, v2) {
    const ux = v1.x - v0.x, uy = v1.y - v0.y, uz = v1.z - v0.z;
    const vx = v2.x - v0.x, vy = v2.y - v0.y, vz = v2.z - v0.z;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    return len > 0 ? { x: nx / len, y: ny / len, z: nz / len } : { x: 0, y: 1, z: 0 };
  }

  function drawGround(ctx, playerZ, stage) {
    // Get stage ground palette
    const gp = PALETTE_RGB.ground[stage] || PALETTE_RGB.ground[0];
    const baseColor = gp.base;
    const accentColor = gp.accent;
    const mix = gp.mix;

    // Lane divider X positions (world space)
    const laneDividers = [-LANE_WIDTH, 0, LANE_WIDTH]; // 3 lanes = 2 dividers at -1 and 1

    // Camera-anchored span: nearest row just in front of the camera so the
    // ground fills the bottom of the screen, farthest at the fog horizon.
    const nearDz = Math.max(4, (projector.camY * projector.focal) /
      Math.max(80, projector.canvasHeight * 0.995 - projector.horizonY));
    const zNearAbs = CAM_Z + nearDz;
    const zFarAbs = playerZ + FAR_Z;

    // Draw rows far to near (painter's algorithm)
    for (let i = ROWS - 1; i >= 0; i--) {
      const tA = i / (ROWS - 1);
      const tB = (i + 1) / (ROWS - 1);
      const z0 = zFarAbs - (zFarAbs - zNearAbs) * tA;
      const z1 = zFarAbs - (zFarAbs - zNearAbs) * tB;
      const dzA = Math.max(0.5, z0 - CAM_Z);
      // Half-width that covers the screen at this row's depth, plus margin
      const rowHalf = (projector.canvasWidth * 0.5 * dzA / projector.focal) * 1.3 + halfW;

      // World vertices of the quad (CCW from camera: far-left, far-right, near-right, near-left)
      const v0 = { x: -rowHalf, y: 0, z: z0 };
      const v1 = { x: rowHalf, y: 0, z: z0 };
      const v2 = { x: rowHalf, y: 0, z: z1 };
      const v3 = { x: -rowHalf, y: 0, z: z1 };

      // Project to screen
      const p0 = project(v0.x, v0.y, v0.z);
      const p1 = project(v1.x, v1.y, v1.z);
      const p2 = project(v2.x, v2.y, v2.z);
      const p3 = project(v3.x, v3.y, v3.z);

      // Skip if behind camera
      if (p0.scale <= 0 || p1.scale <= 0) continue;

      // Face normal for ground (pointing up)
      const normal = { x: 0, y: 1, z: 0 };
      const sunDot = Math.max(0, normal.x * sunDir.x + normal.y * sunDir.y + normal.z * sunDir.z);
      const shade = 0.5 + 0.5 * sunDot; // 0.5 to 1.0

      // Base color with accent mix (alternating rows for subtle variation - checker pattern)
      const rowMix = (i % 2 === 0) ? mix : mix * 0.5;
      let color = lerpColor(baseColor, accentColor, rowMix);

      // Apply sun shading
      color = [
        Math.round(color[0] * shade),
        Math.round(color[1] * shade),
        Math.round(color[2] * shade),
      ];

      // Fog based on row depth (far = more fog)
      const depth = i / (ROWS - 1);
      color = applyFog(color, depth);

      const fillStyle = rgbToCss(color);
      const strokeStyle = rgbToCss([
        Math.max(0, color[0] - 20),
        Math.max(0, color[1] - 20),
        Math.max(0, color[2] - 20),
      ]);

      try {
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.lineTo(p3.x, p3.y);
        ctx.closePath();
        ctx.fillStyle = fillStyle;
        ctx.fill();
        ctx.lineWidth = 0.8;
        ctx.strokeStyle = strokeStyle;
        ctx.stroke();
      } catch (e) {
        // Silently skip bad draws
      }

      // Draw lane divider lines on this row (subtle darker strokes on alternating rows)
      if (i % 2 === 0) { // Only draw on alternating rows for performance
        const dividerColor = [
          Math.max(0, color[0] - 40),
          Math.max(0, color[1] - 40),
          Math.max(0, color[2] - 40),
        ];
        const dividerStroke = rgbToCss(dividerColor);

        for (const dividerX of laneDividers) {
          if (dividerX === -halfW || dividerX === halfW) continue; // Skip outer edges

          // Project divider points at this row's Z
          const pd0 = project(dividerX, 0, z0);
          const pd1 = project(dividerX, 0, z1);

          if (pd0.scale > 0 && pd1.scale > 0) {
            try {
              ctx.beginPath();
              ctx.moveTo(pd0.x, pd0.y);
              ctx.lineTo(pd1.x, pd1.y);
              ctx.lineWidth = 0.5;
              ctx.strokeStyle = dividerStroke;
              ctx.globalAlpha = 0.4;
              ctx.stroke();
              ctx.globalAlpha = 1.0;
            } catch (e) {}
          }
        }
      }
    }

    // Scrolling ground patches: world-anchored quads every CELL units of z,
    // hash-varied size/position/color so the field reads textured, not flat.
    const CELL = 90;
    const baseCell = Math.floor(playerZ / CELL);
    for (let cell = baseCell; cell < baseCell + 26; cell++) {
      const h1 = hash01(cell * 7919 + stage * 131);
      const h2 = hash01(cell * 104729 + 17);
      const h3 = hash01(cell * 1299709 + 43);
      if (h1 > 0.62) continue; // leave some cells empty
      const patchZ = (cell + h2) * CELL;
      const patchX = (h3 - 0.5) * TRACK_WIDTH * 3.4;
      const pw = 14 + h1 * 34;
      const pd = 14 + h2 * 34;
      const green = h3 > 0.45 ? accentColor : baseColor;
      const tint = lerpColor(green, baseColor, 0.1 + h2 * 0.2);
      let pc = applyFog([
        Math.round(tint[0] * shade),
        Math.round(tint[1] * shade),
        Math.round(tint[2] * shade),
      ], Math.max(0, Math.min(1, (patchZ - CAM_Z) / FAR_Z)));
      const q0 = project(patchX - pw, 0, patchZ);
      const q1 = project(patchX + pw, 0, patchZ);
      const q2 = project(patchX + pw * 0.8, 0, patchZ - pd);
      const q3 = project(patchX - pw * 0.8, 0, patchZ - pd);
      if (q0.scale <= 0 || q1.scale <= 0) continue;
      try {
        ctx.beginPath();
        ctx.moveTo(q0.x, q0.y);
        ctx.lineTo(q1.x, q1.y);
        ctx.lineTo(q2.x, q2.y);
        ctx.lineTo(q3.x, q3.y);
        ctx.closePath();
        ctx.fillStyle = rgbToCss(pc);
        ctx.globalAlpha = 0.75;
        ctx.fill();
        ctx.globalAlpha = 1.0;
      } catch (e) {}
    }
  }

  return { drawGround };
}

/**
 * Creates turkey renderer using geometry from turkey.js
 */
export function createTurkeyRenderer(projector) {
  const { project } = projector;

  function rgbToCss(rgb) {
    return `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
  }

  function drawTurkey(ctx, turkey) {
    const state = turkey.getGeometryState();
    const parts = turkey.getBodyParts();
    // Draw the turkey closer to the camera than its logical z so it reads big
    state.z = CAM_Z + 12;
    const boxes = buildBoxGeometry(parts, state);
    // Global painter's order: far parts first (tail behind body)
    boxes.sort((a, b) => ((b.center ? b.center.z : 0) - (a.center ? a.center.z : 0)));

    for (const box of boxes) {
      const { faces, color, colorDark, part } = box;

      // Project all vertices for this box
      const { x, y, z, runPhase, wingPhase, isDucking } = state;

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
      } else if (part.isFoot) {
        const legPhase = runPhase + (part.side === -1 ? Math.PI : 0);
        const swing = Math.sin(legPhase) * 0.3;
        const lift = Math.max(0, Math.sin(legPhase)) * 0.2;
        px += swing * 0.3;
        py += lift - 0.05;
      } else if (part.isWing) {
        const flap = Math.sin(wingPhase) * 0.5;
        px += part.side * (0.1 + flap * 0.3);
        py += Math.abs(flap) * 0.1;
      }

      if (isDucking && !part.isLeg && !part.isFoot) {
        py -= 0.4;
      }

      const w = part.w * 0.5;
      const h = part.h * 0.5;
      const d = part.d * 0.5;

      // 8 vertices of the box
      const v = [
        { x: px - w, y: py - h, z: pz - d }, // 0
        { x: px + w, y: py - h, z: pz - d }, // 1
        { x: px + w, y: py + h, z: pz - d }, // 2
        { x: px - w, y: py + h, z: pz - d }, // 3
        { x: px - w, y: py - h, z: pz + d }, // 4
        { x: px + w, y: py - h, z: pz + d }, // 5
        { x: px + w, y: py + h, z: pz + d }, // 6
        { x: px - w, y: py + h, z: pz + d }, // 7
      ];

      // Project all vertices
      const pv = v.map(vtx => project(vtx.x, vtx.y, vtx.z));

      // Faces with vertex indices and normals
      const faceDefs = [
        { indices: [4, 5, 6, 7], normal: { x: 0, y: 0, z: 1 } },   // Front
        { indices: [1, 0, 3, 2], normal: { x: 0, y: 0, z: -1 } },  // Back
        { indices: [3, 7, 6, 2], normal: { x: 0, y: 1, z: 0 } },   // Top
        { indices: [0, 4, 5, 1], normal: { x: 0, y: -1, z: 0 } },  // Bottom
        { indices: [5, 4, 7, 6], normal: { x: 1, y: 0, z: 0 } },   // Right
        { indices: [0, 1, 2, 3], normal: { x: -1, y: 0, z: 0 } },  // Left
      ];

      // Convert to screen-space faces
      const screenFaces = faceDefs.map(face => ({
        vertices: face.indices.map(idx => pv[idx]),
        normal: face.normal,
      }));

      // Sort by average Z (far to near)
      screenFaces.sort((a, b) => {
        const az = a.vertices.reduce((s, v) => s + v.z, 0) / 4;
        const bz = b.vertices.reduce((s, v) => s + v.z, 0) / 4;
        return bz - az;
      });

      const baseColor = rgbToCss(PALETTE_RGB.turkey[part.color] || [212, 165, 122]);
      const darkColor = rgbToCss(PALETTE_RGB.turkey[part.color + 'Dark'] || PALETTE_RGB.turkey[part.color] || [184, 138, 90]);

      for (const face of screenFaces) {
        try {
          const verts = face.vertices;
          if (verts.length < 3) continue;
          // Skip if any vertex is behind camera
          if (verts.some(v => v.scale <= 0)) continue;

          ctx.beginPath();
          ctx.moveTo(verts[0].x, verts[0].y);
          for (let i = 1; i < verts.length; i++) {
            ctx.lineTo(verts[i].x, verts[i].y);
          }
          ctx.closePath();

          const isTop = face.normal.y > 0.5;
          ctx.fillStyle = isTop ? baseColor : darkColor;
          ctx.fill();
          ctx.lineWidth = 0.8;
          ctx.strokeStyle = darkColor;
          ctx.stroke();
        } catch (e) {
          // Skip bad face
        }
      }
    }

    // Shield glow particles
    if (state.shieldTime > 0) {
      const shieldQuads = buildShieldGeometry(state);
      for (const quad of shieldQuads) {
        const p = project(quad.center.x, quad.center.y, quad.center.z);
        if (p.scale <= 0) continue;

        const size = quad.size * p.scale;
        const alpha = quad.alpha;
        const r = PALETTE_RGB.turkey.shield[0];
        const g = PALETTE_RGB.turkey.shield[1];
        const b = PALETTE_RGB.turkey.shield[2];

        try {
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.fillStyle = `rgba(${r},${g},${b},${alpha})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, size, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } catch (e) {}
      }
    }
  }

  return { drawTurkey };
}

/**
 * Dust puff particles (kicked up when running)
 */
export function createDustRenderer(projector) {
  const { project } = projector;
  const dustPuffs = [];

  function spawnDust(x, z, count = 3) {
    for (let i = 0; i < count; i++) {
      dustPuffs.push({
        x: x + (Math.random() - 0.5) * 0.5,
        y: 0.1,
        z: z + (Math.random() - 0.5) * 0.5,
        life: 0.4 + Math.random() * 0.3,
        maxLife: 0.4 + Math.random() * 0.3,
        size: 0.15 + Math.random() * 0.1,
        vy: 0.5 + Math.random() * 1.0,
        vx: (Math.random() - 0.5) * 0.5,
        vz: (Math.random() - 0.5) * 0.5,
      });
    }
  }

  function update(dt, turkeyX, turkeyZ, isGrounded) {
    // Spawn new dust when running on ground
    if (isGrounded && Math.random() < 0.3) {
      spawnDust(turkeyX, turkeyZ, 1);
    }

    // Update existing
    for (let i = dustPuffs.length - 1; i >= 0; i--) {
      const p = dustPuffs[i];
      p.life -= dt;
      p.y += p.vy * dt;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.vy -= 2.0 * dt; // gravity
      if (p.life <= 0) {
        dustPuffs.splice(i, 1);
      }
    }

    // Cap count
    while (dustPuffs.length > MAX_DUST_PUFFS) {
      dustPuffs.shift();
    }
  }

  function draw(ctx) {
    for (const p of dustPuffs) {
      const proj = project(p.x, p.y, p.z);
      if (proj.scale <= 0) continue;

      const alpha = p.life / p.maxLife * 0.4;
      const size = p.size * proj.scale * (1 + (1 - p.life / p.maxLife));

      try {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = `rgba(200,180,150,${alpha})`;
        ctx.beginPath();
        ctx.arc(proj.x, proj.y, size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } catch (e) {}
    }
  }

  return { update, draw, spawnDust };
}

/**
 * Screen shake effect
 */
export function createShakeRenderer() {
  let shakeTime = 0;
  let shakeIntensity = 0;

  function trigger(intensity = 1) {
    shakeTime = SHAKE_DURATION;
    shakeIntensity = intensity * SHAKE_MAGNITUDE;
  }

  function update(dt) {
    if (shakeTime > 0) {
      shakeTime -= dt;
    }
  }

  function getOffset() {
    if (shakeTime <= 0) return { x: 0, y: 0 };
    const t = shakeTime / SHAKE_DURATION;
    const mag = shakeIntensity * t;
    return {
      x: (Math.random() - 0.5) * 2 * mag,
      y: (Math.random() - 0.5) * 2 * mag,
    };
  }

  function apply(ctx) {
    const offset = getOffset();
    if (offset.x !== 0 || offset.y !== 0) {
      ctx.translate(offset.x, offset.y);
    }
    return offset;
  }

  function reset(ctx, offset) {
    if (offset.x !== 0 || offset.y !== 0) {
      ctx.translate(-offset.x, -offset.y);
    }
  }

  return { trigger, update, apply, reset };
}

/**
 * Vignette overlay (darkens edges)
 */
export function createVignetteRenderer(canvasWidth, canvasHeight) {
  let gradient = null;

  function draw(ctx) {
    if (!gradient) {
      const g = ctx.createRadialGradient(
        canvasWidth / 2, canvasHeight / 2, 0,
        canvasWidth / 2, canvasHeight / 2, Math.max(canvasWidth, canvasHeight) * 0.7
      );
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.6, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(29,15,8,0.45)');
      gradient = g;
    }

    try {
      ctx.save();
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, canvasWidth, canvasHeight);
      ctx.restore();
    } catch (e) {}
  }

  return { draw };
}

/**
 * Draw boxes with per-face shading (far-to-near painter's algorithm)
 * Used by obstacles, pickups, and farmer
 */
function drawBoxes(ctx, projector, boxes) {
  // Global painter's order: draw far boxes first so near parts overlap them
  boxes = boxes.slice().sort((a, b) => {
    const az = (a.center ? a.center.z : a.z || 0);
    const bz = (b.center ? b.center.z : b.z || 0);
    return bz - az;
  });
  const { project } = projector;

  for (const box of boxes) {
    const { vertices, color, colorDark, faces } = box;

    // Project all vertices
    const pv = vertices.map(vtx => project(vtx.x, vtx.y, vtx.z));

    // Skip if any vertex is behind camera
    if (pv.some(v => v.scale <= 0)) continue;

    // Use provided faces or generate standard box faces
    const faceDefs = faces || [
      { indices: [4, 5, 6, 7], normal: { x: 0, y: 0, z: 1 } },   // Front
      { indices: [1, 0, 3, 2], normal: { x: 0, y: 0, z: -1 } },  // Back
      { indices: [3, 7, 6, 2], normal: { x: 0, y: 1, z: 0 } },   // Top
      { indices: [0, 4, 5, 1], normal: { x: 0, y: -1, z: 0 } },  // Bottom
      { indices: [5, 4, 7, 6], normal: { x: 1, y: 0, z: 0 } },   // Right
      { indices: [0, 1, 2, 3], normal: { x: -1, y: 0, z: 0 } },  // Left
    ];

    // Convert to screen-space faces
    const screenFaces = faceDefs.map(face => ({
      vertices: face.indices.map(idx => pv[idx]),
      normal: face.normal,
    }));

    // Sort by average Z (far to near)
    screenFaces.sort((a, b) => {
      const az = a.vertices.reduce((s, v) => s + v.z, 0) / 4;
      const bz = b.vertices.reduce((s, v) => s + v.z, 0) / 4;
      return bz - az;
    });

    for (const face of screenFaces) {
      try {
        const verts = face.vertices;
        if (verts.length < 3) continue;
        if (verts.some(v => v.scale <= 0)) continue;

        ctx.beginPath();
        ctx.moveTo(verts[0].x, verts[0].y);
        for (let i = 1; i < verts.length; i++) {
          ctx.lineTo(verts[i].x, verts[i].y);
        }
        ctx.closePath();

        const isTop = face.normal.y > 0.5;
        ctx.fillStyle = isTop ? color : colorDark;
        ctx.fill();
        ctx.lineWidth = 0.8;
        ctx.strokeStyle = colorDark;
        ctx.stroke();
      } catch (e) {
        // Skip bad face
      }
    }
  }
}

// Screen state constants
export const SCREEN_TITLE = 0;
export const SCREEN_PLAYING = 1;
export const SCREEN_GAMEOVER = 2;

/**
 * Main render coordinator — combines all renderers
 */
export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const projector = createProjector(canvas.width, canvas.height);
  const ground = createGroundRenderer(projector);
  const turkey = createTurkeyRenderer(projector);
  const dust = createDustRenderer(projector);
  const shake = createShakeRenderer();
  const vignette = createVignetteRenderer(canvas.width, canvas.height);

  let turkeyInstance = null;

  function setTurkey(t) {
    turkeyInstance = t;
  }

  // Low-level render (for direct use)
  function renderLowLevel(dt, distance, stage, turkeyState, isGrounded) {
    const { width, height } = canvas;

    // Clear
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // Apply screen shake
    const shakeOffset = shake.apply(ctx);

    // Ground
    ground.drawGround(ctx, distance, stage);

    // Dust puffs
    if (turkeyInstance) {
      dust.update(dt, turkeyState.x, turkeyState.z, isGrounded);
      dust.draw(ctx);
    }

    // Turkey
    if (turkeyInstance) {
      turkey.drawTurkey(ctx, turkeyInstance);
    }

    // Reset shake transform
    shake.reset(ctx, shakeOffset);

    // Vignette
    vignette.draw(ctx);
  }

  // High-level render frame from frameData (for main.js)
  function render(frameData) {
    const { width, height } = canvas;

    // Clear
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // Apply screen shake
    const shakeOffset = shake.apply(ctx);

    // Sky (background) - draw FIRST
    if (frameData.turkey && frameData.turkey.state) {
      try {
        drawSky(ctx, projector, frameData.turkey.state.x, frameData.skyState);
      } catch (_) { /* keep the frame alive */ }
    }

    // Ground
    if (frameData.world && frameData.turkey && frameData.turkey.state) {
      try {
        ground.drawGround(ctx, frameData.turkey.state.z, frameData.world.currentStage);
      } catch (_) { /* keep the frame alive */ }
    }

    // Dust puffs
    if (turkeyInstance && frameData.turkey && frameData.turkey.state) {
      const tState = frameData.turkey.state;
      dust.update(1/60, tState.x, tState.z, !tState.isJumping && !tState.isDucking);
      dust.draw(ctx);
    }

    // Farmer (draw BEFORE turkey so it's behind). Rendered at a fixed chase
    // distance from the camera so it reads as "right behind you" without
    // ever filling the screen.
    if (frameData.farmer && frameData.farmer.state) {
      const fState = frameData.farmer.state;
      const fParts = frameData.farmer.parts;
      try {
        const drawState = Object.assign({}, fState, { z: CAM_Z + 18, x: fState.x - 1.0 });
        const farmerBoxes = buildFarmerGeometry(fParts, drawState);
        drawBoxes(ctx, projector, farmerBoxes);
      } catch (e) {
        // Silently skip bad farmer draw
      }
    }

    // Obstacles (far to near order)
    if (frameData.world && frameData.world.obstacles) {
      const obstacles = frameData.world.obstacles.filter(o => o.active);
      // Sort by Z descending (far to near)
      obstacles.sort((a, b) => b.z - a.z);
      for (const obs of obstacles) {
        try {
          const geom = buildObstacleGeometry(obs, projector);
          drawBoxes(ctx, projector, geom.boxes);
        } catch (e) {
          // Silently skip bad obstacle
        }
      }
    }

    // Pickups
    if (frameData.world && frameData.world.pickups) {
      const pickups = frameData.world.pickups.filter(p => p.active);
      // Sort by Z descending (far to near)
      pickups.sort((a, b) => b.z - a.z);
      for (const pup of pickups) {
        try {
          const geom = buildPickupGeometry(pup, projector);
          drawBoxes(ctx, projector, geom.boxes);
        } catch (e) {
          // Silently skip bad pickup
        }
      }
    }

    // Turkey
    if (turkeyInstance && frameData.turkey) {
      turkey.drawTurkey(ctx, turkeyInstance);
    }

    // Exhaust particles
    if (frameData.exhaustParticles) {
      for (const p of frameData.exhaustParticles) {
        const proj = projector.project(p.x, p.y, p.z);
        if (proj.scale <= 0) continue;
        try {
          ctx.save();
          ctx.globalAlpha = p.alpha;
          ctx.fillStyle = `rgb(${p.color[0]},${p.color[1]},${p.color[2]})`;
          ctx.beginPath();
          ctx.arc(proj.x, proj.y, p.size * proj.scale, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } catch (e) {}
      }
    }

    // Sparkle particles
    if (frameData.sparkleParticles) {
      for (let i = frameData.sparkleParticles.length - 1; i >= 0; i--) {
        const p = frameData.sparkleParticles[i];
        const proj = projector.project(p.x, p.y, p.z);
        if (proj.scale <= 0) continue;
        const alpha = p.life / p.maxLife;
        try {
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(proj.x, proj.y, p.size * proj.scale, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } catch (e) {}
      }
    }

    // Reset shake transform
    shake.reset(ctx, shakeOffset);

    // Vignette
    vignette.draw(ctx);

    // Screen overlays (title, game over) - draw last
    if (frameData.hud) {
      const screen = frameData.state;
      if (screen === SCREEN_TITLE && frameData.hud.drawTitleOverlay) {
        frameData.hud.drawTitleOverlay(ctx, frameData.hud);
      } else if (screen === SCREEN_GAMEOVER && frameData.hud.drawGameOverOverlay) {
        frameData.hud.drawGameOverOverlay(ctx, frameData.hud);
      }
    }
  }

  function triggerShake(intensity) {
    shake.trigger(intensity);
  }

  function update(dt, worldSpeed, turkeyX) {
    shake.update(dt);
    // Could update other time-based effects here
  }

  function addDustPuff(x, z) {
    dust.spawnDust(x, z, 3);
  }

  return {
    projector,
    render,
    renderLowLevel,
    triggerShake,
    update,
    addDustPuff,
    setTurkey,
    ground,
    turkey,
    dust,
    shake,
    vignette,
  };
}

// Export projector factory for other modules (obstacles, farmer, pickups)
