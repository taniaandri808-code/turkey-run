// Game constants — lanes, speeds, stage tables, autumn palette

export const LANES = 3;
export const LANE_WIDTH = 1.0; // world units
export const TRACK_WIDTH = LANES * LANE_WIDTH;

export const PLAYER_START_Z = 9;
export const FARMER_START_Z = -4; // behind player (9 - 4 = 5)

export const ESCAPE_DISTANCE = 2000; // meters to win

// Stage thresholds (meters)
export const STAGE_THRESHOLDS = [0, 500, 1000];
export const STAGE_NAMES = ['Farmyard', 'Harvest Field', 'Kitchen Approach'];

// Base speeds per stage (m/s)
export const STAGE_BASE_SPEED = [8, 10, 13];
// Speed ramp: +1 m/s every 500m
export const SPEED_RAMP_PER_500M = 1;

// Obstacle spawn rates per stage (per meter)
export const STAGE_OBSTACLE_RATE = [0.008, 0.012, 0.018];

// Obstacle type weights per stage: [hay, fence, pen, oven, knife]
export const STAGE_OBSTACLE_WEIGHTS = [
  [0.40, 0.25, 0.15, 0.10, 0.10], // Farmyard
  [0.25, 0.30, 0.20, 0.15, 0.10], // Harvest Field
  [0.15, 0.20, 0.15, 0.30, 0.20], // Kitchen Approach
];

// Corn spawn rate per meter
export const CORN_SPAWN_RATE = 0.02;
// Golden feather spawn rate per meter
export const FEATHER_SPAWN_RATE = 0.0015;

// Corn combo threshold
export const CORN_COMBO_COUNT = 5;
export const CORN_COMBO_BONUS = 250;

// Shield duration (seconds)
export const SHIELD_DURATION = 6;

// Lives
export const MAX_LIVES = 3;

// Colors — Autumn palette (hex strings for readability, converted at runtime)
export const PALETTE = {
  // Sky gradient stops (from zenith to horizon)
  sky: [
    '#1d0f08', // deep night
    '#2b1a10',
    '#4a2a1a',
    '#8b4a2a',
    '#c86a3a',
    '#e8763a',
    '#ffb347',
    '#ffd27a', // warm horizon
  ],
  // Sun
  sun: '#fff8c8',
  // Clouds
  cloud: 'rgba(255,240,220,0.7)',
  // Fog
  fog: '#e8a35c',
  // Ground base colors per stage
  ground: [
    // Stage 0: Farmyard — warm browns, some green patches
    { base: '#8b5a2b', accent: '#6b8e3e', mix: 0.45 },
    // Stage 1: Harvest Field — greener
    { base: '#7a6b3a', accent: '#5a9e3e', mix: 0.55 },
    // Stage 2: Kitchen Approach — warm brick, steam tones
    { base: '#b85a3a', accent: '#d4a57a', mix: 0.20 },
  ],
  // Turkey
  turkey: {
    body: '#a06a3a',
    bodyDark: '#7a4e28',
    head: '#e8a07a',
    beak: '#ff8c42',
    wattle: '#c83a2a',
    feather: '#8a5a2a',
    featherDark: '#5f3a18',
    leg: '#ff8c42',
    eye: '#1a1a1a',
    shield: '#ffd86a',
  },
  // Farmer
  farmer: {
    tractor: '#8b2a1a',
    tractorDark: '#5a1a10',
    body: '#d4a57a',
    hat: '#8b2a1a',
    pitchfork: '#9a9a9a',
  },
  // Obstacles
  obstacle: {
    hay: '#d4b85a',
    hayDark: '#b89a4a',
    fence: '#5a4a3a',
    fenceDark: '#3a2a1a',
    pen: '#6b4a3a',
    penDark: '#4a3a2a',
    oven: '#8b3a2a',
    ovenDark: '#5a2a1a',
    ovenDoor: '#c85a3a',
    knife: '#b8b8c8',
    knifeEdge: '#e8e8f8',
  },
  // Pickups
  pickup: {
    corn: '#ffb84a',
    cornDark: '#e8a03a',
    cornKernel: '#ffd86a',
    feather: '#8a5a2a',
    featherGlow: '#fff0a8',
    sparkle: '#fff8c8',
  },
  // HUD
  hud: {
    bg: 'rgba(29,15,8,0.85)',
    border: '#e8a35c',
    text: '#fff8d8',
    textDark: '#8b5a2a',
    accent: '#ffb347',
    life: '#ffd86a',
    lifeLost: '#4a2a1a',
  },
  // Leaves
  leaf: [
    '#c85a2a', '#e8763a', '#ff8c42', '#d4a57a', '#b88a5a'
  ],
  // Hills (parallax layers, far to near) - warm autumn tones, lower peaks
  hill: [
    '#8a5a33', // far
    '#6f422a', // mid
    '#54301e', // near
  ],
};

// Convert hex to [r,g,b] array
function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const bigint = parseInt(h, 16);
  return [(bigint >> 16) & 255, (bigint >> 8) & 255, bigint & 255];
}

// Precompute palette RGB arrays
export const PALETTE_RGB = {
  sky: PALETTE.sky.map(hexToRgb),
  sun: hexToRgb(PALETTE.sun),
  cloud: PALETTE.cloud, // keep as string for alpha
  fog: hexToRgb(PALETTE.fog),
  ground: PALETTE.ground.map(g => ({
    base: hexToRgb(g.base),
    accent: hexToRgb(g.accent),
    mix: g.mix,
  })),
  turkey: Object.fromEntries(
    Object.entries(PALETTE.turkey).map(([k, v]) => [k, hexToRgb(v)])
  ),
  farmer: Object.fromEntries(
    Object.entries(PALETTE.farmer).map(([k, v]) => [k, hexToRgb(v)])
  ),
  obstacle: Object.fromEntries(
    Object.entries(PALETTE.obstacle).map(([k, v]) => [k, hexToRgb(v)])
  ),
  pickup: Object.fromEntries(
    Object.entries(PALETTE.pickup).map(([k, v]) => [k, hexToRgb(v)])
  ),
  hud: Object.fromEntries(
    Object.entries(PALETTE.hud).map(([k, v]) => [k, typeof v === 'string' && v.startsWith('#') ? hexToRgb(v) : v])
  ),
  leaf: PALETTE.leaf.map(hexToRgb),
  hill: PALETTE.hill.map(hexToRgb),
};

// Perspective constants
export const FOCAL_MULT = 0.92; // focal = width * FOCAL_MULT
export const CAM_Y = 2.8; // camera height above ground
export const CAM_Z = -4; // camera sits behind the player so the chase reads
export const HORIZON_MULT = 0.38; // horizon = height * HORIZON_MULT
export const ROWS = 60; // ground mesh rows (far to near)
export const FAR_Z = 120; // farthest row Z
export const NEAR_Z = 1.5; // nearest row Z

// Animation
export const RUN_CYCLE_MS = 400; // leg cycle period
export const WING_FLAP_MS = 300;
export const JUMP_DURATION = 0.7; // seconds
export const JUMP_HEIGHT = 2.2; // world units
export const DUCK_DURATION = 0.5;
export const DUCK_HEIGHT = 0.6; // reduced height
export const LANE_LERP_SPEED = 12; // lane transition speed

// Collision
export const TURKEY_RADIUS = 0.45;
export const TURKEY_HEIGHT = 1.6;
export const TURKEY_DUCK_HEIGHT = 0.7;

// Farmer chase
export const FARMER_BASE_SPEED_MULT = 0.95; // farmer speed = player * this
export const FARMER_CATCH_UP_RATE = 0.5; // m/s^2 when behind
export const FARMER_MAX_LEAD = 12; // max distance ahead
export const FARMER_MIN_LEAD = 3; // min distance before hit

// Screen shake
export const SHAKE_DURATION = 0.25;
export const SHAKE_MAGNITUDE = 6; // pixels

// Particle counts
export const MAX_LEAVES = 40;
export const MAX_SPARKLES = 20;
export const MAX_DUST_PUFFS = 8;