/* ==========================================================================
   AutoSure AI - Button Cursor-Following Light & Shared UI Toggles
   ========================================================================== */

(function (window, document) {
  'use strict';

  const BTN_SELECTOR = 'button, .btn, input[type="submit"], input[type="button"]';

  function isDesktopPointer() {
    if (window.matchMedia) {
      return (
        window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
        window.innerWidth > 768
      );
    }
    return window.innerWidth > 768;
  }

  function isButtonDisabled(btn) {
    if (!btn) return true;
    return (
      btn.disabled === true ||
      btn.classList.contains('disabled') ||
      btn.getAttribute('aria-disabled') === 'true'
    );
  }

  function initButtonGlowAnimation() {
    let activeBtn = null;

    document.addEventListener('mousemove', function (e) {
      if (!isDesktopPointer()) {
        if (activeBtn) {
          activeBtn.classList.remove('btn-glow-active');
          activeBtn = null;
        }
        return;
      }

      const targetBtn = e.target && e.target.closest ? e.target.closest(BTN_SELECTOR) : null;

      if (activeBtn && activeBtn !== targetBtn) {
        activeBtn.classList.remove('btn-glow-active');
        activeBtn = null;
      }

      if (!targetBtn || isButtonDisabled(targetBtn)) {
        return;
      }

      const rect = targetBtn.getBoundingClientRect();
      targetBtn.style.setProperty('--btn-x', `${e.clientX - rect.left}px`);
      targetBtn.style.setProperty('--btn-y', `${e.clientY - rect.top}px`);
      targetBtn.classList.add('btn-glow-active');
      activeBtn = targetBtn;
    });

    document.addEventListener('mouseleave', function () {
      if (activeBtn) {
        activeBtn.classList.remove('btn-glow-active');
        activeBtn = null;
      }
    });

    document.addEventListener('mousedown', function (e) {
      const btn = e.target && e.target.closest ? e.target.closest(BTN_SELECTOR) : null;
      if (!btn || isButtonDisabled(btn)) return;
      btn.classList.add('btn-pressed');
    });

    document.addEventListener('mouseup', function () {
      document.querySelectorAll('.btn-pressed').forEach((el) => el.classList.remove('btn-pressed'));
    });
  }

  // Global Password Visibility Toggle (Event Delegation)
  function initPasswordToggles() {
    document.addEventListener('click', function (e) {
      const toggleBtn = e.target.closest('[data-toggle-password]');
      if (!toggleBtn) return;
      const targetId = toggleBtn.getAttribute('data-toggle-password');
      const input = document.getElementById(targetId);
      if (!input) return;

      const isPassword = input.type === 'password';
      input.type = isPassword ? 'text' : 'password';
      toggleBtn.textContent = isPassword ? 'Hide' : 'Show';
      toggleBtn.setAttribute('aria-label', isPassword ? 'Hide password' : 'Show password');
    });
  }

  // Mobile sidebar drawer toggle for Admin pages
  function initMobileSidebarToggle() {
    const toggleBtn = document.getElementById('sidebarToggleBtn');
    const sidebar = document.getElementById('adminSidebar');
    const backdrop = document.getElementById('sidebarBackdrop');

    if (!toggleBtn || !sidebar) return;

    function closeSidebar() {
      sidebar.classList.remove('open');
      if (backdrop) backdrop.classList.remove('show');
    }

    toggleBtn.addEventListener('click', function () {
      sidebar.classList.toggle('open');
      if (backdrop) backdrop.classList.toggle('show');
    });

    if (backdrop) {
      backdrop.addEventListener('click', closeSidebar);
    }
  }

  // Mobile top navbar toggle for Normal User pages
  function initMobileTopNavToggle() {
    const navToggle = document.getElementById('mobileNavToggle');
    const navLinks = document.getElementById('userNavLinks');
    if (!navToggle || !navLinks) return;

    navToggle.addEventListener('click', function () {
      navLinks.classList.toggle('open');
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    initButtonGlowAnimation();
    initPasswordToggles();
    initMobileSidebarToggle();
    initMobileTopNavToggle();
  });
})(window, document);
