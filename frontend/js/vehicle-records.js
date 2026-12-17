/* ==========================================================================
   AutoSure AI - Admin Vehicle Records Table, Search, Filter, Edit & Export
   ========================================================================== */

(function (window, document) {
  'use strict';

  let pendingDeletePlate = null;
  let editingPlate = null;

  function getFilteredAndSortedRecords() {
    const query = (document.getElementById('recordsSearchInput')?.value || '').trim().toLowerCase();
    const statusFilter = document.getElementById('recordsStatusFilter')?.value || 'ALL';
    const regFilter = document.getElementById('recordsRegFilter')?.value || 'ALL';
    const sortBy = document.getElementById('recordsSortSelect')?.value || 'updated_desc';

    let records = AutoSure.getDataset();

    if (query) {
      records = records.filter(
        (r) =>
          r.vehicle_number.toLowerCase().includes(query) ||
          (r.insurer_name || '').toLowerCase().includes(query) ||
          (r.policy_number || '').toLowerCase().includes(query)
      );
    }

    if (statusFilter !== 'ALL') {
      records = records.filter((r) => r.insurance_status === statusFilter);
    }

    if (regFilter !== 'ALL') {
      records = records.filter((r) => r.registration_status === regFilter);
    }

    records.sort((a, b) => {
      if (sortBy === 'expiry_asc') {
        const da = a.insurance_expiry_date ? new Date(a.insurance_expiry_date).getTime() : Number.MAX_SAFE_INTEGER;
        const db = b.insurance_expiry_date ? new Date(b.insurance_expiry_date).getTime() : Number.MAX_SAFE_INTEGER;
        return da - db;
      }
      if (sortBy === 'expiry_desc') {
        const da = a.insurance_expiry_date ? new Date(a.insurance_expiry_date).getTime() : -1;
        const db = b.insurance_expiry_date ? new Date(b.insurance_expiry_date).getTime() : -1;
        return db - da;
      }
      return new Date(b.last_updated).getTime() - new Date(a.last_updated).getTime();
    });

    return records;
  }

  function renderRecordsTable() {
    const tbody = document.getElementById('vehicleRecordsTbody');
    const countLabel = document.getElementById('recordsCountLabel');
    if (!tbody) return;

    const records = getFilteredAndSortedRecords();
    if (countLabel) countLabel.textContent = `Showing ${records.length} record(s)`;

    if (records.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:24px;">No matching vehicle records found.</td></tr>`;
      return;
    }

    tbody.innerHTML = records
      .map((v) => {
        const insCls = AutoSure.getStatusBadgeClass(v.insurance_status);
        const regCls = v.registration_status === 'Registered' ? 'badge-registered' : 'badge-unregistered';
        return `
          <tr>
            <td class="mono"><strong>${AutoSure.escapeHTML(v.vehicle_number)}</strong></td>
            <td>${AutoSure.escapeHTML(v.vehicle_type)}</td>
            <td><span class="badge ${regCls}">${AutoSure.escapeHTML(v.registration_status)}</span></td>
            <td><span class="badge ${insCls}">${AutoSure.escapeHTML(v.insurance_status)}</span></td>
            <td>${AutoSure.formatDateDisplay(v.insurance_expiry_date)}</td>
            <td>${AutoSure.escapeHTML(v.insurer_name || 'Not Available')}</td>
            <td>${AutoSure.formatDateTimeDisplay(v.last_updated)}</td>
            <td>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <button type="button" class="btn btn-secondary btn-sm" data-view-plate="${AutoSure.escapeHTML(v.vehicle_number)}">View</button>
                <button type="button" class="btn btn-primary btn-sm" data-edit-plate="${AutoSure.escapeHTML(v.vehicle_number)}">Edit</button>
                <button type="button" class="btn btn-danger btn-sm" data-delete-plate="${AutoSure.escapeHTML(v.vehicle_number)}">Delete</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');
  }

  function openViewModal(plate) {
    const v = AutoSure.findVehicle(plate);
    if (!v) return;
    const modal = document.getElementById('viewRecordModal');
    const body = document.getElementById('viewRecordBody');
    const days = AutoSure.getDaysRemaining(v.insurance_expiry_date);

    body.innerHTML = `
      <div class="result-meta-grid" style="margin-top:0;">
        <div class="result-meta-item"><span>Vehicle Number</span><strong class="mono">${AutoSure.escapeHTML(v.vehicle_number)}</strong></div>
        <div class="result-meta-item"><span>Vehicle Type</span><strong>${AutoSure.escapeHTML(v.vehicle_type)}</strong></div>
        <div class="result-meta-item"><span>Registration</span><strong>${AutoSure.escapeHTML(v.registration_status)}</strong></div>
        <div class="result-meta-item"><span>Insurance Status</span><strong>${AutoSure.escapeHTML(v.insurance_status)}</strong></div>
        <div class="result-meta-item"><span>Expiry Date</span><strong>${AutoSure.formatDateDisplay(v.insurance_expiry_date)}</strong></div>
        <div class="result-meta-item"><span>Days Remaining</span><strong>${days !== null ? days + ' day(s)' : 'Unavailable'}</strong></div>
        <div class="result-meta-item"><span>Policy Number</span><strong class="mono">${AutoSure.escapeHTML(v.policy_number || 'Not Available')}</strong></div>
        <div class="result-meta-item"><span>Insurance Company</span><strong>${AutoSure.escapeHTML(v.insurer_name || 'Not Available')}</strong></div>
      </div>
      <div class="demo-cred-box" style="margin-top:16px;">
        <strong>Dataset Source:</strong> ${AutoSure.escapeHTML(v.source || 'DEMO DATA')} <br/>
        <strong>Last Updated:</strong> ${AutoSure.formatDateTimeDisplay(v.last_updated)}
      </div>
    `;
    modal.classList.remove('hidden');
  }

  function openEditModal(plate) {
    const v = AutoSure.findVehicle(plate);
    if (!v) return;
    editingPlate = v.vehicle_number;

    document.getElementById('editPlateDisplay').textContent = v.vehicle_number;
    document.getElementById('editVehicleType').value = v.vehicle_type;
    document.getElementById('editRegStatus').value = v.registration_status;
    document.getElementById('editExpiryDate').value = v.insurance_expiry_date || '';
    document.getElementById('editPolicyNumber').value = v.policy_number || '';
    document.getElementById('editInsurerName').value = v.insurer_name || '';
    document.getElementById('editUnverifiedCheck').checked = !v.verified;

    updateEditStatusBadge();
    document.getElementById('editRecordModal').classList.remove('hidden');
  }

  function updateEditStatusBadge() {
    const unverified = document.getElementById('editUnverifiedCheck').checked;
    const expiry = document.getElementById('editExpiryDate').value;
    const preview = document.getElementById('editStatusPreview');
    const calc = AutoSure.calculateInsuranceStatus(expiry, !unverified && Boolean(expiry));
    const cls = AutoSure.getStatusBadgeClass(calc.status);
    preview.innerHTML = `<span class="badge ${cls}">Calculated Status: ${calc.status}</span>`;
  }

  function openDeleteModal(plate) {
    pendingDeletePlate = plate;
    document.getElementById('deletePlateName').textContent = plate;
    document.getElementById('deleteConfirmModal').classList.remove('hidden');
  }

  function exportFilteredCSV() {
    const records = getFilteredAndSortedRecords();
    const header = 'vehicle_number,vehicle_type,registration_status,insurance_status,insurance_expiry_date,policy_number,insurer_name,last_updated';
    const lines = records.map((r) =>
      [
        r.vehicle_number,
        r.vehicle_type,
        r.registration_status,
        r.insurance_status,
        r.insurance_expiry_date || '',
        `"${(r.policy_number || '').replace(/"/g, '""')}"`,
        `"${(r.insurer_name || '').replace(/"/g, '""')}"`,
        r.last_updated
      ].join(',')
    );
    AutoSure.downloadFile('autosure-vehicle-records.csv', [header].concat(lines).join('\n'), 'text/csv;charset=utf-8');
    AutoSure.showToast(`Exported ${records.length} records to CSV.`, 'success');
  }

  async function initVehicleRecordsPage() {
    const tbody = document.getElementById('vehicleRecordsTbody');
    if (!tbody) return;

    const session = AutoSure.requireAdmin();
    if (!session) return;
    await AutoSure.initDataset();

    const adminNameEl = document.getElementById('adminSessionName');
    if (adminNameEl) adminNameEl.textContent = `${session.displayName} (${session.adminId})`;

    renderRecordsTable();

    document.getElementById('recordsSearchInput').addEventListener('input', renderRecordsTable);
    document.getElementById('recordsStatusFilter').addEventListener('change', renderRecordsTable);
    document.getElementById('recordsRegFilter').addEventListener('change', renderRecordsTable);
    document.getElementById('recordsSortSelect').addEventListener('change', renderRecordsTable);
    document.getElementById('exportRecordsCsvBtn').addEventListener('click', exportFilteredCSV);

    tbody.addEventListener('click', function (e) {
      const viewBtn = e.target.closest('[data-view-plate]');
      const editBtn = e.target.closest('[data-edit-plate]');
      const delBtn = e.target.closest('[data-delete-plate]');

      if (viewBtn) openViewModal(viewBtn.getAttribute('data-view-plate'));
      else if (editBtn) openEditModal(editBtn.getAttribute('data-edit-plate'));
      else if (delBtn) openDeleteModal(delBtn.getAttribute('data-delete-plate'));
    });

    // Modal close handlers
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', function () {
        const id = btn.getAttribute('data-close-modal');
        document.getElementById(id).classList.add('hidden');
      });
    });

    document.getElementById('editExpiryDate').addEventListener('change', updateEditStatusBadge);
    document.getElementById('editUnverifiedCheck').addEventListener('change', updateEditStatusBadge);

    document.getElementById('editRecordForm').addEventListener('submit', function (e) {
      e.preventDefault();
      if (!editingPlate) return;

      const unverified = document.getElementById('editUnverifiedCheck').checked;
      const expiry = unverified ? '' : AutoSure.toISODate(document.getElementById('editExpiryDate').value);
      const calc = AutoSure.calculateInsuranceStatus(expiry, !unverified && Boolean(expiry));

      const updated = {
        vehicle_number: editingPlate,
        vehicle_type: document.getElementById('editVehicleType').value,
        registration_status: document.getElementById('editRegStatus').value,
        insurance_status: calc.status,
        insurance_expiry_date: expiry,
        policy_number: document.getElementById('editPolicyNumber').value.trim(),
        insurer_name: document.getElementById('editInsurerName').value.trim(),
        verified: !unverified && Boolean(expiry),
        source: 'DEMO DATA (Admin Edited)'
      };

      AutoSure.upsertVehicle(updated);
      AutoSure.logAdminActivity(
        'Edited Vehicle Record',
        `Updated ${editingPlate}: ${updated.registration_status}, ${updated.insurance_status}.`
      );
      document.getElementById('editRecordModal').classList.add('hidden');
      renderRecordsTable();
      AutoSure.showToast(`Updated ${editingPlate} (${calc.status}).`, 'success');
    });

    document.getElementById('confirmDeleteBtn').addEventListener('click', function () {
      if (!pendingDeletePlate) return;
      AutoSure.deleteVehicle(pendingDeletePlate);
      AutoSure.logAdminActivity('Deleted Vehicle Record', `Removed ${pendingDeletePlate} from shared dataset.`);
      document.getElementById('deleteConfirmModal').classList.add('hidden');
      AutoSure.showToast(`Deleted ${pendingDeletePlate}.`, 'warning');
      pendingDeletePlate = null;
      renderRecordsTable();
    });
  }

  document.addEventListener('DOMContentLoaded', initVehicleRecordsPage);
})(window, document);
