/* ==========================================================================
   AutoSure AI - Normal User Demo Authentication (Sign In, Sign Up, Reset)
   PATCHED: every save is checked, so success is shown only if data was saved.
   Requires the patched main.js (AutoSure.removeKey, AutoSure.isStorageAvailable)
   ========================================================================== */

(function (window, document) {
  'use strict';

  const STORAGE_BLOCKED_MSG =
    'Your browser is blocking storage, so accounts cannot be saved. ' +
    'Please open this site in a normal browser window (not private mode or an in-app browser) and allow site data.';

  const SAVE_FAILED_MSG =
    'Could not save your data because browser storage is blocked or full. Please try again in a normal browser window.';

  const DEFAULT_DEMO_USER = {
    id: 'USR-DEMO-001',
    name: 'Aarav Sharma',
    email: 'user@autosure.ai',
    password: 'User@123',
    createdAt: '2026-12-01T09:00:00.000Z',
    isDemo: true
  };

  function getUsers() {
    let users = AutoSure.readJSON(AutoSure.STORAGE_KEYS.USERS, null);
    if (!Array.isArray(users) || users.length === 0) {
      users = [DEFAULT_DEMO_USER];
      AutoSure.writeJSON(AutoSure.STORAGE_KEYS.USERS, users); // best effort seed
    }
    return users;
  }

  // Returns true only when data was really saved
  function saveUsers(users) {
    return AutoSure.writeJSON(AutoSure.STORAGE_KEYS.USERS, users) === true;
  }

  function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
  }

  function showError(box, message) {
    if (!box) return;
    box.textContent = message;
    box.classList.remove('hidden');
  }

  // Returns the session object, or null if it could not be saved
  function createUserSession(user) {
    // Strictly clear Admin session so role separation stays intact
    AutoSure.removeKey(AutoSure.STORAGE_KEYS.ADMIN_SESSION);

    const session = {
      role: 'user',
      id: user.id,
      name: user.name,
      email: user.email,
      loginAt: new Date().toISOString()
    };
    const saved = AutoSure.writeJSON(AutoSure.STORAGE_KEYS.USER_SESSION, session);
    return saved === true ? session : null;
  }

  function logoutUser() {
    AutoSure.removeKey(AutoSure.STORAGE_KEYS.USER_SESSION);
    AutoSure.navigate('index.html');
  }

  function initUserLoginPage() {
    const form = document.getElementById('userLoginForm');
    if (!form) return;

    getUsers(); // Ensure demo user exists

    const emailInput = document.getElementById('loginEmail');
    const passInput = document.getElementById('loginPassword');
    const errorBox = document.getElementById('userLoginError');
    const fillDemoBtn = document.getElementById('fillUserDemoBtn');

    // Warn up-front if storage is blocked
    if (!AutoSure.isStorageAvailable()) {
      showError(errorBox, STORAGE_BLOCKED_MSG);
    }

    const existingUser = AutoSure.getUserSession();
    if (existingUser && existingUser.role === 'user') {
      const alreadyBox = document.getElementById('userAlreadySignedIn');
      if (alreadyBox) alreadyBox.classList.remove('hidden');
    }

    if (fillDemoBtn) {
      fillDemoBtn.addEventListener('click', function () {
        emailInput.value = DEFAULT_DEMO_USER.email;
        passInput.value = DEFAULT_DEMO_USER.password;
        if (errorBox) errorBox.classList.add('hidden');
      });
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (errorBox) errorBox.classList.add('hidden');

      const email = emailInput.value.trim().toLowerCase();
      const password = passInput.value;

      if (!email || !password) {
        showError(errorBox, 'Please enter both Email and Password.');
        return;
      }

      if (!isValidEmail(email)) {
        showError(errorBox, 'Please enter a valid email address.');
        return;
      }

      const users = getUsers();
      const matched = users.find(
        (u) => u.email.toLowerCase() === email && u.password === password
      );

      if (!matched) {
        showError(errorBox, 'Invalid email or password. Please try again or create a new account.');
        return;
      }

      const session = createUserSession(matched);
      if (!session) {
        showError(errorBox, SAVE_FAILED_MSG);
        return;
      }
      AutoSure.navigate('dashboard.html');
    });

    // Forgot Password Demo Modal
    const forgotTrigger = document.getElementById('openForgotModalBtn');
    const forgotModal = document.getElementById('forgotPasswordModal');
    const closeForgotBtn = document.getElementById('closeForgotModalBtn');
    const forgotForm = document.getElementById('forgotPasswordForm');
    const forgotMsg = document.getElementById('forgotPasswordMsg');

    function showForgotMessage(type, text) {
      if (!forgotMsg) return;
      forgotMsg.className = 'alert-box alert-' + type;
      forgotMsg.textContent = text;
      forgotMsg.classList.remove('hidden');
    }

    if (forgotTrigger && forgotModal) {
      forgotTrigger.addEventListener('click', function (e) {
        e.preventDefault();
        forgotModal.classList.remove('hidden');
        if (forgotMsg) forgotMsg.classList.add('hidden');
      });
    }

    if (closeForgotBtn && forgotModal) {
      closeForgotBtn.addEventListener('click', function () {
        forgotModal.classList.add('hidden');
      });
    }

    if (forgotModal) {
      forgotModal.addEventListener('click', function (e) {
        if (e.target === forgotModal) forgotModal.classList.add('hidden');
      });
    }

    if (forgotForm) {
      forgotForm.addEventListener('submit', function (e) {
        e.preventDefault();
        const resetEmail = document.getElementById('forgotEmail').value.trim().toLowerCase();
        const newPass = document.getElementById('forgotNewPassword').value;

        if (!isValidEmail(resetEmail)) {
          showForgotMessage('error', 'Please enter a valid email address.');
          return;
        }
        if (newPass.length < 6) {
          showForgotMessage('error', 'New demo password must be at least 6 characters.');
          return;
        }

        const users = getUsers();
        const idx = users.findIndex((u) => u.email.toLowerCase() === resetEmail);
        if (idx === -1) {
          showForgotMessage('error', 'No demo user account found with that email.');
          return;
        }

        users[idx].password = newPass;
        if (!saveUsers(users)) {
          showForgotMessage('error', SAVE_FAILED_MSG);
          return;
        }

        showForgotMessage(
          'success',
          'Demo password updated in localStorage! You can now sign in with your new password.'
        );
        forgotForm.reset();
      });
    }
  }

  function initRegisterPage() {
    const form = document.getElementById('userRegisterForm');
    if (!form) return;

    getUsers();

    const nameInput = document.getElementById('regFullName');
    const emailInput = document.getElementById('regEmail');
    const passInput = document.getElementById('regPassword');
    const confirmInput = document.getElementById('regConfirmPassword');
    const errorBox = document.getElementById('registerError');
    const successBox = document.getElementById('registerSuccess');

    // Warn up-front if storage is blocked
    if (!AutoSure.isStorageAvailable()) {
      showError(errorBox, STORAGE_BLOCKED_MSG);
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      errorBox.classList.add('hidden');
      successBox.classList.add('hidden');

      const fullName = nameInput.value.trim();
      const email = emailInput.value.trim().toLowerCase();
      const password = passInput.value;
      const confirmPass = confirmInput.value;

      if (fullName.length < 2) {
        showError(errorBox, 'Full Name must be at least 2 characters.');
        return;
      }

      if (!isValidEmail(email)) {
        showError(errorBox, 'Please enter a valid email address.');
        return;
      }

      if (password.length < 6) {
        showError(errorBox, 'Password must be at least 6 characters long.');
        return;
      }

      if (password !== confirmPass) {
        showError(errorBox, 'Password and Confirm Password do not match.');
        return;
      }

      const users = getUsers();
      if (users.some((u) => u.email.toLowerCase() === email)) {
        showError(errorBox, 'An account with this email already exists. Please sign in.');
        return;
      }

      const newUser = {
        id: 'USR-' + Date.now(),
        name: fullName,
        email,
        password,
        createdAt: new Date().toISOString(),
        isDemo: true
      };

      users.push(newUser);

      // FIX: show success ONLY if the account was really saved
      if (!saveUsers(users)) {
        showError(errorBox, SAVE_FAILED_MSG);
        return;
      }

      // FIX: make sure the login session was also saved
      const session = createUserSession(newUser);
      if (!session) {
        showError(
          errorBox,
          'Account was created, but we could not start your session. Please go to Sign In and log in.'
        );
        return;
      }

      successBox.textContent = 'Demo account created successfully! Redirecting to your dashboard...';
      successBox.classList.remove('hidden');
      setTimeout(function () {
        AutoSure.navigate('dashboard.html');
      }, 900);
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    initUserLoginPage();
    initRegisterPage();
  });

  window.AutoSureAuth = {
    logoutUser,
    getUsers
  };
})(window, document);