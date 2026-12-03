/**
 * Assisted by Antigravity
 * Purpose: Admin dashboard controller for user management, score moderation, and platform stats
 */

const PAGE_LIMIT = 10;

const adminState = {
  currentAdminId: null,
  usersPage: 1,
  usersTotal: 0,
  usersSearch: '',
  scoresPage: 1,
  scoresTotal: 0,
  auditPage: 1,
  auditTotal: 0,
};

document.addEventListener('DOMContentLoaded', () => {
  initAdminPage();
});

/**
 * Verifies authentication and admin role before loading dashboard data.
 */
async function initAdminPage() {
  const loadingEl = document.getElementById('admin-loading');
  const dashboardEl = document.getElementById('admin-dashboard');
  const navUsername = document.getElementById('nav-username');
  const logoutBtn = document.getElementById('btn-logout');

  if (!window.API || !window.API.getAccessToken()) {
    const refreshed = await window.API.attemptTokenRefresh();
    if (!refreshed) {
      window.location.href = '/login.html';
      return;
    }
  }

  try {
    const meData = await window.API.jsonFetch('/api/auth/me');
    const user = meData && meData.user;

    if (!user || user.role !== 'admin') {
      window.location.href = '/game.html';
      return;
    }

    adminState.currentAdminId = user.id;
    if (navUsername) navUsername.textContent = user.username;
    sessionStorage.setItem('banana_username', user.username);
    sessionStorage.setItem('banana_high_score', user.highScore || 0);
  } catch (err) {
    console.warn('Admin verification failed:', err.message);
    window.location.href = '/login.html';
    return;
  }

  if (loadingEl) loadingEl.classList.add('hidden');
  if (dashboardEl) dashboardEl.classList.remove('hidden');

  bindAdminEvents();
  bindLogout(logoutBtn);
  await refreshAllData();
}

/**
 * Binds logout button handler.
 * @param {HTMLButtonElement | null} logoutBtn
 */
function bindLogout(logoutBtn) {
  if (!logoutBtn) return;

  logoutBtn.addEventListener('click', async () => {
    logoutBtn.disabled = true;
    logoutBtn.textContent = 'Logging out...';

    try {
      await window.API.apiFetch('/api/auth/logout', { method: 'POST' });
    } catch (err) {
      console.warn('Logout warning:', err.message);
    } finally {
      window.API.clearAccessToken();
      sessionStorage.removeItem('banana_username');
      sessionStorage.removeItem('banana_high_score');
      window.location.href = '/login.html';
    }
  });
}

/**
 * Attaches event listeners for search, pagination, and refresh controls.
 */
function bindAdminEvents() {
  const refreshBtn = document.getElementById('btn-refresh-all');
  const searchForm = document.getElementById('user-search-form');
  const searchInput = document.getElementById('user-search-input');
  const clearSearchBtn = document.getElementById('btn-clear-search');

  const usersPrevBtn = document.getElementById('btn-users-prev');
  const usersNextBtn = document.getElementById('btn-users-next');
  const scoresPrevBtn = document.getElementById('btn-scores-prev');
  const scoresNextBtn = document.getElementById('btn-scores-next');
  const auditPrevBtn = document.getElementById('btn-audit-prev');
  const auditNextBtn = document.getElementById('btn-audit-next');

  if (refreshBtn) {
    refreshBtn.addEventListener('click', () => {
      refreshAllData();
    });
  }

  if (searchForm && searchInput) {
    searchForm.addEventListener('submit', (e) => {
      e.preventDefault();
      adminState.usersSearch = searchInput.value.trim();
      adminState.usersPage = 1;
      if (clearSearchBtn) {
        clearSearchBtn.classList.toggle('hidden', adminState.usersSearch.length === 0);
      }
      loadUsers();
    });
  }

  if (clearSearchBtn && searchInput) {
    clearSearchBtn.addEventListener('click', () => {
      searchInput.value = '';
      adminState.usersSearch = '';
      adminState.usersPage = 1;
      clearSearchBtn.classList.add('hidden');
      loadUsers();
    });
  }

  if (usersPrevBtn) {
    usersPrevBtn.addEventListener('click', () => {
      if (adminState.usersPage > 1) {
        adminState.usersPage -= 1;
        loadUsers();
      }
    });
  }

  if (usersNextBtn) {
    usersNextBtn.addEventListener('click', () => {
      const totalPages = Math.max(1, Math.ceil(adminState.usersTotal / PAGE_LIMIT));
      if (adminState.usersPage < totalPages) {
        adminState.usersPage += 1;
        loadUsers();
      }
    });
  }

  if (scoresPrevBtn) {
    scoresPrevBtn.addEventListener('click', () => {
      if (adminState.scoresPage > 1) {
        adminState.scoresPage -= 1;
        loadScores();
      }
    });
  }

  if (scoresNextBtn) {
    scoresNextBtn.addEventListener('click', () => {
      const totalPages = Math.max(1, Math.ceil(adminState.scoresTotal / PAGE_LIMIT));
      if (adminState.scoresPage < totalPages) {
        adminState.scoresPage += 1;
        loadScores();
      }
    });
  }

  if (auditPrevBtn) {
    auditPrevBtn.addEventListener('click', () => {
      if (adminState.auditPage > 1) {
        adminState.auditPage -= 1;
        loadAuditLogs();
      }
    });
  }

  if (auditNextBtn) {
    auditNextBtn.addEventListener('click', () => {
      const totalPages = Math.max(1, Math.ceil(adminState.auditTotal / PAGE_LIMIT));
      if (adminState.auditPage < totalPages) {
        adminState.auditPage += 1;
        loadAuditLogs();
      }
    });
  }
}

/**
 * Reloads stats, users table, scores table, and audit log in parallel.
 */
async function refreshAllData() {
  await Promise.all([loadStats(), loadUsers(), loadScores(), loadAuditLogs()]);
}

/**
 * Fetches platform overview stats and updates stat cards.
 */
async function loadStats() {
  try {
    const data = await window.API.jsonFetch('/api/admin/stats');
    const s = data.stats || {};

    setText('stat-total-users', String(s.totalUsers ?? 0));
    setText(
      'stat-users-sub',
      `${s.activeUsers ?? 0} active \u2022 ${s.disabledUsers ?? 0} disabled`
    );
    setText('stat-total-games', String(s.totalGames ?? 0));
    setText('stat-active-sessions', String(s.activeSessions ?? 0));
    setText('stat-top-score', String(s.topScore ?? 0));
    setText('stat-top-player', s.topPlayer ? `by ${s.topPlayer}` : 'No scores yet');
  } catch (err) {
    showAlert(err.message || 'Failed to load platform statistics.', 'error');
  }
}

/**
 * Fetches paginated users and renders the users table safely with textContent.
 */
async function loadUsers() {
  const tbody = document.getElementById('users-table-body');
  if (!tbody) return;

  try {
    const params = new URLSearchParams({
      search: adminState.usersSearch,
      page: String(adminState.usersPage),
      limit: String(PAGE_LIMIT),
    });
    const data = await window.API.jsonFetch(`/api/admin/users?${params.toString()}`);

    adminState.usersTotal = data.total || 0;
    renderUsersTable(tbody, data.users || []);
    updatePaginationControls(
      'users-page-info',
      'btn-users-prev',
      'btn-users-next',
      adminState.usersPage,
      adminState.usersTotal
    );
  } catch (err) {
    renderEmptyRow(tbody, 8, err.message || 'Failed to load users.');
  }
}

/**
 * Renders user rows using DOM APIs (textContent) so user-supplied strings cannot inject HTML.
 * @param {HTMLElement} tbody
 * @param {Array} users
 */
function renderUsersTable(tbody, users) {
  tbody.textContent = '';

  if (users.length === 0) {
    renderEmptyRow(tbody, 8, 'No matching users found.');
    return;
  }

  for (const user of users) {
    const tr = document.createElement('tr');
    const isSelf = user.id === adminState.currentAdminId;

    // Username cell
    const tdName = document.createElement('td');
    const nameStrong = document.createElement('strong');
    nameStrong.textContent = user.username;
    tdName.appendChild(nameStrong);
    if (isSelf) {
      const youTag = document.createElement('span');
      youTag.className = 'badge badge-info admin-you-tag';
      youTag.textContent = 'You';
      tdName.appendChild(youTag);
    }
    tr.appendChild(tdName);

    // Email cell
    const tdEmail = document.createElement('td');
    tdEmail.textContent = user.email;
    tr.appendChild(tdEmail);

    // Role cell
    const tdRole = document.createElement('td');
    const roleBadge = document.createElement('span');
    roleBadge.className = user.role === 'admin' ? 'badge badge-role-admin' : 'badge badge-role-user';
    roleBadge.textContent = user.role;
    tdRole.appendChild(roleBadge);
    tr.appendChild(tdRole);

    // Status cell
    const tdStatus = document.createElement('td');
    const statusBadge = document.createElement('span');
    statusBadge.className = user.status === 'disabled' ? 'badge badge-status-disabled' : 'badge badge-status-active';
    statusBadge.textContent = user.status;
    tdStatus.appendChild(statusBadge);
    tr.appendChild(tdStatus);

    // High score cell
    const tdHighScore = document.createElement('td');
    tdHighScore.textContent = String(user.highScore ?? 0);
    tr.appendChild(tdHighScore);

    // Games played cell
    const tdGames = document.createElement('td');
    tdGames.textContent = String(user.gamesPlayed ?? 0);
    tr.appendChild(tdGames);

    // Joined date cell
    const tdJoined = document.createElement('td');
    tdJoined.textContent = formatShortDate(user.createdAt);
    tr.appendChild(tdJoined);

    // Actions cell
    const tdActions = document.createElement('td');
    const actionGroup = document.createElement('div');
    actionGroup.className = 'admin-actions-group';

    // Role toggle button
    const nextRole = user.role === 'admin' ? 'user' : 'admin';
    const roleBtn = document.createElement('button');
    roleBtn.type = 'button';
    roleBtn.className = 'btn btn-secondary btn-xs';
    roleBtn.textContent = user.role === 'admin' ? 'Demote' : 'Make Admin';
    roleBtn.disabled = isSelf;
    if (isSelf) roleBtn.title = 'You cannot change your own role';
    roleBtn.addEventListener('click', () => handleRoleChange(user, nextRole));
    actionGroup.appendChild(roleBtn);

    // Status toggle button
    const nextStatus = user.status === 'disabled' ? 'active' : 'disabled';
    const statusBtn = document.createElement('button');
    statusBtn.type = 'button';
    statusBtn.className = user.status === 'disabled' ? 'btn btn-success-outline btn-xs' : 'btn btn-danger-outline btn-xs';
    statusBtn.textContent = user.status === 'disabled' ? 'Enable' : 'Disable';
    statusBtn.disabled = isSelf;
    if (isSelf) statusBtn.title = 'You cannot disable your own account';
    statusBtn.addEventListener('click', () => handleStatusChange(user, nextStatus));
    actionGroup.appendChild(statusBtn);

    // Force logout button
    const logoutBtn = document.createElement('button');
    logoutBtn.type = 'button';
    logoutBtn.className = 'btn btn-secondary btn-xs';
    logoutBtn.textContent = 'Force Logout';
    logoutBtn.addEventListener('click', () => handleForceLogout(user));
    actionGroup.appendChild(logoutBtn);

    tdActions.appendChild(actionGroup);
    tr.appendChild(tdActions);

    tbody.appendChild(tr);
  }
}

/**
 * Fetches paginated scores and renders the scores table.
 */
async function loadScores() {
  const tbody = document.getElementById('scores-table-body');
  if (!tbody) return;

  try {
    const params = new URLSearchParams({
      page: String(adminState.scoresPage),
      limit: String(PAGE_LIMIT),
    });
    const data = await window.API.jsonFetch(`/api/admin/scores?${params.toString()}`);

    adminState.scoresTotal = data.total || 0;
    renderScoresTable(tbody, data.scores || []);
    updatePaginationControls(
      'scores-page-info',
      'btn-scores-prev',
      'btn-scores-next',
      adminState.scoresPage,
      adminState.scoresTotal
    );
  } catch (err) {
    renderEmptyRow(tbody, 6, err.message || 'Failed to load scores.');
  }
}

/**
 * Renders score rows safely using textContent.
 * @param {HTMLElement} tbody
 * @param {Array} scores
 */
function renderScoresTable(tbody, scores) {
  tbody.textContent = '';

  if (scores.length === 0) {
    renderEmptyRow(tbody, 6, 'No scores recorded yet.');
    return;
  }

  for (const entry of scores) {
    const tr = document.createElement('tr');

    const tdPlayer = document.createElement('td');
    const playerStrong = document.createElement('strong');
    playerStrong.textContent = entry.username;
    tdPlayer.appendChild(playerStrong);
    tr.appendChild(tdPlayer);

    const tdScore = document.createElement('td');
    tdScore.textContent = `${entry.score} pts`;
    tr.appendChild(tdScore);

    const tdDiff = document.createElement('td');
    const diffBadge = document.createElement('span');
    diffBadge.className = `badge badge-diff-${entry.difficulty}`;
    diffBadge.textContent = capitalize(entry.difficulty || 'easy');
    tdDiff.appendChild(diffBadge);
    tr.appendChild(tdDiff);

    const tdCorrect = document.createElement('td');
    tdCorrect.textContent = String(entry.correctAnswers ?? 0);
    tr.appendChild(tdCorrect);

    const tdDate = document.createElement('td');
    tdDate.textContent = formatDateTime(entry.createdAt);
    tr.appendChild(tdDate);

    const tdAction = document.createElement('td');
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn-danger-outline btn-xs';
    delBtn.textContent = 'Delete';
    delBtn.addEventListener('click', () => handleDeleteScore(entry));
    tdAction.appendChild(delBtn);
    tr.appendChild(tdAction);

    tbody.appendChild(tr);
  }
}

/**
 * Confirms and executes a user role update.
 */
async function handleRoleChange(user, nextRole) {
  const actionWord = nextRole === 'admin' ? 'Promote' : 'Demote';
  const confirmed = await openConfirmModal({
    title: `${actionWord} User`,
    message: `Are you sure you want to change "${user.username}"'s role to "${nextRole}"?`,
    confirmLabel: actionWord,
    isDanger: nextRole === 'user',
  });
  if (!confirmed) return;

  try {
    const res = await window.API.jsonFetch(`/api/admin/users/${encodeURIComponent(user.id)}/role`, {
      method: 'PATCH',
      body: { role: nextRole },
    });
    showAlert(res.message || `Updated ${user.username} to ${nextRole}.`, 'success');
    await Promise.all([loadStats(), loadUsers(), loadAuditLogs()]);
  } catch (err) {
    showAlert(err.message || 'Failed to update user role.', 'error');
  }
}

/**
 * Confirms and executes a user status update (disable/enable).
 */
async function handleStatusChange(user, nextStatus) {
  const actionWord = nextStatus === 'disabled' ? 'Disable' : 'Enable';
  const extra = nextStatus === 'disabled'
    ? ' This will immediately revoke their refresh tokens and end any active game.'
    : '';
  const confirmed = await openConfirmModal({
    title: `${actionWord} Account`,
    message: `Are you sure you want to ${actionWord.toLowerCase()} "${user.username}"?${extra}`,
    confirmLabel: actionWord,
    isDanger: nextStatus === 'disabled',
  });
  if (!confirmed) return;

  try {
    const res = await window.API.jsonFetch(`/api/admin/users/${encodeURIComponent(user.id)}/status`, {
      method: 'PATCH',
      body: { status: nextStatus },
    });
    showAlert(res.message || `Account ${nextStatus}.`, 'success');
    await Promise.all([loadStats(), loadUsers(), loadAuditLogs()]);
  } catch (err) {
    showAlert(err.message || 'Failed to update user status.', 'error');
  }
}

/**
 * Confirms and executes forced logout for a user.
 */
async function handleForceLogout(user) {
  const confirmed = await openConfirmModal({
    title: 'Force Logout',
    message: `Revoke all active refresh sessions for "${user.username}"? They will have to sign in again when their current access token expires.`,
    confirmLabel: 'Force Logout',
    isDanger: true,
  });
  if (!confirmed) return;

  try {
    const res = await window.API.jsonFetch(`/api/admin/users/${encodeURIComponent(user.id)}/logout`, {
      method: 'POST',
    });
    showAlert(res.message || `Logged out ${user.username}.`, 'success');
    await loadAuditLogs();
  } catch (err) {
    showAlert(err.message || 'Failed to force logout user.', 'error');
  }
}

/**
 * Confirms and deletes a score record.
 */
async function handleDeleteScore(entry) {
  const confirmed = await openConfirmModal({
    title: 'Delete Score',
    message: `Delete ${entry.score} pts score by "${entry.username}"? Their personal high score will be recalculated and the live leaderboard will update.`,
    confirmLabel: 'Delete Score',
    isDanger: true,
  });
  if (!confirmed) return;

  try {
    const res = await window.API.jsonFetch(`/api/admin/scores/${encodeURIComponent(entry.id)}`, {
      method: 'DELETE',
    });
    showAlert(res.message || 'Score deleted.', 'success');
    await refreshAllData();
  } catch (err) {
    showAlert(err.message || 'Failed to delete score.', 'error');
  }
}

/**
 * Opens the in-page confirmation modal and resolves with true (confirmed) or false (cancelled).
 * @param {{ title: string, message: string, confirmLabel: string, isDanger?: boolean }} options
 * @returns {Promise<boolean>}
 */
function openConfirmModal({ title, message, confirmLabel, isDanger = false }) {
  return new Promise((resolve) => {
    const modal = document.getElementById('confirm-modal');
    const titleEl = document.getElementById('confirm-modal-title');
    const msgEl = document.getElementById('confirm-modal-message');
    const cancelBtn = document.getElementById('btn-modal-cancel');
    const confirmBtn = document.getElementById('btn-modal-confirm');

    if (!modal || !titleEl || !msgEl || !cancelBtn || !confirmBtn) {
      resolve(false);
      return;
    }

    titleEl.textContent = title;
    msgEl.textContent = message;
    confirmBtn.textContent = confirmLabel || 'Confirm';
    confirmBtn.className = isDanger ? 'btn btn-danger btn-sm' : 'btn btn-primary btn-sm';

    modal.classList.remove('hidden');

    function cleanup(result) {
      modal.classList.add('hidden');
      cancelBtn.removeEventListener('click', onCancel);
      confirmBtn.removeEventListener('click', onConfirm);
      modal.removeEventListener('click', onBackdropClick);
      document.removeEventListener('keydown', onKeyDown);
      resolve(result);
    }

    function onCancel() {
      cleanup(false);
    }

    function onConfirm() {
      cleanup(true);
    }

    function onBackdropClick(e) {
      if (e.target === modal) cleanup(false);
    }

    function onKeyDown(e) {
      if (e.key === 'Escape') cleanup(false);
    }

    cancelBtn.addEventListener('click', onCancel);
    confirmBtn.addEventListener('click', onConfirm);
    modal.addEventListener('click', onBackdropClick);
    document.addEventListener('keydown', onKeyDown);
    cancelBtn.focus();
  });
}

function updatePaginationControls(infoId, prevId, nextId, page, total) {
  const totalPages = Math.max(1, Math.ceil(total / PAGE_LIMIT));
  setText(infoId, `Page ${page} of ${totalPages} (${total} total)`);

  const prevBtn = document.getElementById(prevId);
  const nextBtn = document.getElementById(nextId);
  if (prevBtn) prevBtn.disabled = page <= 1;
  if (nextBtn) nextBtn.disabled = page >= totalPages;
}

function renderEmptyRow(tbody, colSpan, message) {
  tbody.textContent = '';
  const tr = document.createElement('tr');
  const td = document.createElement('td');
  td.colSpan = colSpan;
  td.className = 'text-center text-muted';
  td.textContent = message;
  tr.appendChild(td);
  tbody.appendChild(tr);
}

function showAlert(message, type) {
  const alertEl = document.getElementById('admin-alert');
  if (!alertEl) return;
  alertEl.textContent = message;
  alertEl.className = `alert alert-${type}`;
  alertEl.classList.remove('hidden');
}

function setText(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = value;
}

function capitalize(str) {
  return str ? str.charAt(0).toUpperCase() + str.slice(1) : '';
}

function formatShortDate(iso) {
  if (!iso) return '--';
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function formatDateTime(iso) {
  if (!iso) return '--';
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Fetches paginated audit logs and renders the audit log table.
 */
async function loadAuditLogs() {
  const tbody = document.getElementById('audit-table-body');
  if (!tbody) return;

  try {
    const params = new URLSearchParams({
      page: String(adminState.auditPage),
      limit: String(PAGE_LIMIT),
    });
    const data = await window.API.jsonFetch(`/api/admin/audit-logs?${params.toString()}`);

    adminState.auditTotal = data.total || 0;
    renderAuditTable(tbody, data.logs || []);
    updatePaginationControls(
      'audit-page-info',
      'btn-audit-prev',
      'btn-audit-next',
      adminState.auditPage,
      adminState.auditTotal
    );
  } catch (err) {
    renderEmptyRow(tbody, 5, err.message || 'Failed to load audit logs.');
  }
}

/**
 * Renders audit log rows safely using textContent.
 * @param {HTMLElement} tbody
 * @param {Array} logs
 */
function renderAuditTable(tbody, logs) {
  tbody.textContent = '';

  if (logs.length === 0) {
    renderEmptyRow(tbody, 5, 'No administrative actions recorded yet.');
    return;
  }

  for (const log of logs) {
    const tr = document.createElement('tr');

    const tdTime = document.createElement('td');
    tdTime.textContent = formatDateTime(log.createdAt);
    tr.appendChild(tdTime);

    const tdAdmin = document.createElement('td');
    const adminStrong = document.createElement('strong');
    adminStrong.textContent = log.adminUsername;
    tdAdmin.appendChild(adminStrong);
    tr.appendChild(tdAdmin);

    const tdAction = document.createElement('td');
    const actionBadge = document.createElement('span');
    actionBadge.className = 'badge badge-info';
    actionBadge.textContent = log.action;
    tdAction.appendChild(actionBadge);
    tr.appendChild(tdAction);

    const tdTarget = document.createElement('td');
    tdTarget.textContent = log.targetType;
    tr.appendChild(tdTarget);

    const tdDetails = document.createElement('td');
    tdDetails.textContent = log.details;
    tr.appendChild(tdDetails);

    tbody.appendChild(tr);
  }
}
