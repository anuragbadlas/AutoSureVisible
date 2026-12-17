/* ==========================================================================
   AutoSure AI - Admin Demo Authentication & Session Management
   PATCHED: session save is checked, storage calls are safe.
   Requires the patched main.js (AutoSure.removeKey, AutoSure.isStorageAvailable)

   SECURITY NOTE: Demo-only frontend configuration. The password below is
   visible to anyone who opens this file, and role checks are plain
   localStorage values. Real authentication MUST be done on a backend server.
   ========================================================================== */

(function (window, document) {
  'use strict';

  const STORAGE_BLOCKED_MSG =
    'Your browser is blocking storage, so the admin session cannot be saved. ' +
    'Please open this site in a normal browser window (not private mode or an in-app browser) and allow site data.';

  const SAVE_FAILED_MSG =
    'Login was correct, but the session could not be saved because browser storage is blocked or full.';

  // Clearly separated demo admin credentials for frontend simulation only
  const DEMO_ADMIN_CONFIG = Object.freeze({
    validIds: ['ADMIN01', 'admin@autosure.ai'],
    password: 'AutoSure@2026',
    displayName: 'System Dataset Admin'
  });

  function validateAdminCredentials(adminIdInput, passwordInput) {
    const enteredId = String(adminIdInput || '').trim();
    const enteredPass = String(passwordInput || '');

    const idMatches = DEMO_ADMIN_CONFIG.validIds.some(
      (id) => id.toLowerCase() === enteredId.toLowerCase()
    );
    const passMatches = enteredPass === DEMO_ADMIN_CONFIG.password;

    return idMatches && passMatches;
  }

  function showError(box, message) {
    if (!box) return;
    box.textContent = message;
    box.classList.remove('hidden');
  }

  // Returns the session object, or null if it could not be saved
  function loginAdmin(adminId) {
    // Strictly clear normal user session so Admin cannot act as ordinary user simultaneously
    AutoSure.removeKey(AutoSure.STORAGE_KEYS.USER_SESSION);

    const session = {
      role: 'admin',
      adminId: String(adminId).trim(),
      displayName: DEMO_ADMIN_CONFIG.displayName,
      loginAt: new Date().toISOString()
    };
    const saved = AutoSure.writeJSON(AutoSure.STORAGE_KEYS.ADMIN_SESSION, session);
    return saved === true ? session : null;
  }

  function logoutAdmin() {
    AutoSure.removeKey(AutoSure.STORAGE_KEYS.ADMIN_SESSION);
    AutoSure.navigate('index.html');
  }

  function initAdminLoginPage() {
    const form = document.getElementById('adminLoginForm');
    if (!form) return;

    const errorBox = document.getElementById('adminLoginError');
    const idInput = document.getElementById('adminId');
    const passInput = document.getElementById('adminPassword');
    const fillDemoBtn = document.getElementById('fillAdminDemoBtn');

    // Warn up-front if storage is blocked
    if (!AutoSure.isStorageAvailable()) {
      showError(errorBox, STORAGE_BLOCKED_MSG);
    }

    const existingAdmin = AutoSure.getAdminSession();
    if (existingAdmin && existingAdmin.role === 'admin') {
      const notice = document.getElementById('adminAlreadySignedIn');
      if (notice) notice.classList.remove('hidden');
    }

    if (fillDemoBtn) {
      fillDemoBtn.addEventListener('click', function () {
        idInput.value = 'ADMIN01';
        passInput.value = DEMO_ADMIN_CONFIG.password;
        if (errorBox) errorBox.classList.add('hidden');
      });
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (errorBox) errorBox.classList.add('hidden');

      const adminId = idInput.value.trim();
      const password = passInput.value;

      if (!adminId || !password) {
        showError(errorBox, 'Please enter both Admin ID / Username and Password.');
        return;
      }

      if (!validateAdminCredentials(adminId, password)) {
        showError(
          errorBox,
          'Invalid Admin ID or Password. Please verify your demo admin credentials.'
        );
        return;
      }

      // FIX: only go to the dashboard if the session was really saved
      const session = loginAdmin(adminId);
      if (!session) {
        showError(errorBox, SAVE_FAILED_MSG);
        return;
      }
      AutoSure.navigate('admin-dashboard.html');
    });
  }

  function bindAdminLogoutButtons() {
    document.addEventListener('click', function (e) {
      const logoutBtn = e.target.closest('[data-admin-logout]');
      if (!logoutBtn) return;
      e.preventDefault();
      logoutAdmin();
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    initAdminLoginPage();
    bindAdminLogoutButtons();
  });

  window.AutoSureAdminAuth = {
    logoutAdmin,
    validateAdminCredentials
  };
})(window, document);