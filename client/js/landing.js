/**
 * AI-assisted (Antigravity)
 * Purpose: Fetches and renders the Top-5 public leaderboard preview on the landing page
 */

document.addEventListener('DOMContentLoaded', () => {
  loadLandingLeaderboard();
  updateLandingAuthButton();
});

/**
 * Updates the header Log in button to "Account" when a cached username is present.
 */
function updateLandingAuthButton() {
  const authBtn = document.getElementById('landing-auth-btn');
  if (!authBtn) return;

  const cachedUser = sessionStorage.getItem('banana_username');
  if (cachedUser) {
    authBtn.textContent = 'Profile';
    authBtn.setAttribute('href', '/profile.html');
  }
}

/**
 * Fetches public leaderboard data from GET /api/leaderboard and renders the top 5 rows
 * using DOM methods (textContent) so usernames cannot inject HTML.
 */
async function loadLandingLeaderboard() {
  const container = document.getElementById('landing-leaderboard-body');
  if (!container) return;

  try {
    const response = await fetch('/api/leaderboard');
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();
    const entries = Array.isArray(data && data.leaderboard)
      ? data.leaderboard.slice(0, 5)
      : [];

    container.textContent = '';

    if (entries.length === 0) {
      const emptyEl = document.createElement('p');
      emptyEl.className = 'preview-state';
      emptyEl.textContent = 'No scores recorded yet. Be the first to play!';
      container.appendChild(emptyEl);
      return;
    }

    const list = document.createElement('ul');
    list.className = 'preview-list';

    for (const entry of entries) {
      const li = document.createElement('li');
      li.className = 'preview-row';

      const left = document.createElement('div');
      left.className = 'preview-left';

      const rankCircle = document.createElement('span');
      rankCircle.className = entry.rank <= 3
        ? `rank-circle rank-${entry.rank}`
        : 'rank-circle';
      rankCircle.textContent = String(entry.rank);
      left.appendChild(rankCircle);

      const nameEl = document.createElement('span');
      nameEl.className = 'preview-name';
      nameEl.textContent = entry.username || 'Anonymous';
      left.appendChild(nameEl);

      const right = document.createElement('div');
      right.className = 'preview-right';

      const diffEl = document.createElement('span');
      diffEl.className = 'preview-diff';
      diffEl.textContent = entry.difficulty || 'easy';
      right.appendChild(diffEl);

      const scoreEl = document.createElement('span');
      scoreEl.className = 'preview-score';
      scoreEl.textContent = `${entry.score} pts`;
      right.appendChild(scoreEl);

      li.appendChild(left);
      li.appendChild(right);
      list.appendChild(li);
    }

    container.appendChild(list);
  } catch (err) {
    container.textContent = '';
    const errEl = document.createElement('p');
    errEl.className = 'preview-state';
    errEl.textContent = 'Unable to load the leaderboard right now. Please try again shortly.';
    container.appendChild(errEl);
  }
}
