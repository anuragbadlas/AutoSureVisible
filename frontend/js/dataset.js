/* ==========================================================================
   AutoSure AI - Admin Kaggle CSV Dataset Upload, Mapping & Validation
   PATCHED:
   - Import uses AutoSure.upsertVehiclesBulk (one load, one save)
   - Preview lookups use a Map (fast)
   - Success is shown only if data was really saved
   - Safe storage helpers, file/row limits, input reset, keyboard support
   Requires the patched main.js
   ========================================================================== */

(function (window, document) {
  'use strict';

  const MAX_CSV_BYTES = 5 * 1024 * 1024; // 5 MB
  const MAX_CSV_ROWS = 5000;
  const PREVIEW_ROWS = 100;

  const TARGET_FIELDS = [
    { key: 'vehicle_number', label: 'Vehicle Number (Required)', aliases: ['vehicle_number', 'vehiclenumber', 'reg_no', 'regno', 'registration_number', 'plate', 'number_plate', 'vehicle_no'] },
    { key: 'vehicle_type', label: 'Vehicle Type (Car/Bike/Other)', aliases: ['vehicle_type', 'vehicletype', 'type', 'category', 'vehicle_class', 'class'] },
    { key: 'registration_status', label: 'Registration Status', aliases: ['registration_status', 'reg_status', 'rto_status'] },
    { key: 'insurance_status', label: 'Insurance Status (reference only)', aliases: ['insurance_status', 'ins_status', 'status'] },
    { key: 'insurance_expiry_date', label: 'Insurance Expiry Date', aliases: ['insurance_expiry_date', 'expiry_date', 'expiry', 'policy_expiry', 'valid_upto', 'insurance_expiry'] },
    { key: 'policy_number', label: 'Policy Number', aliases: ['policy_number', 'policy_no', 'policyno', 'policy_id'] },
    { key: 'insurer_name', label: 'Insurance Company', aliases: ['insurer_name', 'insurance_company', 'insurer', 'company', 'provider'] }
  ];

  let parsedCSV = { headers: [], records: [] };
  let evaluatedRows = [];

  function normalizeHeaderKey(h) {
    return String(h || '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '');
  }

  function guessMapping(headers) {
    const mapping = {};
    TARGET_FIELDS.forEach((field) => {
      const match = headers.find((h) => {
        const norm = normalizeHeaderKey(h);
        return field.aliases.includes(norm) || norm.includes(field.key);
      });
      mapping[field.key] = match || '';
    });
    return mapping;
  }

  function normalizeVehicleType(val) {
    const str = String(val || '').toLowerCase();
    if (str.includes('bike') || str.includes('two') || str.includes('motorcycle') || str.includes('scooter')) {
      return 'Bike';
    }
    if (str.includes('car') || str.includes('four') || str.includes('suv') || str.includes('sedan') || str.includes('hatchback')) {
      return 'Car';
    }
    return str ? 'Other' : 'Car';
  }

  function normalizeRegistrationStatus(val) {
    const str = String(val || '').toLowerCase();
    if (str.includes('unreg') || str === 'no' || str === 'false' || str === '0') {
      return 'Unregistered';
    }
    return 'Registered';
  }

  function setText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = String(value);
  }

  function renderMappingControls(headers, currentMap) {
    const container = document.getElementById('csvMappingGrid');
    if (!container) return;

    container.innerHTML = TARGET_FIELDS.map((field) => {
      const options = [`<option value="">-- Not Available in CSV --</option>`]
        .concat(
          headers.map((h) => {
            const selected = currentMap[field.key] === h ? 'selected' : '';
            return `<option value="${AutoSure.escapeHTML(h)}" ${selected}>${AutoSure.escapeHTML(h)}</option>`;
          })
        )
        .join('');

      return `
        <div class="form-group">
          <label for="map_${field.key}">${AutoSure.escapeHTML(field.label)}</label>
          <select id="map_${field.key}" data-map-field="${field.key}">
            ${options}
          </select>
        </div>
      `;
    }).join('');
  }

  function getSelectedMapping() {
    const map = {};
    TARGET_FIELDS.forEach((f) => {
      const sel = document.getElementById(`map_${f.key}`);
      map[f.key] = sel ? sel.value : '';
    });
    return map;
  }

  function evaluateCSVRows() {
    const map = getSelectedMapping();
    const toggle = document.getElementById('updateExistingToggle');
    const updateExisting = toggle ? toggle.checked : true;
    const seenInFile = new Set();

    // FIX: load the dataset ONCE (not once per row)
    const existingMap = new Map(AutoSure.getDataset().map((r) => [r.vehicle_number, r]));

    let newValidCount = 0;
    let updateCount = 0;
    let missingInsuranceCount = 0;
    let invalidCount = 0;

    evaluatedRows = parsedCSV.records.map((raw, index) => {
      const rawPlate = map.vehicle_number ? raw[map.vehicle_number] : '';
      const cleanPlate = AutoSure.normalizeVehicleNumber(rawPlate);

      const issues = [];
      let state = 'valid'; // 'valid' | 'update' | 'invalid'

      if (!map.vehicle_number) {
        issues.push('Vehicle Number column is not mapped');
        state = 'invalid';
      } else if (!cleanPlate) {
        issues.push('Missing vehicle number');
        state = 'invalid';
      } else if (!AutoSure.isValidVehicleNumber(cleanPlate)) {
        issues.push('Invalid registration format');
        state = 'invalid';
      } else if (seenInFile.has(cleanPlate)) {
        issues.push('Duplicate inside CSV');
        state = 'invalid';
      }

      if (cleanPlate) seenInFile.add(cleanPlate);

      if (state !== 'invalid' && existingMap.has(cleanPlate)) {
        if (updateExisting) {
          state = 'update';
        } else {
          state = 'invalid';
          issues.push('Already exists in dataset (skip)');
        }
      }

      const rawExpiry = map.insurance_expiry_date ? raw[map.insurance_expiry_date] : '';
      const isoExpiry = AutoSure.toISODate(rawExpiry);
      const hasInsuranceColumns = Boolean(map.insurance_expiry_date);
      let missingInsurance = false;

      if (!hasInsuranceColumns || !isoExpiry) {
        missingInsurance = true;
        if (rawExpiry && !isoExpiry) {
          issues.push('Unreadable/missing expiry date → marked unverified');
        } else {
          issues.push('Insurance info unavailable → marked No Record Found');
        }
      }

      const calc = AutoSure.calculateInsuranceStatus(isoExpiry, !missingInsurance);
      const normalizedRecord = {
        vehicle_number: cleanPlate || rawPlate || `ROW-${index + 1}`,
        vehicle_type: normalizeVehicleType(map.vehicle_type ? raw[map.vehicle_type] : ''),
        registration_status: normalizeRegistrationStatus(
          map.registration_status ? raw[map.registration_status] : ''
        ),
        insurance_status: calc.status,
        insurance_expiry_date: !missingInsurance ? isoExpiry : '',
        policy_number: map.policy_number ? String(raw[map.policy_number] || '').trim() : '',
        insurer_name: map.insurer_name ? String(raw[map.insurer_name] || '').trim() : '',
        verified: !missingInsurance,
        source: 'DEMO DATA (CSV Import)'
      };

      if (state === 'invalid') invalidCount++;
      else if (state === 'update') {
        updateCount++;
        if (missingInsurance) missingInsuranceCount++;
      } else {
        newValidCount++;
        if (missingInsurance) missingInsuranceCount++;
      }

      return {
        rowNumber: index + 1,
        state,
        missingInsurance,
        issues,
        record: normalizedRecord
      };
    });

    setText('csvTotalRows', evaluatedRows.length);
    setText('csvValidCount', newValidCount);
    setText('csvUpdateCount', updateCount);
    setText('csvMissingInsCount', missingInsuranceCount);
    setText('csvInvalidCount', invalidCount);

    const importBtn = document.getElementById('importCsvBtn');
    if (importBtn) {
      importBtn.disabled = newValidCount + updateCount === 0;
    }

    renderPreviewTable();
  }

  function renderPreviewTable() {
    const tbody = document.getElementById('csvPreviewTbody');
    if (!tbody) return;

    if (evaluatedRows.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7">No rows parsed from CSV.</td></tr>';
      return;
    }

    const previewSlice = evaluatedRows.slice(0, PREVIEW_ROWS);
    const rowsHTML = previewSlice
      .map((item) => {
        const r = item.record;
        let rowBadge = '<span class="badge badge-insured">Valid (New)</span>';
        if (item.state === 'update') {
          rowBadge = '<span class="badge badge-expiring">Update Existing</span>';
        } else if (item.state === 'invalid') {
          rowBadge = '<span class="badge badge-expired">Invalid / Skip</span>';
        }

        const insBadge = `<span class="badge ${AutoSure.getStatusBadgeClass(r.insurance_status)}">${AutoSure.escapeHTML(r.insurance_status)}</span>`;

        return `
          <tr>
            <td>${item.rowNumber}</td>
            <td class="mono"><strong>${AutoSure.escapeHTML(r.vehicle_number)}</strong></td>
            <td>${AutoSure.escapeHTML(r.vehicle_type)}</td>
            <td>${AutoSure.escapeHTML(r.registration_status)}</td>
            <td>${insBadge}</td>
            <td>${r.insurance_expiry_date ? AutoSure.formatDateDisplay(r.insurance_expiry_date) : 'Missing'}</td>
            <td>
              ${rowBadge}
              ${item.issues.length ? `<div style="font-size:0.76rem;color:var(--text-muted);margin-top:4px;">${AutoSure.escapeHTML(item.issues.join('; '))}</div>` : ''}
            </td>
          </tr>
        `;
      })
      .join('');

    // Tell the admin when only part of the rows are shown
    const noteRow =
      evaluatedRows.length > PREVIEW_ROWS
        ? `<tr><td colspan="7" style="text-align:center;color:var(--text-muted);">
             Showing the first ${PREVIEW_ROWS} of ${evaluatedRows.length} rows. All valid rows will be imported.
           </td></tr>`
        : '';

    tbody.innerHTML = rowsHTML + noteRow;
  }

  function handleCSVFile(file) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv')) {
      AutoSure.showToast('Please select a valid .csv file.', 'error');
      return;
    }
    if (file.size > MAX_CSV_BYTES) {
      AutoSure.showToast('CSV is too large. Please upload a file under 5 MB.', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = function (e) {
      const parsed = AutoSure.parseCSV(e.target.result);

      if (parsed.headers.length === 0 || parsed.records.length === 0) {
        AutoSure.showToast('CSV file appears empty or missing data rows.', 'error');
        return;
      }

      let truncated = false;
      if (parsed.records.length > MAX_CSV_ROWS) {
        parsed.records = parsed.records.slice(0, MAX_CSV_ROWS);
        truncated = true;
      }
      parsedCSV = parsed;

      setText(
        'csvFileNameLabel',
        `${file.name} (${parsedCSV.records.length} rows${truncated ? `, limited to first ${MAX_CSV_ROWS}` : ''})`
      );
      document.getElementById('csvWorkspaceSection').classList.remove('hidden');
      document.getElementById('csvImportResult').classList.add('hidden');

      const guessed = guessMapping(parsedCSV.headers);
      renderMappingControls(parsedCSV.headers, guessed);
      evaluateCSVRows();

      if (truncated) {
        AutoSure.showToast(`Only the first ${MAX_CSV_ROWS} rows were loaded.`, 'warning');
      }
    };
    reader.onerror = function () {
      AutoSure.showToast('Could not read this file. Please try again.', 'error');
    };
    reader.readAsText(file);
  }

  function resetWorkspaceAfterImport() {
    parsedCSV = { headers: [], records: [] };
    evaluatedRows = [];
    const workspace = document.getElementById('csvWorkspaceSection');
    if (workspace) workspace.classList.add('hidden');
  }

  function importEvaluatedRecords() {
    const importable = evaluatedRows.filter((item) => item.state === 'valid' || item.state === 'update');
    if (importable.length === 0) return;

    const resultBox = document.getElementById('csvImportResult');

    // FIX: one load + one save for the whole file
    const res = AutoSure.upsertVehiclesBulk(importable.map((item) => item.record));

    if (!res.saved) {
      resultBox.className = 'alert-box alert-error';
      resultBox.textContent =
        'Import failed: browser storage is full or blocked, so nothing was saved. ' +
        'Try a smaller CSV or clear old site data.';
      resultBox.classList.remove('hidden');
      return;
    }

    // FIX: safe helpers for the import counter
    const prevTotal = AutoSure.readNumber(AutoSure.STORAGE_KEYS.ADMIN_IMPORT_COUNT, 0);
    AutoSure.writeRaw(AutoSure.STORAGE_KEYS.ADMIN_IMPORT_COUNT, prevTotal + res.added + res.updated);

    const skipped = evaluatedRows.length - importable.length;
    AutoSure.logAdminActivity(
      'CSV Dataset Import',
      `Imported ${res.added} new vehicle(s) and updated ${res.updated} existing record(s). Skipped ${skipped} invalid/duplicate row(s).`
    );

    resultBox.className = 'alert-box alert-success';
    resultBox.innerHTML = `
      <strong>Import Successful!</strong> Added <strong>${res.added}</strong> new DEMO DATA records and updated
      <strong>${res.updated}</strong> existing records. Skipped <strong>${skipped}</strong> row(s).
      Normal User verification results now reflect these changes.
    `;
    resultBox.classList.remove('hidden');

    AutoSure.showToast(`Imported ${res.added + res.updated} vehicle records!`, 'success');

    // FIX: reset so the same file cannot be imported twice by accident
    resetWorkspaceAfterImport();
  }

  function downloadSampleKaggleCSV() {
    const sampleCSV = [
      'Reg_No,Vehicle_Class,Registration_Status,Policy_Expiry,Policy_No,Insurer',
      'MH14XY7788,Car,Registered,2027-09-30,POL-KAG-101,HDFC ERGO General Insurance',
      'DL08AB4321,Bike,Registered,2026-12-26,POL-KAG-102,Acko General Insurance',
      'KA05CD9090,Car,Registered,,,',
      'TN10EF1122,Other,Unregistered,2026-02-15,POL-KAG-104,SBI General Insurance',
      'INVALID_PLATE,Car,Registered,2027-01-01,POL-BAD,Unknown'
    ].join('\n');
    AutoSure.downloadFile('autosure-kaggle-sample.csv', sampleCSV, 'text/csv;charset=utf-8');
  }

  async function initDatasetUploadPage() {
    const dropzone = document.getElementById('csvDropzone');
    if (!dropzone) return;

    const session = AutoSure.requireAdmin();
    if (!session) return;
    await AutoSure.initDataset();

    const adminNameEl = document.getElementById('adminSessionName');
    if (adminNameEl) adminNameEl.textContent = `${session.displayName} (${session.adminId})`;

    const fileInput = document.getElementById('csvFileInput');
    const browseBtn = document.getElementById('browseCsvBtn');

    browseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      fileInput.click();
    });

    dropzone.addEventListener('click', (e) => {
      if (e.target === fileInput) return;
      fileInput.click();
    });

    // Keyboard support (Enter / Space) when the dropzone itself is focused
    dropzone.addEventListener('keydown', (e) => {
      if (e.target !== dropzone) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        fileInput.click();
      }
    });

    dropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      dropzone.classList.add('drag-over');
    });

    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('drag-over'));

    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('drag-over');
      if (e.dataTransfer.files && e.dataTransfer.files[0]) {
        handleCSVFile(e.dataTransfer.files[0]);
      }
    });

    fileInput.addEventListener('change', () => {
      if (fileInput.files && fileInput.files[0]) {
        handleCSVFile(fileInput.files[0]);
      }
      // FIX: allow selecting the same file again
      fileInput.value = '';
    });

    document.getElementById('csvMappingGrid').addEventListener('change', evaluateCSVRows);
    document.getElementById('updateExistingToggle').addEventListener('change', evaluateCSVRows);
    document.getElementById('importCsvBtn').addEventListener('click', importEvaluatedRecords);
    document.getElementById('downloadSampleCsvBtn').addEventListener('click', downloadSampleKaggleCSV);
  }

  document.addEventListener('DOMContentLoaded', initDatasetUploadPage);
})(window, document);