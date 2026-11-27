// Game state machine: MENU, PLAYING, GAMEOVER; score, lives, distance, stage, best score

export const STATE = {
  MENU: 0,
  PLAYING: 1,
  GAMEOVER: 2,
};

export const GAMEOVER_REASON = {
  CAUGHT: 0,
  ESCAPED: 1,
};

const BEST_KEY = 'turkey-run.best';

export function createState() {
  let currentState = STATE.MENU;
  let score = 0;
  let lives = 3;
  let distance = 0;
  let stage = 0;
  let bestScore = 0;
  let gameOverReason = GAMEOVER_REASON.CAUGHT;
  let cornCombo = 0;
  let shieldTime = 0;
  let farmerLead = 0; // distance between player and farmer

  // Load best score from localStorage
  try {
    const saved = localStorage.getItem(BEST_KEY);
    if (saved) bestScore = parseInt(saved, 10) || 0;
  } catch (_) {
    // localStorage unavailable
  }

  function saveBestScore() {
    try {
      localStorage.setItem(BEST_KEY, String(bestScore));
    } catch (_) {
      // ignore
    }
  }

  return {
    // State getters
    get state() { return currentState; },
    get score() { return score; },
    get lives() { return lives; },
    get distance() { return distance; },
    get stage() { return stage; },
    get bestScore() { return bestScore; },
    get gameOverReason() { return gameOverReason; },
    get cornCombo() { return cornCombo; },
    get shieldTime() { return shieldTime; },
    get farmerLead() { return farmerLead; },

    // State transitions
    startGame() {
      currentState = STATE.PLAYING;
      score = 0;
      lives = 3;
      distance = 0;
      stage = 0;
      gameOverReason = GAMEOVER_REASON.CAUGHT;
      cornCombo = 0;
      shieldTime = 0;
      farmerLead = 8; // initial lead
    },

    gameOver(reason) {
      currentState = STATE.GAMEOVER;
      gameOverReason = reason;
      if (score > bestScore) {
        bestScore = score;
        saveBestScore();
      }
    },

    backToMenu() {
      currentState = STATE.MENU;
    },

    // Score & distance
    addScore(points) {
      score += points;
    },

    addDistance(delta) {
      distance += delta;
    },

    // Lives
    loseLife() {
      if (lives > 0) lives--;
    },

    // Stage
    setStage(newStage) {
      stage = newStage;
    },

    // Corn combo
    incrementCornCombo() {
      cornCombo++;
    },

    resetCornCombo() {
      cornCombo = 0;
    },

    // Shield
    activateShield() {
      shieldTime = 6; // SHIELD_DURATION from config
    },

    updateShield(dt) {
      if (shieldTime > 0) {
        shieldTime -= dt;
        if (shieldTime < 0) shieldTime = 0;
      }
    },

    hasShield() {
      return shieldTime > 0;
    },

    // Farmer lead
    setFarmerLead(lead) {
      farmerLead = lead;
    },

    updateFarmerLead(dt, playerSpeed, farmerSpeed) {
      // Farmer catches up when behind
      const relativeSpeed = farmerSpeed - playerSpeed;
      farmerLead -= relativeSpeed * dt;
    },

    // Reset for new game (keep best score)
    reset() {
      score = 0;
      lives = 3;
      distance = 0;
      stage = 0;
      gameOverReason = GAMEOVER_REASON.CAUGHT;
      cornCombo = 0;
      shieldTime = 0;
      farmerLead = 8;
    },
  };
}