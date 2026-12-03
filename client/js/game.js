/**
 * AI-assisted (Antigravity)
 * Purpose: Core game loop, on-screen keypad, keyboard shortcuts, timer progress bar, and game-over modal
 */

// Game state variables
let currentDifficulty = 'easy';
let currentSessionId = null;
let currentPuzzleId = null;
let isGameActive = false;
let lives = 3;
let currentScore = 0;
let correctAnswersCount = 0;
let currentStreak = 0;
let currentStreakMultiplier = 1;
let bestSessionStreak = 0;
let isRoundProcessing = false;
let currentRoundTimeLimit = 30;
let lowTimeAnnounced = false;
let isKeypadEnabled = false;

// Difficulty configuration (time limit in seconds and label)
const DIFFICULTY_CONFIG = {
  easy: { timeLimit: 30, label: 'Easy' },
  medium: { timeLimit: 20, label: 'Medium' },
  hard: { timeLimit: 10, label: 'Hard' },
};

document.addEventListener('DOMContentLoaded', () => {
  const btnStart = document.getElementById('btn-start-game');
  const btnPlayAgain = document.getElementById('btn-play-again');
  const btnViewLeaderboard = document.getElementById('btn-view-leaderboard');
  const btnRetryPuzzle = document.getElementById('btn-retry-puzzle');
  const btnClear = document.getElementById('btn-keypad-clear');
  const answerForm = document.getElementById('answer-form');
  const diffButtons = document.querySelectorAll('.btn-diff');
  const keypadKeys = document.querySelectorAll('.keypad-key');

  // Handle difficulty selection on start screen
  diffButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      diffButtons.forEach((b) => {
        b.classList.remove('active');
        b.setAttribute('aria-pressed', 'false');
      });

      btn.classList.add('active');
      btn.setAttribute('aria-pressed', 'true');

      const chosen = btn.dataset.difficulty;
      if (DIFFICULTY_CONFIG[chosen]) {
        currentDifficulty = chosen;
      }
    });
  });

  // On-screen keypad digit selection
  keypadKeys.forEach((keyBtn) => {
    keyBtn.addEventListener('click', () => {
      if (!isKeypadEnabled || isRoundProcessing || !isGameActive) return;
      selectKeypadDigit(keyBtn.dataset.digit);
    });
  });

  if (btnClear) {
    btnClear.addEventListener('click', () => {
      if (!isKeypadEnabled) return;
      clearKeypadSelection();
    });
  }

  if (btnStart) {
    btnStart.addEventListener('click', () => {
      startGame();
    });
  }

  if (btnPlayAgain) {
    btnPlayAgain.addEventListener('click', () => {
      startGame();
    });
  }

  if (btnViewLeaderboard) {
    btnViewLeaderboard.addEventListener('click', () => {
      closeGameOverModal();
      const sidebar = document.getElementById('scoreboard-sidebar');
      if (sidebar) {
        sidebar.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  }

  if (btnRetryPuzzle) {
    btnRetryPuzzle.addEventListener('click', () => {
      if (isGameActive && currentSessionId) {
        fetchAndDisplayPuzzle();
      }
    });
  }

  // Handle answer submission via Submit button or Enter shortcut
  if (answerForm) {
    answerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      await handleAnswerSubmit();
    });
  }

  // Global keyboard support for keypad (0-9, Enter, Backspace/Escape) and modal focus trap
  document.addEventListener('keydown', handleGlobalKeydown);

  // Sync HUD Best score from sessionStorage on initial load
  updateBestScoreDisplay(sessionStorage.getItem('banana_high_score') || 0);

  // Load player's recent scores history if already authenticated
  if (window.API && window.API.getAccessToken()) {
    loadUserScores();
  }
});

/**
 * Handles keyboard shortcuts during active rounds and focus trapping inside the Game Over modal.
 * @param {KeyboardEvent} e
 */
function handleGlobalKeydown(e) {
  const modalBackdrop = document.getElementById('game-over-screen');
  const isModalOpen = modalBackdrop && !modalBackdrop.classList.contains('hidden');

  if (isModalOpen) {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeGameOverModal();
      return;
    }

    if (e.key === 'Tab') {
      trapModalFocus(e, modalBackdrop);
    }
    return;
  }

  if (!isGameActive || isRoundProcessing || !currentPuzzleId || !isKeypadEnabled) {
    return;
  }

  // Avoid hijacking shortcuts if focus is inside a non-keypad form field
  const tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '';
  if (tag === 'input' || tag === 'textarea') return;

  if (e.key >= '0' && e.key <= '9') {
    e.preventDefault();
    selectKeypadDigit(e.key);
  } else if (e.key === 'Backspace' || e.key === 'Escape') {
    e.preventDefault();
    clearKeypadSelection();
  } else if (e.key === 'Enter') {
    const answerInput = document.getElementById('answer-input');
    if (answerInput && answerInput.value !== '') {
      e.preventDefault();
      handleAnswerSubmit();
    }
  }
}

/**
 * Keeps Tab / Shift+Tab cycling within the open Game Over modal.
 */
function trapModalFocus(e, modalBackdrop) {
  const focusable = Array.from(
    modalBackdrop.querySelectorAll('button:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])')
  );
  if (focusable.length === 0) return;

  const first = focusable[0];
  const last = focusable[focusable.length - 1];

  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

/**
 * Selects a digit (0-9) on the on-screen keypad and stores it in #answer-input.
 * @param {string} digit
 */
function selectKeypadDigit(digit) {
  const answerInput = document.getElementById('answer-input');
  const keypadKeys = document.querySelectorAll('.keypad-key');

  if (answerInput) {
    answerInput.value = String(digit);
  }

  keypadKeys.forEach((btn) => {
    const isMatch = btn.dataset.digit === String(digit);
    btn.classList.toggle('key-selected', isMatch);
    btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
  });
}

/**
 * Clears the currently selected keypad digit.
 */
function clearKeypadSelection() {
  const answerInput = document.getElementById('answer-input');
  const keypadKeys = document.querySelectorAll('.keypad-key');

  if (answerInput) {
    answerInput.value = '';
  }

  keypadKeys.forEach((btn) => {
    btn.classList.remove('key-selected');
    btn.setAttribute('aria-pressed', 'false');
  });
}

/**
 * Enables or disables all keypad digits, Clear, and Submit buttons.
 * @param {boolean} disabled
 */
function setKeypadDisabled(disabled) {
  isKeypadEnabled = !disabled;
  const keypadKeys = document.querySelectorAll('.keypad-key');
  const clearBtn = document.getElementById('btn-keypad-clear');
  const submitBtn = document.getElementById('btn-submit-answer');

  keypadKeys.forEach((btn) => {
    btn.disabled = disabled;
  });
  if (clearBtn) clearBtn.disabled = disabled;
  if (submitBtn) submitBtn.disabled = disabled;
}

/**
 * Closes the Game Over modal and returns the arena to the start screen.
 */
function closeGameOverModal() {
  resetToStartScreen();
}

/**
 * Displays a non-intrusive floating toast notification to the user
 */
function showToast(message, type = 'error') {
  let toast = document.getElementById('game-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'game-toast';
    toast.className = 'game-toast';
    document.body.appendChild(toast);
  }

  toast.textContent = message;
  toast.className = `game-toast toast-visible toast-${type}`;

  clearTimeout(toast._timeout);
  toast._timeout = setTimeout(() => {
    toast.classList.remove('toast-visible');
  }, 3500);
}

/**
 * Resets the UI back to the initial start screen (e.g. after session expiration)
 */
function resetToStartScreen() {
  if (window.Timer) {
    window.Timer.stopTimer();
  }
  isGameActive = false;
  isRoundProcessing = false;
  currentSessionId = null;
  currentPuzzleId = null;
  currentStreak = 0;
  currentStreakMultiplier = 1;
  bestSessionStreak = 0;
  setKeypadDisabled(true);
  clearKeypadSelection();
  updateStreakDisplay();

  const startScreen = document.getElementById('start-screen');
  const playArea = document.getElementById('play-area');
  const gameOverScreen = document.getElementById('game-over-screen');

  if (playArea) playArea.classList.add('hidden');
  if (gameOverScreen) gameOverScreen.classList.add('hidden');
  if (startScreen) startScreen.classList.remove('hidden');
  hideFeedback();
}

/**
 * Initializes and starts a new server-managed game session
 */
async function startGame() {
  const startScreen = document.getElementById('start-screen');
  const playArea = document.getElementById('play-area');
  const gameOverScreen = document.getElementById('game-over-screen');
  const difficultyBadge = document.getElementById('active-difficulty-badge');
  const btnStart = document.getElementById('btn-start-game');
  const btnPlayAgain = document.getElementById('btn-play-again');

  if (!window.API) {
    showToast('Application client error. Please refresh.', 'error');
    return;
  }

  if (btnStart) btnStart.disabled = true;
  if (btnPlayAgain) btnPlayAgain.disabled = true;

  try {
    // Request the server to create and initialize the game session
    const sessionData = await window.API.jsonFetch('/api/game/start', {
      method: 'POST',
      body: { difficulty: currentDifficulty },
    });

    currentSessionId = sessionData.sessionId;
    lives = sessionData.lives;
    currentScore = sessionData.score;
    correctAnswersCount = 0;
    currentStreak = sessionData.streak || 0;
    currentStreakMultiplier = 1;
    bestSessionStreak = 0;
    isRoundProcessing = false;
    isGameActive = true;

    if (startScreen) startScreen.classList.add('hidden');
    if (gameOverScreen) gameOverScreen.classList.add('hidden');
    if (playArea) playArea.classList.remove('hidden');

    // Reset timer and HUD indicators
    if (window.Timer) {
      window.Timer.resetTimer();
    }
    const config = DIFFICULTY_CONFIG[currentDifficulty] || DIFFICULTY_CONFIG.easy;
    currentRoundTimeLimit = config.timeLimit;
    lowTimeAnnounced = false;
    if (difficultyBadge) difficultyBadge.textContent = config.label;
    updateTimerDisplay(config.timeLimit);

    updateLivesDisplay();
    updateScoreDisplay();
    updateBestScoreDisplay(sessionStorage.getItem('banana_high_score') || 0);
    updateStreakDisplay();
    hideFeedback();

    await fetchAndDisplayPuzzle();
  } catch (err) {
    console.error('Failed to start game session:', err);
    showToast(err.message || 'Failed to start game session. Please try again.', 'error');
    resetToStartScreen();
  } finally {
    if (btnStart) btnStart.disabled = false;
    if (btnPlayAgain) btnPlayAgain.disabled = false;
  }
}

/**
 * Updates the lives indicator with filled/empty circles (3 lives total)
 */
function updateLivesDisplay() {
  const livesDisplay = document.getElementById('lives-display');
  if (!livesDisplay) return;

  const clampedLives = Math.max(0, Math.min(3, lives));
  livesDisplay.textContent = '';
  livesDisplay.setAttribute('aria-label', `${clampedLives} lives remaining`);

  for (let i = 0; i < 3; i++) {
    const dot = document.createElement('span');
    dot.className = i < clampedLives ? 'life-dot life-dot-full' : 'life-dot life-dot-empty';
    livesDisplay.appendChild(dot);
  }
}

/**
 * Updates the current score display in the game HUD
 */
function updateScoreDisplay() {
  const scoreDisplay = document.getElementById('live-score-display');
  if (scoreDisplay) {
    scoreDisplay.textContent = currentScore;
  }
}

/**
 * Keeps the HUD Best cell synced with the player's verified personal best.
 * @param {number|string} bestScore
 */
function updateBestScoreDisplay(bestScore) {
  const hudBest = document.getElementById('hud-best-score');
  if (hudBest) {
    hudBest.textContent = String(bestScore || 0);
  }
}

/**
 * Updates the streak indicator and active bonus multiplier in the game HUD
 */
function updateStreakDisplay() {
  const streakDisplay = document.getElementById('streak-display');
  if (!streakDisplay) return;

  if (currentStreak >= 2) {
    streakDisplay.textContent = `${currentStreak} (${currentStreakMultiplier}x)`;
    streakDisplay.classList.add('streak-hot');
  } else {
    streakDisplay.textContent = String(currentStreak);
    streakDisplay.classList.remove('streak-hot');
  }
}

/**
 * Updates the HUD timer numerals, progress bar width/color, and one-time low-time aria warning
 */
function updateTimerDisplay(secondsLeft) {
  const timerDisplay = document.getElementById('timer-display');
  const progressBar = document.getElementById('timer-progress-bar');
  const warningSr = document.getElementById('timer-warning-sr');

  const displaySeconds = Math.max(0, secondsLeft);

  if (timerDisplay) {
    timerDisplay.textContent = `${displaySeconds}s`;
    timerDisplay.classList.toggle('timer-warning', displaySeconds <= 5);
  }

  if (progressBar) {
    const total = Math.max(1, currentRoundTimeLimit);
    const pct = Math.max(0, Math.min(100, (displaySeconds / total) * 100));
    progressBar.style.width = `${pct}%`;
    progressBar.classList.toggle('timer-bar-danger', displaySeconds <= 5);
    progressBar.classList.toggle('timer-bar-warn', displaySeconds > 5 && pct <= 50);
  }

  if (warningSr && displaySeconds === 5 && !lowTimeAnnounced) {
    lowTimeAnnounced = true;
    warningSr.textContent = '5 seconds remaining';
  }
}

/**
 * Handles round timeout event when countdown expires:
 * Reports timeout to server, updates state from response, and advances or ends game.
 */
async function handleRoundTimeout() {
  if (!isGameActive || isRoundProcessing || !currentSessionId) return;
  isRoundProcessing = true;

  if (window.Timer) {
    window.Timer.stopTimer();
  }
  setKeypadDisabled(true);

  try {
    const result = await window.API.jsonFetch(`/api/game/${currentSessionId}/answer`, {
      method: 'POST',
      body: {
        puzzleId: currentPuzzleId,
        timedOut: true,
      },
    });

    lives = result.lives;
    currentScore = result.score;
    correctAnswersCount = result.correctAnswers;
    currentStreak = result.streak ?? 0;
    currentStreakMultiplier = result.streakMultiplier ?? 1;
    bestSessionStreak = result.maxStreak ?? bestSessionStreak;
    updateLivesDisplay();
    updateScoreDisplay();
    updateStreakDisplay();

    showFeedback("Time's up! (-1 life)", 'wrong');

    if (result.gameOver || lives <= 0) {
      setTimeout(() => {
        endGame();
      }, 1000);
    } else {
      setTimeout(() => {
        hideFeedback();
        if (isGameActive) fetchAndDisplayPuzzle();
      }, 900);
    }
  } catch (err) {
    console.error('Error reporting timeout to server:', err.message);
    if (err.status === 404 || err.status === 400) {
      showToast('Game session ended or expired.', 'error');
      resetToStartScreen();
      return;
    }
    lives = Math.max(0, lives - 1);
    currentStreak = 0;
    currentStreakMultiplier = 1;
    updateLivesDisplay();
    updateStreakDisplay();
    if (lives <= 0) {
      endGame();
    } else {
      setTimeout(() => {
        hideFeedback();
        if (isGameActive) fetchAndDisplayPuzzle();
      }, 900);
    }
  }
}

/**
 * Fetches a visual puzzle for the active game session and renders it inside the puzzle board.
 */
async function fetchAndDisplayPuzzle() {
  if (!currentSessionId) {
    resetToStartScreen();
    return;
  }

  const puzzleSpinner = document.getElementById('puzzle-loading');
  const puzzleError = document.getElementById('puzzle-error');
  const puzzleImg = document.getElementById('puzzle-image');
  const warningSr = document.getElementById('timer-warning-sr');

  if (puzzleSpinner) puzzleSpinner.classList.remove('hidden');
  if (puzzleError) puzzleError.classList.add('hidden');
  if (puzzleImg) puzzleImg.classList.add('hidden');
  if (warningSr) warningSr.textContent = '';

  clearKeypadSelection();
  setKeypadDisabled(true);

  if (window.Timer) {
    window.Timer.stopTimer();
  }

  try {
    const data = await window.API.jsonFetch(`/api/game/${currentSessionId}/puzzle`);

    currentPuzzleId = data.puzzleId;
    const timeLimit = data.timeLimit;
    currentRoundTimeLimit = timeLimit;
    lowTimeAnnounced = false;
    updateTimerDisplay(timeLimit);

    if (puzzleImg) {
      puzzleImg.onload = () => {
        isRoundProcessing = false;
        if (puzzleSpinner) puzzleSpinner.classList.add('hidden');
        if (puzzleError) puzzleError.classList.add('hidden');
        puzzleImg.classList.remove('hidden');
        setKeypadDisabled(false);

        if (window.Timer) {
          window.Timer.startTimer(
            timeLimit,
            (secondsLeft) => updateTimerDisplay(secondsLeft),
            () => handleRoundTimeout()
          );
        }
      };

      puzzleImg.onerror = () => {
        isRoundProcessing = false;
        if (puzzleSpinner) puzzleSpinner.classList.add('hidden');
        if (puzzleError) puzzleError.classList.remove('hidden');
      };

      puzzleImg.src = data.question;
    }
  } catch (err) {
    console.error('Failed to load puzzle:', err.message);
    if (window.Timer) {
      window.Timer.stopTimer();
    }

    if (err.status === 404 || err.status === 400) {
      showToast('Game session expired or invalid. Returning to menu.', 'error');
      resetToStartScreen();
      return;
    }

    if (puzzleSpinner) puzzleSpinner.classList.add('hidden');
    if (puzzleError) puzzleError.classList.remove('hidden');
  }
}

/**
 * Submits the selected digit (0-9) to the server for authoritative verification
 */
async function handleAnswerSubmit() {
  if (!isGameActive || !currentPuzzleId || isRoundProcessing || !currentSessionId) return;

  const answerInput = document.getElementById('answer-input');
  const rawAnswer = answerInput ? answerInput.value.trim() : '';

  if (rawAnswer === '') {
    showFeedback('Please tap a digit from 0 to 9 before submitting.', 'wrong');
    return;
  }

  const answer = parseInt(rawAnswer, 10);
  if (isNaN(answer) || answer < 0 || answer > 9) {
    showFeedback('Answer must be a single digit (0-9).', 'wrong');
    return;
  }

  isRoundProcessing = true;

  if (window.Timer) {
    window.Timer.stopTimer();
  }

  setKeypadDisabled(true);

  try {
    const result = await window.API.jsonFetch(`/api/game/${currentSessionId}/answer`, {
      method: 'POST',
      body: {
        puzzleId: currentPuzzleId,
        answer,
        timedOut: false,
      },
    });

    lives = result.lives;
    currentScore = result.score;
    correctAnswersCount = result.correctAnswers;
    currentStreak = result.streak ?? 0;
    currentStreakMultiplier = result.streakMultiplier ?? 1;
    bestSessionStreak = result.maxStreak ?? bestSessionStreak;
    updateLivesDisplay();
    updateScoreDisplay();
    updateStreakDisplay();

    if (result.correct) {
      const earnedBonus = result.pointsEarned ? ` +${result.pointsEarned} pts` : '';
      const streakText = currentStreak >= 2
        ? ` (${currentStreak} streak - ${currentStreakMultiplier}x)`
        : '';
      showFeedback(`Correct!${earnedBonus}${streakText}`, 'correct');

      setTimeout(() => {
        hideFeedback();
        if (isGameActive) fetchAndDisplayPuzzle();
      }, 800);
    } else {
      const reason = result.timedOut ? "Time's up! (-1 life)" : 'Wrong answer! (-1 life)';
      showFeedback(reason, 'wrong');

      if (result.gameOver || lives <= 0) {
        setTimeout(() => {
          endGame();
        }, 1000);
      } else {
        setTimeout(() => {
          hideFeedback();
          if (isGameActive) fetchAndDisplayPuzzle();
        }, 900);
      }
    }
  } catch (err) {
    console.error('Error submitting answer:', err.message);
    if (err.status === 404 || err.status === 400) {
      showToast('Game session ended or expired.', 'error');
      resetToStartScreen();
      return;
    }
    showFeedback('Error verifying answer. Retrying...', 'wrong');
    setTimeout(() => {
      hideFeedback();
      if (isGameActive) fetchAndDisplayPuzzle();
    }, 1000);
  }
}

/**
 * Concludes the game session and finalizes authoritative scores via the server
 */
async function endGame() {
  const sessionIdToFinish = currentSessionId;

  isGameActive = false;
  isRoundProcessing = false;
  currentSessionId = null;
  setKeypadDisabled(true);

  if (window.Timer) {
    window.Timer.stopTimer();
  }
  const timerDisplay = document.getElementById('timer-display');
  if (timerDisplay) {
    timerDisplay.classList.remove('timer-warning');
  }

  const playArea = document.getElementById('play-area');
  const gameOverScreen = document.getElementById('game-over-screen');
  const finalScoreEl = document.getElementById('final-score');
  const finalCorrectEl = document.getElementById('final-correct');
  const finalMaxStreakEl = document.getElementById('final-max-streak');
  const finalDiffEl = document.getElementById('final-difficulty');
  const highScoreAlert = document.getElementById('high-score-alert');
  const navHighScore = document.getElementById('current-high-score');
  const playAgainBtn = document.getElementById('btn-play-again');

  if (playArea) playArea.classList.add('hidden');
  hideFeedback();

  if (highScoreAlert) {
    highScoreAlert.classList.add('hidden');
  }

  if (finalScoreEl) finalScoreEl.textContent = currentScore;
  if (finalCorrectEl) finalCorrectEl.textContent = correctAnswersCount;
  if (finalMaxStreakEl) finalMaxStreakEl.textContent = bestSessionStreak;
  if (finalDiffEl) {
    const config = DIFFICULTY_CONFIG[currentDifficulty] || DIFFICULTY_CONFIG.easy;
    finalDiffEl.textContent = config.label;
  }

  if (gameOverScreen) {
    gameOverScreen.classList.remove('hidden');
    if (playAgainBtn) playAgainBtn.focus();
  }

  if (sessionIdToFinish) {
    try {
      const result = await window.API.jsonFetch(`/api/game/${sessionIdToFinish}/finish`, {
        method: 'POST',
      });

      if (finalScoreEl) finalScoreEl.textContent = result.score;
      if (finalCorrectEl) finalCorrectEl.textContent = result.correctAnswers;
      if (finalMaxStreakEl && typeof result.maxStreak === 'number') {
        finalMaxStreakEl.textContent = result.maxStreak;
      }
      if (finalDiffEl && result.difficulty) {
        finalDiffEl.textContent = result.difficulty.charAt(0).toUpperCase() + result.difficulty.slice(1);
      }

      if (result.isNewHighScore) {
        if (highScoreAlert) {
          highScoreAlert.textContent = `New Personal Best: ${result.highScore} pts!`;
          highScoreAlert.classList.remove('hidden');
        }
        if (navHighScore) {
          navHighScore.textContent = result.highScore;
        }
        updateBestScoreDisplay(result.highScore);
        sessionStorage.setItem('banana_high_score', result.highScore);
      }

      await loadUserScores();
      if (window.Leaderboard && typeof window.Leaderboard.fetchAndRenderLeaderboard === 'function') {
        window.Leaderboard.fetchAndRenderLeaderboard();
      }
    } catch (err) {
      console.error('Failed to finalize game session on server:', err.message);
      showToast('Failed to record final game score on server.', 'error');
    }
  }
}

/**
 * Fetches recent games and verified personal best from GET /api/scores/me
 * and renders them in the dashboard sidebar
 */
async function loadUserScores() {
  const container = document.getElementById('recent-scores-container');
  const navHighScore = document.getElementById('current-high-score');
  if (!container) return;

  try {
    const data = await window.API.jsonFetch('/api/scores/me');

    if (data && typeof data.highScore === 'number') {
      if (navHighScore) navHighScore.textContent = data.highScore;
      updateBestScoreDisplay(data.highScore);
      sessionStorage.setItem('banana_high_score', data.highScore);
    }

    if (!data || !data.recentScores || data.recentScores.length === 0) {
      container.innerHTML = '<p class="sidebar-sub">No games played yet. Complete a game to see your history!</p>';
      return;
    }

    const itemsHtml = data.recentScores
      .map((item) => {
        const date = new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const diffLabel = item.difficulty.charAt(0).toUpperCase() + item.difficulty.slice(1);
        return `
          <div class="recent-score-item">
            <div class="recent-score-info">
              <span class="recent-score-points">${item.score} pts</span>
              <span class="badge badge-diff-${item.difficulty}">${diffLabel}</span>
            </div>
            <div class="recent-score-meta">
              <span>${item.correctAnswers} solved</span> &bull; <span>${date}</span>
            </div>
          </div>
        `;
      })
      .join('');

    container.innerHTML = `<div class="recent-scores-list">${itemsHtml}</div>`;
  } catch (err) {
    console.warn('Failed to load recent scores:', err.message);
  }
}

/**
 * Displays feedback banner above the puzzle board
 */
function showFeedback(message, type) {
  const feedback = document.getElementById('game-feedback');
  if (!feedback) return;

  feedback.textContent = message;
  feedback.className = `game-feedback feedback-${type}`;
  feedback.classList.remove('hidden');
}

/**
 * Hides feedback banner
 */
function hideFeedback() {
  const feedback = document.getElementById('game-feedback');
  if (!feedback) return;

  feedback.classList.add('hidden');
  feedback.textContent = '';
}

// Clean up timer intervals if player navigates away or closes page
window.addEventListener('beforeunload', () => {
  if (window.Timer) {
    window.Timer.stopTimer();
  }
});

// Export for module accessibility
window.Game = {
  startGame,
  endGame,
  fetchAndDisplayPuzzle,
  handleAnswerSubmit,
  loadUserScores,
  showFeedback,
  showToast,
  resetToStartScreen,
  getDifficulty: () => currentDifficulty,
  getScore: () => currentScore,
  getLives: () => lives,
};
