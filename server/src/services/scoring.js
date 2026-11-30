/**
 * Purpose: Centralized scoring calculations for game puzzle completion
 */

// Difficulty settings: time limit in seconds and score multiplier
const DIFFICULTY_CONFIG = {
  easy: { timeLimit: 30, multiplier: 1 },
  medium: { timeLimit: 20, multiplier: 1.5 },
  hard: { timeLimit: 10, multiplier: 2 },
};

// Base points awarded for any correct answer
const BASE_POINTS = 10;

// Maximum streak multiplier cap so scores scale fairly
const MAX_STREAK_MULTIPLIER = 2.0;
const STREAK_STEP = 0.25;

/**
 * Computes the streak bonus multiplier from the current consecutive correct count.
 * - Streak 0 or 1: 1.0x (standard points)
 * - Streak 2: 1.25x, Streak 3: 1.5x, Streak 4: 1.75x, Streak 5+: 2.0x (capped)
 *
 * @param {number} streak - Current consecutive correct answers (after incrementing)
 * @returns {number} Multiplier >= 1.0
 */
function getStreakMultiplier(streak) {
  if (!streak || streak <= 1) {
    return 1;
  }
  const bonus = (streak - 1) * STREAK_STEP;
  return Math.min(MAX_STREAK_MULTIPLIER, 1 + bonus);
}

/**
 * Calculates points awarded for solving a puzzle:
 * Formula: Math.round((10 + remainingSeconds) * difficultyMultiplier * streakMultiplier)
 *
 * @param {string} difficulty - 'easy', 'medium', or 'hard'
 * @param {number} issuedAt - Timestamp in ms when the puzzle was generated
 * @param {number} [customTimeLimit] - Optional override for time limit in seconds
 * @param {number} [streak=1] - Current consecutive correct answers
 * @returns {number} Points earned for this puzzle (non-negative integer)
 */
function calculatePoints(difficulty, issuedAt, customTimeLimit, streak = 1) {
  const diffKey = (difficulty || 'easy').toLowerCase();
  const config = DIFFICULTY_CONFIG[diffKey] || DIFFICULTY_CONFIG.easy;
  const timeLimit = customTimeLimit || config.timeLimit;

  // Compute elapsed time in seconds from puzzle issue timestamp
  const now = Date.now();
  const elapsedSeconds = (now - (issuedAt || now)) / 1000;

  // Remaining time is clamped to 0 if the player answered within the grace period
  const remainingSeconds = Math.max(0, Math.round(timeLimit - elapsedSeconds));
  const streakMultiplier = getStreakMultiplier(streak);

  return Math.round((BASE_POINTS + remainingSeconds) * config.multiplier * streakMultiplier);
}

module.exports = {
  DIFFICULTY_CONFIG,
  BASE_POINTS,
  MAX_STREAK_MULTIPLIER,
  getStreakMultiplier,
  calculatePoints,
};
