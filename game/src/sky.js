// Sky rendering: dusk-gold gradient, sun with halo, parallax hills, drifting clouds, falling leaves

import {
  PALETTE_RGB,
  FOCAL_MULT,
  CAM_Y,
  HORIZON_MULT,
  ROWS,
  FAR_Z,
  NEAR_Z,
  MAX_LEAVES,
} from './config.js';

export function createSky(random, canvasWidth, canvasHeight) {
  // Sun state
  const sunAngle = -0.3; // slightly above horizon, to the right
  const sunDistance = 1000;
  const sunRadius = 0.045 * canvasHeight; // screen-space radius

  // Cloud layers (3 layers for parallax)
  const cloudLayers = [
    { count: 5, speed: 0.02, yRange: [0.05, 0.25], scaleRange: [0.8, 1.4], alpha: 0.5 },
    { count: 7, speed: 0.035, yRange: [0.15, 0.35], scaleRange: [0.5, 1.0], alpha: 0.4 },
    { count: 4, speed: 0.05, yRange: [0.25, 0.45], scaleRange: [0.3, 0.7], alpha: 0.3 },
  ];

  const clouds = [];
  for (const layer of cloudLayers) {
    for (let i = 0; i < layer.count; i++) {
      clouds.push({
        x: random() * 2 - 1, // -1 to 1 (normalized screen)
        y: layer.yRange[0] + random() * (layer.yRange[1] - layer.yRange[0]),
        scale: layer.scaleRange[0] + random() * (layer.scaleRange[1] - layer.scaleRange[0]),
        speed: layer.speed * (0.8 + random() * 0.4),
        alpha: layer.alpha * (0.7 + random() * 0.3),
        puffs: 3 + Math.floor(random() * 3), // 3-5 puffs per cloud
        puffOffsets: Array.from({ length: 5 }, () => ({
          x: (random() - 0.5) * 0.6,
          y: (random() - 0.5) * 0.3,
          scale: 0.5 + random() * 0.5,
        })),
      });
    }
  }

  // Hill layers (3 layers, far to near) - lower peaks (~8% of height above horizon)
  const hillLayers = [
    { color: PALETTE_RGB.hill[0], speed: 0.005, heightMult: 0.08, yOffset: 0.02 },
    { color: PALETTE_RGB.hill[1], speed: 0.01, heightMult: 0.07, yOffset: 0.0 },
    { color: PALETTE_RGB.hill[2], speed: 0.02, heightMult: 0.06, yOffset: -0.02 },
  ];

  const hills = hillLayers.map(layer => ({
    color: layer.color,
    speed: layer.speed,
    heightMult: layer.heightMult,
    yOffset: layer.yOffset,
    phase0: random() * Math.PI * 2,
    phase1: random() * Math.PI * 2,
    parallaxOffset: 0,
  }));

  // Falling leaves
  const leaves = [];
  for (let i = 0; i < MAX_LEAVES; i++) {
    leaves.push(resetLeaf(random, canvasWidth, canvasHeight, true));
  }

  function resetLeaf(rnd, w, h, initial) {
    const x = initial ? (rnd() - 0.5) * 2 : rnd() > 0.5 ? -1.2 : 1.2;
    return {
      x: x * w,
      y: initial ? rnd() * h : -h * 0.2,
      z: 0.3 + rnd() * 0.7, // depth for parallax
      size: 8 + rnd() * 12,
      color: PALETTE_RGB.leaf[Math.floor(rnd() * PALETTE_RGB.leaf.length)],
      rotation: rnd() * Math.PI * 2,
      rotSpeed: (rnd() - 0.5) * 2,
      fallSpeed: 30 + rnd() * 50,
      swayAmp: 15 + rnd() * 25,
      swayFreq: 0.5 + rnd() * 1.5,
      swayPhase: rnd() * Math.PI * 2,
    };
  }

  function update(dt, worldSpeed, playerX) {
    // Update clouds (parallax based on player X)
    for (const cloud of clouds) {
      cloud.x -= cloud.speed * dt * (worldSpeed / 8);
      // Parallax drift with player
      cloud.x += -playerX * 0.001 * dt;
      // Wrap around
      if (cloud.x < -1.5) cloud.x = 1.5;
      if (cloud.x > 1.5) cloud.x = -1.5;
    }

    // Update hills (parallax)
    for (const hill of hills) {
      hill.parallaxOffset = -playerX * hill.speed * 2;
    }

    // Update leaves
    for (const leaf of leaves) {
      leaf.y += leaf.fallSpeed * dt;
      leaf.swayPhase += leaf.swayFreq * dt;
      leaf.x += Math.sin(leaf.swayPhase) * leaf.swayAmp * dt;
      leaf.rotation += leaf.rotSpeed * dt;

      // Reset when off screen
      if (leaf.y > canvasHeight * 1.2 || leaf.x < -canvasWidth * 0.7 || leaf.x > canvasWidth * 1.7) {
        Object.assign(leaf, resetLeaf(random, canvasWidth, canvasHeight, false));
      }
    }
  }

  // Build sky gradient stops — mapped across the VISIBLE sky region only (0..horizon),
  // linear spacing so the warm gold actually reaches the horizon line.
  function buildGradientStops(ctx, width, height, horizonY) {
    const gradient = ctx.createLinearGradient(0, 0, 0, horizonY);
    const stops = PALETTE_RGB.sky;
    for (let i = 0; i < stops.length; i++) {
      const t = i / (stops.length - 1);
      const rgb = stops[i];
      gradient.addColorStop(t, `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`);
    }
    return gradient;
  }

  // Sun position in screen space
  function getSunPosition(width, height) {
    const horizonY = height * HORIZON_MULT;
    const sunX = width * (0.5 + Math.sin(sunAngle) * 0.3);
    const sunY = horizonY - height * 0.25;
    return { x: sunX, y: sunY, radius: sunRadius };
  }

  return {
    update,
    getClouds: () => clouds,
    getHills: () => hills,
    getLeaves: () => leaves,
    getSunPosition,
    getSkyState: () => ({ hills, clouds, leaves }),
    buildGradientStops,
    // Constants for render
    horizonMult: HORIZON_MULT,
  };
}

// Helper to draw a cloud puff (called from render)
export function buildCloudPuffGeometry(centerX, centerY, puff, scale, alpha) {
  const { x, y, scale: puffScale } = puff;
  return {
    x: centerX + x * scale,
    y: centerY + y * scale,
    radius: 20 * puffScale * scale,
    alpha,
  };
}

// Helper to build hill polyline points — smooth summed-sine ridge line
export function buildHillGeometry(hill, width, height, horizonY, playerX) {
  const points = [];
  const baseY = horizonY + hill.yOffset * height;
  const amp = height * hill.heightMult;
  const N = 32;
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const x = u * width;
    const y = baseY - (0.5 + 0.5 * hillProfile(hill, u * 3.0 + hill.parallaxOffset * 40)) * amp;
    points.push({ x, y });
  }
  points.push({ x: width, y: height });
  points.push({ x: 0, y: height });
  return { points, color: hill.color };
}

// Build sky gradient stops (module level so drawSky can use it)
function buildGradientStops(ctx, width, height, horizonY) {
  const gradient = ctx.createLinearGradient(0, 0, 0, horizonY);
  const stops = PALETTE_RGB.sky;
  for (let i = 0; i < stops.length; i++) {
    const t = i / (stops.length - 1);
    const rgb = stops[i];
    gradient.addColorStop(t, `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`);
  }
  return gradient;
}

// Sun position in screen space (fixed golden-hour placement)
function getSunPosition(width, height) {
  const horizonY = height * HORIZON_MULT;
  return { x: width * 0.72, y: horizonY - height * 0.22, radius: Math.max(14, width * 0.03) };
}

// Deterministic smooth hill profile: y(x) in [-1,1] from two summed sines
function hillProfile(hill, u) {
  const a = Math.sin(u * 2.3 + hill.phase0) * 0.6 + Math.sin(u * 5.1 + hill.phase1) * 0.4;
  return a;
}

/**
 * Draw the full sky: gradient, sun, clouds, hills, leaves
 * @param {CanvasRenderingContext2D} ctx
 * @param {Object} projector - from createProjector
 * @param {number} playerX - player world X for parallax
 */
export function drawSky(ctx, projector, playerX, skyState) {
  const width = projector.canvasWidth;
  const height = projector.canvasHeight;
  const horizonY = projector.horizonY;

  // 1. Sky gradient across the visible sky region
  const gradient = buildGradientStops(ctx, width, height, horizonY);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, horizonY);

  // 2. Sun with warm halo
  const sun = getSunPosition(width, height);
  const haloRadius = sun.radius * 4.5;
  const haloGrad = ctx.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, haloRadius);
  haloGrad.addColorStop(0, 'rgba(255,240,180,0.55)');
  haloGrad.addColorStop(0.35, 'rgba(255,200,110,0.22)');
  haloGrad.addColorStop(1, 'rgba(255,170,70,0)');
  ctx.fillStyle = haloGrad;
  ctx.beginPath();
  ctx.arc(sun.x, sun.y, haloRadius, 0, Math.PI * 2);
  ctx.fill();

  // Sun disc
  const sunGrad = ctx.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, sun.radius);
  sunGrad.addColorStop(0, '#fffbe8');
  sunGrad.addColorStop(0.55, '#ffeab0');
  sunGrad.addColorStop(1, '#ffcf6e');
  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.arc(sun.x, sun.y, sun.radius, 0, Math.PI * 2);
  ctx.fill();

  // 3. Clouds — deterministic soft puffs (warm cream, gentle top-lit)
  const clouds = (skyState && skyState.clouds) || [];
  for (const cloud of clouds) {
    const cx = (cloud.x + 1) * 0.5 * width;
    const cy = cloud.y * height * 0.8 + height * 0.04;
    const scale = cloud.scale * (width / 900);
    const puffs = cloud.puffOffsets;
    // One soft base ellipse per cloud, then lighter puffs, top-lit
    ctx.save();
    for (let i = 0; i < puffs.length; i++) {
      const puff = puffs[i];
      const px = cx + puff.x * scale * 3.2;
      const py = cy + puff.y * scale * 1.6;
      const r = 30 * puff.scale * scale;
      const g = ctx.createRadialGradient(px, py - r * 0.3, r * 0.1, px, py, r);
      g.addColorStop(0, 'rgba(255,240,216,0.5)');
      g.addColorStop(0.55, 'rgba(252,224,196,0.26)');
      g.addColorStop(1, 'rgba(250,212,180,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 3b. Far silhouettes on the horizon: barn, windmill, treeline (parallax with playerX)
  const silh = `rgba(58,32,18,0.9)`;
  const hy = horizonY + 1;
  // Barn (left side)
  const bx = width * 0.16 - playerX * 0.02 * width;
  ctx.fillStyle = silh;
  ctx.beginPath();
  ctx.moveTo(bx - width * 0.055, hy);
  ctx.lineTo(bx - width * 0.055, hy - height * 0.055);
  ctx.lineTo(bx - width * 0.038, hy - height * 0.085);
  ctx.lineTo(bx, hy - height * 0.062);
  ctx.lineTo(bx + width * 0.055, hy - height * 0.055);
  ctx.lineTo(bx + width * 0.055, hy);
  ctx.closePath();
  ctx.fill();
  // Silo next to the barn
  const sx = bx + width * 0.075;
  ctx.beginPath();
  ctx.moveTo(sx - width * 0.016, hy);
  ctx.lineTo(sx - width * 0.016, hy - height * 0.075);
  ctx.arc(sx, hy - height * 0.075, width * 0.016, Math.PI, 0);
  ctx.lineTo(sx + width * 0.016, hy);
  ctx.closePath();
  ctx.fill();
  // Windmill (right of the sun)
  const wx = width * 0.86 - playerX * 0.03 * width;
  ctx.beginPath();
  ctx.moveTo(wx - width * 0.008, hy);
  ctx.lineTo(wx, hy - height * 0.11);
  ctx.lineTo(wx + width * 0.008, hy);
  ctx.closePath();
  ctx.fill();
  const wy = hy - height * 0.105;
  ctx.save();
  ctx.translate(wx, wy);
  ctx.rotate(0.6);
  for (let b = 0; b < 4; b++) {
    ctx.rotate(Math.PI / 2);
    ctx.fillRect(0, -width * 0.003, width * 0.045, width * 0.006);
  }
  ctx.restore();
  // Treeline clumps along the horizon
  ctx.fillStyle = `rgba(52,30,16,0.85)`;
  for (let i = 0; i < 14; i++) {
    const u = ((i * 137.5) % 100) / 100;
    const tx = ((u * 1.3 - 0.15) * width - playerX * 0.05 * width + width * 2) % width;
    const th = height * (0.02 + ((i * 53) % 17) / 17 * 0.02);
    ctx.beginPath();
    ctx.ellipse(tx, hy, width * 0.02, th, 0, Math.PI, 0);
    ctx.fill();
  }

  // 3. Hills (far to near)
  const hills = (skyState && skyState.hills) || [];
  for (const hill of hills) {
    const geom = buildHillGeometry(hill, width, height, horizonY, playerX);
    ctx.fillStyle = `rgb(${geom.color[0]},${geom.color[1]},${geom.color[2]})`;
    ctx.beginPath();
    ctx.moveTo(geom.points[0].x, geom.points[0].y);
    for (let i = 1; i < geom.points.length; i++) {
      ctx.lineTo(geom.points[i].x, geom.points[i].y);
    }
    ctx.closePath();
    ctx.fill();
  }

  // 4. Clouds drawn above (deterministic); leaves below.
  const leaves = (skyState && skyState.leaves) || [];
  for (const leaf of leaves) {
    ctx.save();
    ctx.translate(leaf.x, leaf.y);
    ctx.rotate(leaf.rotation);
    ctx.fillStyle = `rgb(${leaf.color[0]},${leaf.color[1]},${leaf.color[2]})`;
    ctx.beginPath();
    // Simple leaf shape
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-leaf.size * 0.5, -leaf.size * 0.3, -leaf.size * 0.8, leaf.size * 0.5, 0, leaf.size);
    ctx.bezierCurveTo(leaf.size * 0.8, leaf.size * 0.5, leaf.size * 0.5, -leaf.size * 0.3, 0, 0);
    ctx.fill();
    ctx.restore();
  }
}