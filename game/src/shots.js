// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules forward from a
// fresh world for a fixed number of steps, steered by a simple autopilot (look ahead each way the
// turkey could move, keep clear of knives, chase the lowest corn when that is safe), so the frame
// is what a short game really looks like and the same seed always gives the same frame.

import { createRandom } from './random.js';
import {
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
  FOCAL_MULT,
  CAM_Y,
  HORIZON_MULT,
  SHAKE_DURATION,
  SHAKE_MAGNITUDE,
  MAX_DUST_PUFFS,
  MAX_LEAVES,
  MAX_SPARKLES,
} from './config.js';
import { OBSTACLE_TYPE, PICKUP_TYPE } from './world.js';
import { SCREEN_TITLE, SCREEN_PLAYING, SCREEN_GAMEOVER } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 26;
const END_LIMIT_SECONDS = 600;

/**
 * How far ahead, in seconds, the autopilot checks each way it could move: the play scene's pilot
 * looks well ahead and keeps all its lives; the end scene's looks only a moment ahead, so it is
 * caught out once the knives speed up, as a hurried player is.
 */
const HORIZON_PLAY = 0.7;
const HORIZON_END = 0.25;
const SAMPLE = 1 / 30;
const STEP = 1 / 60;
const DIRECTIONS = [-1, 0, 1];
/** Extra room, each side, it keeps between the turkey and a knife. */
const MARGIN = 10;

// Obstacle definitions for collision checks (matching world.js)
const OBSTACLE_DEFS = [
  // HAY BALE
  { width: 1.2, height: 1.0, depth: 1.2, lanes: [0], duckable: false },
  { width: 1.2, height: 1.0, depth: 1.2, lanes: [1], duckable: false },
  { width: 1.2, height: 1.0, depth: 1.2, lanes: [2], duckable: false },
  // FENCE
  { width: 2.5, height: 1.4, depth: 0.3, lanes: [0], duckable: false },
  { width: 2.5, height: 1.4, depth: 0.3, lanes: [1], duckable: false },
  { width: 2.5, height: 1.4, depth: 0.3, lanes: [2], duckable: false },
  // ROOSTER PEN
  { width: 2.0, height: 2.0, depth: 3.0, lanes: [0], duckable: false },
  { width: 2.0, height: 2.0, depth: 3.0, lanes: [1], duckable: false },
  { width: 2.0, height: 2.0, depth: 3.0, lanes: [2], duckable: false },
  // OVEN
  { width: 1.8, height: 1.6, depth: 1.5, lanes: [0], duckable: false },
  { width: 1.8, height: 1.6, depth: 1.5, lanes: [1], duckable: false },
  { width: 1.8, height: 1.6, depth: 1.5, lanes: [2], duckable: false },
  // CARVING KNIFE
  { width: 2.8, height: 0.15, depth: 0.1, lanes: [0, 1], duckable: true },
  { width: 2.8, height: 0.15, depth: 0.1, lanes: [1, 2], duckable: true },
];

function laneToX(lane) {
  return (lane - 1) * LANE_WIDTH;
}

/** Seconds until moving in `direction` (-1, 0, 1) runs the turkey into a knife; Infinity when it never does. */
function timeToHit(playerX, playerZ, playerY, isDucking, obstacles, direction, horizon, worldSpeed) {
  for (let t = SAMPLE; t <= horizon; t += SAMPLE) {
    const futureX = Math.max(-LANE_WIDTH, Math.min(LANE_WIDTH, playerX + direction * 8 * t)); // player speed ~8 m/s base
    const futureZ = playerZ + worldSpeed * t;
    for (const obs of obstacles) {
      if (!obs.active || obs.type !== OBSTACLE_TYPE.KNIFE) continue;
      const obsFutureZ = obs.z - worldSpeed * t;
      // Check X overlap (knife spans 2 lanes)
      const knifeLeft = obs.x - 1.4; // half width of knife
      const knifeRight = obs.x + 1.4;
      if (futureX + TURKEY_RADIUS > knifeLeft - MARGIN && futureX - TURKEY_RADIUS < knifeRight + MARGIN) {
        // Check Z overlap
        const halfDepth = obs.depth * 0.5;
        if (futureZ + TURKEY_RADIUS > obsFutureZ - halfDepth - MARGIN && futureZ - TURKEY_RADIUS < obsFutureZ + halfDepth + MARGIN) {
          return t;
        }
      }
    }
  }
  return Infinity;
}

/** Of the safe ways to move, the one toward the lowest corn (or the centre); else the one that is hit last. */
function autopilot(turkeyState, obstacles, pickups, worldSpeed, horizon) {
  const playerX = turkeyState.x;
  const playerZ = turkeyState.z;
  const playerY = turkeyState.y;
  const isDucking = turkeyState.isDucking;

  // Find nearest corn ahead
  let targetCorn = null;
  let minCornDist = Infinity;
  for (const pup of pickups) {
    if (!pup.active || pup.type !== PICKUP_TYPE.CORN) continue;
    const dz = pup.z - playerZ;
    if (dz > 0 && dz < minCornDist) {
      minCornDist = dz;
      targetCorn = pup;
    }
  }

  const targetX = targetCorn ? targetCorn.x : 0; // center lane
  const wanted = targetX > playerX + 0.5 ? 1 : targetX < playerX - 0.5 ? -1 : 0;
  let best = wanted;
  let bestTime = timeToHit(playerX, playerZ, playerY, isDucking, obstacles, wanted, horizon, worldSpeed);
  for (const dir of DIRECTIONS) {
    const time = timeToHit(playerX, playerZ, playerY, isDucking, obstacles, dir, horizon, worldSpeed);
    if (time > bestTime) {
      bestTime = time;
      best = dir;
    }
  }
  return best;
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return the
 * screen to draw over it and the best score to show.
 */
export function stageShot(name, world, turkey, state, seed = 12345) {
  const random = createRandom(seed);
  world.reset();
  turkey.reset();
  state.startGame(); // reset state to playing defaults

  if (name !== 'play' && name !== 'end') {
    // Title screen: idle for START_SECONDS
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      world.step(STEP, 0, 0); // distance=0, playerZ=0
      turkey.update(STEP, { direction: () => 0, takeActions: () => 0, isJumpHeld: () => false, isDuckHeld: () => false }, 8);
    }
    return { screen: SCREEN_TITLE, best: state.bestScore };
  }

  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  const horizon = name === 'end' ? HORIZON_END : HORIZON_PLAY;
  let caught = false;

  for (let index = 0; index < limit / STEP; index += 1) {
    const worldSpeed = world.step(STEP, state.distance, turkey.getPosition().z);
    const obstacles = world.getObstacles();
    const pickups = world.getPickups();

    // Autopilot steering
    const dir = autopilot(turkey.getGeometryState(), obstacles, pickups, worldSpeed, horizon);

    // Simple input object for turkey
    const input = {
      direction: () => dir,
      takeActions: () => 0,
      isJumpHeld: () => false,
      isDuckHeld: () => false,
    };

    const turkeyState = turkey.update(STEP, input, worldSpeed);

    // Check collisions (simplified for screenshot harness)
    // Turkey vs obstacles
    for (const obs of obstacles) {
      if (!obs.active) continue;
      const dx = turkeyState.x - obs.x;
      const dz = turkeyState.z - obs.z;
      const distXZ = Math.sqrt(dx * dx + dz * dz);

      let collRadius, collHeight, collDepth, duckable;
      const def = OBSTACLE_DEFS[obs.defIndex];
      if (def) {
        collRadius = Math.max(def.width, def.depth) * 0.5;
        collHeight = def.height;
        collDepth = def.depth;
        duckable = def.duckable;
      } else {
        collRadius = 1; collHeight = 1; collDepth = 1; duckable = false;
      }

      if (distXZ < TURKEY_RADIUS + collRadius) {
        const tHeight = turkeyState.isDucking ? TURKEY_DUCK_HEIGHT : TURKEY_HEIGHT;
        const turkeyBottom = turkeyState.y < 0.1 ? turkeyState.y : turkeyState.y - tHeight * 0.5;
        const turkeyTop = turkeyBottom + tHeight;
        if (turkeyBottom < collHeight && turkeyTop > 0) {
          if (Math.abs(dz) < collDepth * 0.5 + TURKEY_RADIUS) {
            if (!(duckable && turkeyState.isDucking)) {
              if (!state.hasShield()) {
                state.loseLife();
                if (state.lives <= 0) {
                  caught = true;
                  break;
                }
              }
            }
          }
        }
      }
    }

    if (caught) break;

    // Turkey vs pickups
    for (const pup of pickups) {
      if (!pup.active) continue;
      const dx = turkeyState.x - pup.x;
      const dz = turkeyState.z - pup.z;
      const distXZ = Math.sqrt(dx * dx + dz * dz);

      const collRadius = pup.type === PICKUP_TYPE.CORN ? 0.25 : 0.3;
      const collHeight = pup.type === PICKUP_TYPE.CORN ? 0.5 : 0.6;

      if (distXZ < TURKEY_RADIUS + collRadius) {
        const tHeight = turkeyState.isDucking ? TURKEY_DUCK_HEIGHT : TURKEY_HEIGHT;
        const turkeyBottom = turkeyState.y < 0.1 ? turkeyState.y : turkeyState.y - tHeight * 0.5;
        const turkeyTop = turkeyBottom + tHeight;
        const pupBottom = 0.3;
        const pupTop = pupBottom + collHeight;
        if (turkeyBottom < pupTop && turkeyTop > pupBottom) {
          pup.active = false;
          if (pup.type === PICKUP_TYPE.CORN) {
            state.addScore(50);
            state.incrementCornCombo();
            if (state.cornCombo >= 5) {
              state.addScore(250);
              state.resetCornCombo();
              state.activateShield();
            }
          } else {
            state.addScore(500);
            state.activateShield();
          }
        }
      }
    }

    // Turkey vs farmer
    const farmerLead = state.farmerLead;
    const farmerZ = turkeyState.z - farmerLead;
    const dx = turkeyState.x - 0; // farmer at x=0 in shot
    const dz = turkeyState.z - farmerZ;
    const distXZ = Math.sqrt(dx * dx + dz * dz);
    if (distXZ < TURKEY_RADIUS + 1.2) { // tractor radius
      const tHeight = turkeyState.isDucking ? TURKEY_DUCK_HEIGHT : TURKEY_HEIGHT;
      const turkeyBottom = turkeyState.y < 0.1 ? turkeyState.y : turkeyState.y - tHeight * 0.5;
      const turkeyTop = turkeyBottom + tHeight;
      if (turkeyBottom < 1.5 && turkeyTop > 0) {
        if (!state.hasShield()) {
          caught = true;
          break;
        }
      }
    }

    // Update state
    state.addDistance(worldSpeed * STEP);
    const newStage = world.getCurrentStage();
    if (newStage !== state.stage) {
      state.setStage(newStage);
    }
    state.updateShield(STEP);
    state.updateFarmerLead(STEP, worldSpeed, worldSpeed * 0.95);

    // Check escape
    if (world.isEscaped(state.distance)) {
      state.gameOver(1); // ESCAPED
      break;
    }
  }

  const over = caught || state.lives <= 0;
  if (over) {
    state.gameOver(0); // CAUGHT
  }
  return { screen: over ? SCREEN_GAMEOVER : SCREEN_PLAYING, best: state.bestScore };
}
