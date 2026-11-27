// Track/stage generation: obstacle spawn tables, corn rows, stage switching at 500m/1000m, escape at 2000m

import {
  CAM_Z,
  LANES,
  LANE_WIDTH,
  STAGE_THRESHOLDS,
  STAGE_OBSTACLE_RATE,
  STAGE_OBSTACLE_WEIGHTS,
  CORN_SPAWN_RATE,
  FEATHER_SPAWN_RATE,
  ESCAPE_DISTANCE,
  STAGE_NAMES,
  STAGE_BASE_SPEED,
  SPEED_RAMP_PER_500M,
  FAR_Z,
  NEAR_Z,
  ROWS,
  MAX_LIVES,
} from './config.js';

export const OBSTACLE_TYPE = {
  HAY: 0,     // jump over
  FENCE: 1,   // jump over
  PEN: 2,     // full block, switch lane
  OVEN: 3,    // jump over
  KNIFE: 4,   // swings low across 2 lanes, duck or free lane
};

export const PICKUP_TYPE = {
  CORN: 0,
  FEATHER: 1,
};

// Obstacle definitions: { width, height, depth, lanes: [lane indices], duckable }
const OBSTACLE_DEFS = [
  // HAY BALE
  { width: 1.2, height: 1.0, depth: 1.2, lanes: [0], duckable: false },
  { width: 1.2, height: 1.0, depth: 1.2, lanes: [1], duckable: false },
  { width: 1.2, height: 1.0, depth: 1.2, lanes: [2], duckable: false },
  // FENCE
  { width: 2.5, height: 1.4, depth: 0.3, lanes: [0], duckable: false },
  { width: 2.5, height: 1.4, depth: 0.3, lanes: [1], duckable: false },
  { width: 2.5, height: 1.4, depth: 0.3, lanes: [2], duckable: false },
  // ROOSTER PEN (full block across 1 lane, tall)
  { width: 2.0, height: 2.0, depth: 3.0, lanes: [0], duckable: false },
  { width: 2.0, height: 2.0, depth: 3.0, lanes: [1], duckable: false },
  { width: 2.0, height: 2.0, depth: 3.0, lanes: [2], duckable: false },
  // OVEN (jump over)
  { width: 1.8, height: 1.6, depth: 1.5, lanes: [0], duckable: false },
  { width: 1.8, height: 1.6, depth: 1.5, lanes: [1], duckable: false },
  { width: 1.8, height: 1.6, depth: 1.5, lanes: [2], duckable: false },
  // CARVING KNIFE (swings across 2 lanes, duckable)
  { width: 2.8, height: 0.15, depth: 0.1, lanes: [0, 1], duckable: true },
  { width: 2.8, height: 0.15, depth: 0.1, lanes: [1, 2], duckable: true },
];

// Pickup definitions
const PICKUP_DEFS = [
  // CORN
  { radius: 0.25, height: 0.5, value: 50 },
  // GOLDEN FEATHER
  { radius: 0.3, height: 0.6, value: 0 }, // value handled separately
];

// Stage background props (barn, windmill, etc.)
const STAGE_PROPS = [
  // Farmyard
  [
    { type: 'barn', x: -8, z: 60, scale: 5 },
    { type: 'windmill', x: 12, z: 80, scale: 4 },
    { type: 'tree', x: -15, z: 40, scale: 2 },
    { type: 'tree', x: 18, z: 50, scale: 1.5 },
  ],
  // Harvest Field
  [
    { type: 'haystack', x: -10, z: 50, scale: 2 },
    { type: 'haystack', x: 14, z: 70, scale: 1.5 },
    { type: 'scarecrow', x: -6, z: 45, scale: 1.2 },
    { type: 'tractor_parked', x: 16, z: 55, scale: 1.8 },
  ],
  // Kitchen Approach
  [
    { type: 'kitchen_wall', x: 0, z: 40, scale: 6 },
    { type: 'chimney', x: -8, z: 45, scale: 2 },
    { type: 'chimney', x: 8, z: 50, scale: 1.5 },
    { type: 'steam_vent', x: -4, z: 35, scale: 1 },
    { type: 'steam_vent', x: 4, z: 38, scale: 1 },
  ],
];

function laneToX(lane) {
  // lane 0 = left, 1 = center, 2 = right
  return (lane - 1) * LANE_WIDTH;
}

function pickWeighted(weights, random) {
  const total = weights.reduce((a, b) => a + b, 0);
  let r = random() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r <= 0) return i;
  }
  return weights.length - 1;
}

export function createWorld(random) {
  // Active obstacles and pickups
  const obstacles = [];
  const pickups = [];
  const props = [];

  // Spawn timers (distance-based)
  let obstacleTimer = 0;
  let cornTimer = 0;
  let featherTimer = 0;

  // Current stage
  let currentStage = 0;

  // Speed
  let currentSpeed = STAGE_BASE_SPEED[0];

  // Pool sizes
  const MAX_OBSTACLES = 30;
  const MAX_PICKUPS = 20;
  const MAX_PROPS = 10;

  function initProps() {
    props.length = 0;
    for (const p of STAGE_PROPS[currentStage]) {
      props.push({ ...p });
    }
  }

  function getStageForDistance(dist) {
    for (let i = STAGE_THRESHOLDS.length - 1; i >= 0; i--) {
      if (dist >= STAGE_THRESHOLDS[i]) return i;
    }
    return 0;
  }

  function updateSpeed(distance) {
    const baseSpeed = STAGE_BASE_SPEED[currentStage];
    const ramp = Math.floor(distance / 500) * SPEED_RAMP_PER_500M;
    currentSpeed = baseSpeed + ramp;
  }

  function spawnObstacle(z) {
    if (obstacles.length >= MAX_OBSTACLES) return;

    const weights = STAGE_OBSTACLE_WEIGHTS[currentStage];
    const typeIndex = pickWeighted(weights, random);

    // Each obstacle type has 3 lane variants (for hay/fence/pen/oven) or 2 (for knife)
    let defIndex;
    if (typeIndex === OBSTACLE_TYPE.KNIFE) {
      defIndex = 12 + Math.floor(random() * 2); // indices 12, 13
    } else {
      defIndex = typeIndex * 3 + Math.floor(random() * 3); // 0-2, 3-5, 6-8, 9-11
    }

    const def = OBSTACLE_DEFS[defIndex];
    const lane = def.lanes[0];

    obstacles.push({
      type: typeIndex,
      defIndex,
      x: laneToX(lane),
      z,
      lanes: def.lanes,
      width: def.width,
      height: def.height,
      depth: def.depth,
      duckable: def.duckable,
      active: true,
      // Knife animation
      knifePhase: 0,
      knifeDir: 1,
    });
  }

  function spawnPickup(z) {
    if (pickups.length >= MAX_PICKUPS) return;

    // 90% corn, 10% feather (roughly)
    const isFeather = random() < 0.1;
    const type = isFeather ? PICKUP_TYPE.FEATHER : PICKUP_TYPE.CORN;
    const lane = Math.floor(random() * LANES);
    const def = PICKUP_DEFS[type];

    pickups.push({
      type,
      x: laneToX(lane),
      z,
      radius: def.radius,
      height: def.height,
      value: def.value,
      active: true,
      bobPhase: random() * Math.PI * 2,
    });
  }

  function updateStage(distance) {
    const newStage = getStageForDistance(distance);
    if (newStage !== currentStage) {
      currentStage = newStage;
      initProps();
    }
    updateSpeed(distance);
  }

  function step(dt, distance, playerZ) {
    const spawnZ = playerZ + FAR_Z;

    // Update stage
    updateStage(distance);

    // Spawn obstacles based on distance traveled
    const obstacleRate = STAGE_OBSTACLE_RATE[currentStage];
    obstacleTimer += currentSpeed * dt * obstacleRate;
    while (obstacleTimer >= 1) {
      spawnObstacle(spawnZ + random() * 20);
      obstacleTimer -= 1;
    }

    // Spawn corn
    cornTimer += currentSpeed * dt * CORN_SPAWN_RATE;
    while (cornTimer >= 1) {
      spawnPickup(spawnZ + random() * 15);
      cornTimer -= 1;
    }

    // Spawn golden feathers
    featherTimer += currentSpeed * dt * FEATHER_SPAWN_RATE;
    while (featherTimer >= 1) {
      spawnPickup(spawnZ + random() * 30);
      featherTimer -= 1;
    }

    // Update obstacles
    for (let i = obstacles.length - 1; i >= 0; i--) {
      const obs = obstacles[i];
      if (!obs.active) {
        obstacles.splice(i, 1);
        continue;
      }
      // Move toward player (player moves forward, so obstacles move backward relative)
      obs.z -= currentSpeed * dt;

      // Knife animation
      if (obs.type === OBSTACLE_TYPE.KNIFE) {
        obs.knifePhase += dt * 8; // swing speed
        if (obs.knifePhase > Math.PI) {
          obs.knifePhase = Math.PI;
          obs.knifeDir = -1;
        } else if (obs.knifePhase < 0) {
          obs.knifePhase = 0;
          obs.knifeDir = 1;
        }
        // Horizontal swing offset
        obs.swingOffset = Math.sin(obs.knifePhase) * 1.2;
      }

      // Remove if behind player
      if (obs.z < CAM_Z + 2) {
        obs.active = false;
      }
    }

    // Update pickups
    for (let i = pickups.length - 1; i >= 0; i--) {
      const pup = pickups[i];
      if (!pup.active) {
        pickups.splice(i, 1);
        continue;
      }
      pup.z -= currentSpeed * dt;
      pup.bobPhase += dt * 4;

      if (pup.z < CAM_Z + 2) {
        pup.active = false;
      }
    }

    // Update props (far background, move slower for parallax)
    for (const prop of props) {
      prop.z -= currentSpeed * dt * 0.3;
      if (prop.z < playerZ - 100) {
        prop.z += 200; // recycle far back
        prop.x = (random() - 0.5) * 30;
      }
    }

    return currentSpeed;
  }

  function getObstacles() {
    return obstacles;
  }

  function getPickups() {
    return pickups;
  }

  function getProps() {
    return props;
  }

  function getCurrentStage() {
    return currentStage;
  }

  function getCurrentSpeed() {
    return currentSpeed;
  }

  function getStageName() {
    return STAGE_NAMES[currentStage];
  }

  function isEscaped(distance) {
    return distance >= ESCAPE_DISTANCE;
  }

  function reset() {
    obstacles.length = 0;
    pickups.length = 0;
    props.length = 0;
    obstacleTimer = 0;
    cornTimer = 0;
    featherTimer = 0;
    currentStage = 0;
    currentSpeed = STAGE_BASE_SPEED[0];
    initProps();
  }

  // Initialize
  initProps();

  return {
    step,
    getObstacles,
    getPickups,
    getProps,
    getCurrentStage,
    getCurrentSpeed,
    getStageName,
    isEscaped,
    reset,
    // Expose for collision checks
    OBSTACLE_TYPE,
    PICKUP_TYPE,
  };
}