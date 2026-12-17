/* ==========================================================================
   AutoSure AI - Normal User Scan & Premium Calculation History
   ========================================================================== */

(function (window, document) {
  'use strict';

  let currentUserEmail = '';
  let pendingDeleteTarget = null; // { type: 'scan' | 'calc', id: string }

  function getUserScans() {
    const all = AutoSure.readJSON(AutoSure.STORAGE_KEYS.USER_SCAN_HISTORY, []);
    return all.filter((item) => item.userEmail === currentUserEmail);
  }

  function getUserCalcs() {
    const all = AutoSure.readJSON(AutoSure.STORAGE_KEYS.USER_PREMIUM_HISTORY, []);
    return all.filter((item) => item.userEmail === currentUserEmail);
  }

  function renderScanHistoryTable() {
    const tbody = document.getElementById('scanHistoryTbody');
    if (!tbody) return;

    const search = (document.getElementById('historySearchInput')?.value || '').trim().toLowerCase();
    const statusFilter = document.getElementById('historyStatusFilter')?.value || 'ALL';
    const sortDir = document.getElementById('historySortSelect')?.value || 'newest';

    let rows = getUserScans();

    // Sync displayed status with live dataset if record exists
    rows = rows.map((r) => {
      const live = AutoSure.findVehicle(r.vehicle_number);
      if (live) {
        return {
          ...r,
          insurance_status: live.insurance_status,
          insurance_expiry_date: live.insurance_expiry_date,
          insurer_name: live.insurer_name || r.insurer_name,
          policy_number: live.policy_number || r.policy_number
        };
      }
      return r;
    });

    if (search) {
      rows = rows.filter((r) => r.vehicle_number.toLowerCase().includes(search));
    }

    if (statusFilter !== 'ALL') {
      rows = rows.filter((r) => r.insurance_status === statusFilter);
    }

    rows.sort((a, b) => {
      const ta = new Date(a.scannedAt).getTime();
      const tb = new Date(b.scannedAt).getTime();
      return sortDir === 'oldest' ? ta - tb : tb - ta;
    });

    if (rows.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:24px;">No vehicle scan history found.</td></tr>';
      return;
    }

    tbody.innerHTML = rows
      .map((r) => {
        const cls = AutoSure.getStatusBadgeClass(r.insurance_status);
        return `
          <tr>
            <td class="mono"><strong>${AutoSure.escapeHTML(r.vehicle_number)}</strong></td>
            <td>${AutoSure.formatDateTimeDisplay(r.scannedAt)}</td>
            <td><span class="badge ${cls}">${AutoSure.escapeHTML(r.insurance_status)}</span></td>
            <td>${AutoSure.formatDateDisplay(r.insurance_expiry_date)}</td>
            <td>${AutoSure.escapeHTML(r.scanMethod || 'Scanner')}</td>
            <td>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="btn btn-secondary btn-sm" data-view-scan="${AutoSure.escapeHTML(r.id)}">View</button>
                <button type="button" class="btn btn-primary btn-sm" data-download-scan="${AutoSure.escapeHTML(r.id)}">Report</button>
                <button type="button" class="btn btn-danger btn-sm" data-delete-type="scan" data-delete-id="${AutoSure.escapeHTML(r.id)}">Delete</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');
  }

  function renderPremiumHistoryTable() {
    const tbody = document.getElementById('premiumHistoryTbody');
    if (!tbody) return;

    const sortDir = document.getElementById('historySortSelect')?.value || 'newest';
    let rows = getUserCalcs();

    rows.sort((a, b) => {
      const ta = new Date(a.calculatedAt).getTime();
      const tb = new Date(b.calculatedAt).getTime();
      return sortDir === 'oldest' ? ta - tb : tb - ta;
    });

    if (rows.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;padding:24px;">No previous premium calculations saved.</td></tr>';
      return;
    }

    tbody.innerHTML = rows
      .map(
        (c) => `
        <tr>
          <td>${AutoSure.formatDateTimeDisplay(c.calculatedAt)}</td>
          <td>${AutoSure.escapeHTML(c.vehicleType)} (${AutoSure.escapeHTML(c.fuelType)})</td>
          <td>${AutoSure.escapeHTML(c.insuranceType)}</td>
          <td>${AutoSure.formatCurrencyINR(c.idv)}</td>
          <td><strong>${AutoSure.formatCurrencyINR(c.totalPremium)}</strong></td>
          <td>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="btn btn-primary btn-sm" data-download-calc="${AutoSure.escapeHTML(c.id)}">Report</button>
              <button type="button" class="btn btn-danger btn-sm" data-delete-type="calc" data-delete-id="${AutoSure.escapeHTML(c.id)}">Delete</button>
            </div>
          </td>
        </tr>
      `
      )
      .join('');
  }

  function openScanDetailsModal(id) {
    const item = getUserScans().find((s) => s.id === id);
    if (!item) return;

    const live = AutoSure.findVehicle(item.vehicle_number);
    const merged = live ? { ...item, ...live } : item;

    document.getElementById('historyDetailBody').innerHTML = `
      <div class="result-meta-grid" style="margin-top:0;">
        <div class="result-meta-item"><span>Vehicle Number</span><strong class="mono">${AutoSure.escapeHTML(merged.vehicle_number)}</strong></div>
        <div class="result-meta-item"><span>Scan Date</span><strong>${AutoSure.formatDateTimeDisplay(item.scannedAt)}</strong></div>
        <div class="result-meta-item"><span>Insurance Status</span><strong>${AutoSure.escapeHTML(merged.insurance_status)}</strong></div>
        <div class="result-meta-item"><span>Expiry Date</span><strong>${AutoSure.formatDateDisplay(merged.insurance_expiry_date)}</strong></div>
        <div class="result-meta-item"><span>Vehicle Type</span><strong>${AutoSure.escapeHTML(merged.vehicle_type || 'Unknown')}</strong></div>
        <div class="result-meta-item"><span>Registration</span><strong>${AutoSure.escapeHTML(merged.registration_status || 'Unknown')}</strong></div>
        <div class="result-meta-item"><span>Policy Number</span><strong class="mono">${AutoSure.escapeHTML(merged.policy_number || 'Not Available')}</strong></div>
        <div class="result-meta-item"><span>Insurer</span><strong>${AutoSure.escapeHTML(merged.insurer_name || 'Not Available')}</strong></div>
      </div>
    `;
    document.getElementById('historyDetailModal').classList.remove('hidden');
  }

  function downloadScanReport(id) {
    const item = getUserScans().find((s) => s.id === id);
    if (!item) return;
    const live = AutoSure.findVehicle(item.vehicle_number);
    const r = live ? { ...item, ...live } : item;

    const text = [
      'AUTOSURE AI - VEHICLE INSURANCE VERIFICATION REPORT (DEMO)',
      '==========================================================',
      `Vehicle Number:      ${r.vehicle_number}`,
      `Scanned At:          ${AutoSure.formatDateTimeDisplay(item.scannedAt)}`,
      `Vehicle Type:        ${r.vehicle_type || 'Unknown'}`,
      `Registration Status: ${r.registration_status || 'Unknown'}`,
      `Insurance Status:    ${r.insurance_status}`,
      `Expiry Date:         ${AutoSure.formatDateDisplay(r.insurance_expiry_date)}`,
      `Policy Number:       ${r.policy_number || 'Not Available'}`,
      `Insurance Company:   ${r.insurer_name || 'Not Available'}`,
      '==========================================================',
      'NOTE: Generated from AutoSure AI browser demo dataset.'
    ].join('\n');

    AutoSure.downloadFile(`autosure-scan-${r.vehicle_number}.txt`, text, 'text/plain;charset=utf-8');
  }

  function downloadCalcReport(id) {
    const c = getUserCalcs().find((item) => item.id === id);
    if (!c) return;
    const text = [
      'AUTOSURE AI - SAVED PREMIUM ESTIMATE REPORT (DEMO)',
      '==================================================',
      `Calculated At:  ${AutoSure.formatDateTimeDisplay(c.calculatedAt)}`,
      `Vehicle:        ${c.vehicleType} (${c.fuelType}, Age ${c.age} yr, ${c.cc} cc)`,
      `IDV Value:      ${AutoSure.formatCurrencyINR(c.idv)}`,
      `Plan Type:      ${c.insuranceType}`,
      `Base Premium:   ${AutoSure.formatCurrencyINR(c.basePremium)}`,
      `Add-ons:        ${AutoSure.formatCurrencyINR(c.addons)}`,
      `Tax (18% GST):  ${AutoSure.formatCurrencyINR(c.tax)}`,
      `Total Estimate: ${AutoSure.formatCurrencyINR(c.totalPremium)}`,
      '=================================================='
    ].join('\n');
    AutoSure.downloadFile(`autosure-premium-${c.id}.txt`, text, 'text/plain;charset=utf-8');
  }

  async function initHistoryPage() {
    const scanTbody = document.getElementById('scanHistoryTbody');
    if (!scanTbody) return;

    const session = AutoSure.requireUser();
    if (!session) return;
    currentUserEmail = session.email;

    await AutoSure.initDataset();

    renderScanHistoryTable();
    renderPremiumHistoryTable();

    document.getElementById('historySearchInput').addEventListener('input', renderScanHistoryTable);
    document.getElementById('historyStatusFilter').addEventListener('change', renderScanHistoryTable);
    document.getElementById('historySortSelect').addEventListener('change', function () {
      renderScanHistoryTable();
      renderPremiumHistoryTable();
    });

    // Tab switching
    const tabScans = document.getElementById('tabScansBtn');
    const tabCalcs = document.getElementById('tabCalcsBtn');
    const panelScans = document.getElementById('scansHistoryPanel');
    const panelCalcs = document.getElementById('calcsHistoryPanel');

    tabScans.addEventListener('click', function () {
      tabScans.classList.add('active');
      tabCalcs.classList.remove('active');
      panelScans.classList.remove('hidden');
      panelCalcs.classList.add('hidden');
    });

    tabCalcs.addEventListener('click', function () {
      tabCalcs.classList.add('active');
      tabScans.classList.remove('active');
      panelCalcs.classList.remove('hidden');
      panelScans.classList.add('hidden');
    });

    // Action delegation
    document.addEventListener('click', function (e) {
      const viewBtn = e.target.closest('[data-view-scan]');
      const dlScanBtn = e.target.closest('[data-download-scan]');
      const dlCalcBtn = e.target.closest('[data-download-calc]');
      const delBtn = e.target.closest('[data-delete-id]');

      if (viewBtn) openScanDetailsModal(viewBtn.getAttribute('data-view-scan'));
      else if (dlScanBtn) downloadScanReport(dlScanBtn.getAttribute('data-download-scan'));
      else if (dlCalcBtn) downloadCalcReport(dlCalcBtn.getAttribute('data-download-calc'));
      else if (delBtn) {
        pendingDeleteTarget = {
          type: delBtn.getAttribute('data-delete-type'),
          id: delBtn.getAttribute('data-delete-id')
        };
        document.getElementById('historyDeleteModal').classList.remove('hidden');
      }
    });

    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', function () {
        document.getElementById(btn.getAttribute('data-close-modal')).classList.add('hidden');
      });
    });

    document.getElementById('confirmHistoryDeleteBtn').addEventListener('click', function () {
      if (!pendingDeleteTarget) return;
      if (pendingDeleteTarget.type === 'scan') {
        const list = AutoSure.readJSON(AutoSure.STORAGE_KEYS.USER_SCAN_HISTORY, []);
        AutoSure.writeJSON(
          AutoSure.STORAGE_KEYS.USER_SCAN_HISTORY,
          list.filter((item) => item.id !== pendingDeleteTarget.id)
        );
        renderScanHistoryTable();
      } else {
        const list = AutoSure.readJSON(AutoSure.STORAGE_KEYS.USER_PREMIUM_HISTORY, []);
        AutoSure.writeJSON(
          AutoSure.STORAGE_KEYS.USER_PREMIUM_HISTORY,
          list.filter((item) => item.id !== pendingDeleteTarget.id)
        );
        renderPremiumHistoryTable();
      }
      document.getElementById('historyDeleteModal').classList.add('hidden');
      pendingDeleteTarget = null;
      AutoSure.showToast('Record deleted from your history.', 'warning');
    });
  }

  document.addEventListener('DOMContentLoaded', initHistoryPage);
})(window, document);
