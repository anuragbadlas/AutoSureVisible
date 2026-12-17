/* ==========================================================================
   AutoSure AI - Admin Dashboard Overview & Dataset Statistics Page Logic
   ========================================================================== */

(function (window, document) {
  'use strict';

  function renderAdminHeaderInfo(session) {
    const adminNameEl = document.getElementById('adminSessionName');
    if (adminNameEl && session) {
      adminNameEl.textContent = `${session.displayName} (${session.adminId})`;
    }
  }

  function renderCSSCharts(stats) {
    const total = stats.total || 1;

    // Horizontal bar chart for insurance status
    const barsContainer = document.getElementById('insuranceDistributionChart');
    if (barsContainer) {
      const items = [
        { label: 'Insured (> 30 days)', count: stats.insured, cls: 'fill-green' },
        { label: 'Expiring Soon (≤ 30 days)', count: stats.expiringSoon, cls: 'fill-orange' },
        { label: 'Expired', count: stats.expired, cls: 'fill-red' },
        { label: 'No Record Found (Unverified)', count: stats.noRecord, cls: 'fill-grey' }
      ];

      barsContainer.innerHTML = items
        .map((item) => {
          const pct = stats.total ? Math.round((item.count / total) * 100) : 0;
          return `
            <div class="css-bar-row">
              <div class="css-bar-meta">
                <span>${AutoSure.escapeHTML(item.label)}</span>
                <span>${item.count} (${pct}%)</span>
              </div>
              <div class="css-bar-track">
                <div class="css-bar-fill ${item.cls}" style="width: ${pct}%"></div>
              </div>
            </div>
          `;
        })
        .join('');
    }

    // CSS Conic-Gradient Donut Chart for Registered vs Unregistered
    const donutEl = document.getElementById('registrationDonut');
    const donutTotalEl = document.getElementById('donutTotalCount');
    const regLegendCount = document.getElementById('legendRegisteredCount');
    const unregLegendCount = document.getElementById('legendUnregisteredCount');

    if (donutEl) {
      const regPct = stats.total ? (stats.registered / stats.total) * 100 : 0;
      const deg = (regPct / 100) * 360;
      donutEl.style.background =
        stats.total > 0
          ? `conic-gradient(var(--accent-ice) 0deg ${deg}deg, rgba(255, 255, 255, 0.16) ${deg}deg 360deg)`
          : 'conic-gradient(rgba(255, 255, 255, 0.1) 0deg 360deg)';
    }
    if (donutTotalEl) donutTotalEl.textContent = String(stats.total);
    if (regLegendCount) regLegendCount.textContent = String(stats.registered);
    if (unregLegendCount) unregLegendCount.textContent = String(stats.unregistered);
  }

  function renderRecentActivityList(containerId, limit) {
    const container = document.getElementById(containerId);
    if (!container) return;

    const logs = AutoSure.getAdminActivity().slice(0, limit || 6);
    if (logs.length === 0) {
      container.innerHTML = '<li class="activity-item"><p>No dataset updates recorded yet.</p></li>';
      return;
    }

    container.innerHTML = logs
      .map(
        (log) => `
        <li class="activity-item">
          <div class="activity-item-top">
            <span>${AutoSure.escapeHTML(log.action)}</span>
            <span class="activity-item-time">${AutoSure.formatDateTimeDisplay(log.timestamp)}</span>
          </div>
          <p>${AutoSure.escapeHTML(log.details)}</p>
        </li>
      `
      )
      .join('');
  }

  function renderRecentVehiclesTable() {
    const tbody = document.getElementById('recentVehiclesTbody');
    if (!tbody) return;

    const records = AutoSure.getDataset()
      .slice()
      .sort((a, b) => new Date(b.last_updated) - new Date(a.last_updated))
      .slice(0, 6);

    if (records.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6">No vehicle records found in dataset.</td></tr>';
      return;
    }

    tbody.innerHTML = records
      .map((v) => {
        const badgeCls = AutoSure.getStatusBadgeClass(v.insurance_status);
        const regCls = v.registration_status === 'Registered' ? 'badge-registered' : 'badge-unregistered';
        return `
          <tr>
            <td class="mono"><strong>${AutoSure.escapeHTML(v.vehicle_number)}</strong></td>
            <td>${AutoSure.escapeHTML(v.vehicle_type)}</td>
            <td><span class="badge ${regCls}">${AutoSure.escapeHTML(v.registration_status)}</span></td>
            <td><span class="badge ${badgeCls}">${AutoSure.escapeHTML(v.insurance_status)}</span></td>
            <td>${AutoSure.formatDateDisplay(v.insurance_expiry_date)}</td>
            <td><span class="demo-pill">${AutoSure.escapeHTML(v.source || 'DEMO DATA')}</span></td>
          </tr>
        `;
      })
      .join('');
  }

  function renderVehicleTypeBreakdown() {
    const container = document.getElementById('vehicleTypeChart');
    if (!container) return;

    const records = AutoSure.getDataset();
    const total = records.length || 1;
    const counts = { Car: 0, Bike: 0, Other: 0 };
    records.forEach((r) => {
      if (counts[r.vehicle_type] !== undefined) counts[r.vehicle_type]++;
      else counts.Other++;
    });

    const rows = [
      { label: 'Cars', count: counts.Car, cls: 'fill-dark' },
      { label: 'Bikes', count: counts.Bike, cls: 'fill-coffee' },
      { label: 'Other Vehicles', count: counts.Other, cls: 'fill-grey' }
    ];

    container.innerHTML = rows
      .map((row) => {
        const pct = records.length ? Math.round((row.count / total) * 100) : 0;
        return `
          <div class="css-bar-row">
            <div class="css-bar-meta">
              <span>${row.label}</span>
              <span>${row.count} (${pct}%)</span>
            </div>
            <div class="css-bar-track">
              <div class="css-bar-fill ${row.cls}" style="width: ${pct}%"></div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function populateStatsCards(stats) {
    const map = {
      statTotalVehicles: stats.total,
      statRegisteredVehicles: stats.registered,
      statUnregisteredVehicles: stats.unregistered,
      statInsuredVehicles: stats.insured,
      statExpiredVehicles: stats.expired,
      statExpiringSoon: stats.expiringSoon,
      statNoRecord: stats.noRecord,
      statRecentRecords: stats.recentCount,
      statTotalImported: stats.totalImported
    };

    Object.keys(map).forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(map[id]);
    });
  }

  async function initAdminDashboardAndStats() {
    const session = AutoSure.requireAdmin();
    if (!session) return;

    renderAdminHeaderInfo(session);
    await AutoSure.initDataset();

    const stats = AutoSure.getDatasetStats();
    populateStatsCards(stats);
    renderCSSCharts(stats);
    renderVehicleTypeBreakdown();
    renderRecentActivityList('adminRecentActivityList', 6);
    renderRecentActivityList('statsRecentActivityList', 10);
    renderRecentVehiclesTable();
  }

  document.addEventListener('DOMContentLoaded', initAdminDashboardAndStats);
})(window, document);
