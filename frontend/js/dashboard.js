/* ==========================================================================
   AutoSure AI - Normal User Dashboard Initialization
   ========================================================================== */

(function (window, document) {
  'use strict';

  async function initUserDashboard() {
    const session = AutoSure.requireUser();
    if (!session) return;

    await AutoSure.initDataset();

    const welcomeEl = document.getElementById('userWelcomeBanner');
    if (welcomeEl) {
      welcomeEl.textContent = `Welcome back, ${session.name}`;
    }

    const datasetCountEl = document.getElementById('sharedDatasetCountNote');
    if (datasetCountEl) {
      const total = AutoSure.getDataset().length;
      datasetCountEl.textContent = `${total} demo vehicle record(s) currently available in the shared dataset.`;
    }
  }

  document.addEventListener('DOMContentLoaded', initUserDashboard);
})(window, document);
