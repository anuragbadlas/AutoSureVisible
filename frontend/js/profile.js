/* ==========================================================================
   AutoSure AI - Normal User Profile Dropdown & Shared User Header Binding
   PATCHED: safe logout, dropdown closes on item click, keyboard focus return.
   Requires the patched main.js (AutoSure.removeKey)
   ========================================================================== */

(function (window, document) {
  'use strict';

  function getInitials(name) {
    const parts = String(name || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2);

    const letters = parts
      .map((p) => {
        const first = Array.from(p)[0] || ''; // safe for emoji / unicode
        return first.toUpperCase();
      })
      .join('');

    return letters || 'U';
  }

  function logoutNormalUser() {
    // Safe removal: never throws, and we always leave the page afterwards
    AutoSure.removeKey(AutoSure.STORAGE_KEYS.USER_SESSION);
    AutoSure.removeKey(AutoSure.STORAGE_KEYS.ADMIN_SESSION);
    AutoSure.navigate('index.html');
  }

  function initUserProfileMenu() {
    const profileTrigger = document.getElementById('profileMenuTrigger');
    const profileDropdown = document.getElementById('profileDropdown');
    const userSession = AutoSure.getUserSession();

    if (userSession) {
      const nameEl = document.getElementById('headerUserName');
      const emailEl = document.getElementById('headerUserEmail');
      const avatarEl = document.getElementById('headerUserAvatar');

      if (nameEl) nameEl.textContent = userSession.name || 'Demo User';
      if (emailEl) emailEl.textContent = userSession.email || '';
      if (avatarEl) avatarEl.textContent = getInitials(userSession.name);
    }

    function closeDropdown(returnFocus) {
      if (!profileDropdown || !profileTrigger) return;
      profileDropdown.classList.remove('open');
      profileTrigger.setAttribute('aria-expanded', 'false');
      if (returnFocus) profileTrigger.focus();
    }

    if (profileTrigger && profileDropdown) {
      profileTrigger.addEventListener('click', function (e) {
        e.stopPropagation();
        const isOpen = profileDropdown.classList.toggle('open');
        profileTrigger.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      });

      // Click outside closes the menu
      document.addEventListener('click', function (e) {
        if (!profileDropdown.contains(e.target) && !profileTrigger.contains(e.target)) {
          closeDropdown(false);
        }
      });

      // FIX: clicking any menu item (links on the same page too) closes the menu
      profileDropdown.addEventListener('click', function (e) {
        if (e.target.closest('.profile-dropdown-item')) {
          closeDropdown(false);
        }
      });

      // FIX: Escape closes the menu and returns focus to the button
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && profileDropdown.classList.contains('open')) {
          closeDropdown(true);
        }
      });
    }

    // Logout (event delegation so it works for any [data-user-logout] button)
    document.addEventListener('click', function (e) {
      const logoutBtn = e.target.closest('[data-user-logout]');
      if (!logoutBtn) return;
      e.preventDefault();
      logoutNormalUser();
    });
  }

  document.addEventListener('DOMContentLoaded', initUserProfileMenu);
})(window, document);