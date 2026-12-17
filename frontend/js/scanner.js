/* ==========================================================================
   AutoSure AI - Normal User Vehicle Scanner, CSV Lookup & 20 Insurer Cards
   PATCHED:
   - No more random plate for unreadable images
   - CSV lookup loads dataset once (Map) and saves history once
   - Recommendation blocks capped so big CSVs do not freeze the page
   - File inputs reset so the same file can be chosen again
   - Size / row limits, keyboard support, safe history saving
   Requires the patched main.js
   ========================================================================== */

(function (window, document) {
  'use strict';

  const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB
  const MAX_CSV_ROWS = 2000;
  const MAX_RECOMMENDATION_BLOCKS = 10;
  const HISTORY_LIMIT = 120;

  let lastSingleLookupResult = null;
  let lastCsvNeedsAction = [];

  /* ------------------------------------------------------------------------
     History saving (batched - one read, one write)
     ------------------------------------------------------------------------ */

  function saveUserScanHistoryBatch(entries) {
    const user = AutoSure.getUserSession();
    if (!user || !entries || entries.length === 0) return true;

    const allHistory = AutoSure.readJSON(AutoSure.STORAGE_KEYS.USER_SCAN_HISTORY, []);
    const nowIso = new Date().toISOString();

    // Newest entry must end up first, so add in reverse order
    for (let i = entries.length - 1; i >= 0; i--) {
      allHistory.unshift({
        id: 'SCN-' + Date.now() + '-' + Math.floor(Math.random() * 100000) + '-' + i,
        userEmail: user.email,
        scannedAt: nowIso,
        ...entries[i]
      });
    }

    const okHistory = AutoSure.writeJSON(
      AutoSure.STORAGE_KEYS.USER_SCAN_HISTORY,
      allHistory.slice(0, HISTORY_LIMIT)
    );

    // Save latest scanned vehicle per user for Health Score
    const latest = entries[0];
    const lastMap = AutoSure.readJSON(AutoSure.STORAGE_KEYS.USER_LAST_SCAN, {});
    lastMap[user.email] = {
      vehicle_number: latest.vehicle_number,
      scannedAt: nowIso,
      foundInDataset: latest.foundInDataset
    };
    const okLast = AutoSure.writeJSON(AutoSure.STORAGE_KEYS.USER_LAST_SCAN, lastMap);

    return okHistory === true && okLast === true;
  }

  function saveUserScanHistory(entry) {
    return saveUserScanHistoryBatch([entry]);
  }

  /* ------------------------------------------------------------------------
     Lookup
     ------------------------------------------------------------------------ */

  // datasetMap is optional (Map of plate -> record). Used for fast CSV lookups.
  function lookupVehicleRecord(rawPlate, datasetMap) {
    const clean = AutoSure.normalizeVehicleNumber(rawPlate);
    const match = datasetMap ? datasetMap.get(clean) || null : AutoSure.findVehicle(clean);

    if (!match) {
      return {
        vehicle_number: clean,
        vehicle_type: 'Unknown',
        registration_status: 'Unknown',
        insurance_status: 'No Record Found',
        insurance_expiry_date: '',
        policy_number: '',
        insurer_name: '',
        verified: false,
        daysRemaining: null,
        foundInDataset: false
      };
    }

    const calc = AutoSure.calculateInsuranceStatus(match.insurance_expiry_date, match.verified);
    return {
      ...match,
      insurance_status: calc.status,
      daysRemaining: calc.daysRemaining,
      foundInDataset: true
    };
  }

  function historyEntryFromResult(result, scanMethod) {
    return {
      vehicle_number: result.vehicle_number,
      vehicle_type: result.vehicle_type,
      registration_status: result.registration_status,
      insurance_status: result.insurance_status,
      insurance_expiry_date: result.insurance_expiry_date,
      policy_number: result.policy_number,
      insurer_name: result.insurer_name,
      daysRemaining: result.daysRemaining,
      foundInDataset: result.foundInDataset,
      scanMethod
    };
  }

  /* ------------------------------------------------------------------------
     Insurer cards
     ------------------------------------------------------------------------ */

  function getSortedInsurers(sortMode) {
    const list = AutoSure.INDIAN_INSURERS.slice();
    if (sortMode === 'price_asc') {
      list.sort((a, b) => a.startingPrice - b.startingPrice);
    } else if (sortMode === 'price_desc') {
      list.sort((a, b) => b.startingPrice - a.startingPrice);
    } else {
      list.sort((a, b) => a.rank - b.rank);
    }
    return list;
  }

  function renderInsurerCardsHTML(sortMode, vehicleNumber) {
    const insurers = getSortedInsurers(sortMode);
    return insurers
      .map(
        (ins) => `
        <article class="insurer-card">
          <div>
            <div class="insurer-rank-row">
              <span class="insurer-rank-pill">Trust Rank #${ins.rank}</span>
              <span class="insurer-csr">CSR: ${ins.csr}% (Demo)</span>
            </div>
            <h4 class="insurer-name" style="margin-top:10px;">${AutoSure.escapeHTML(ins.name)}</h4>
            <div class="insurer-price" style="margin:8px 0;">
              ${AutoSure.formatCurrencyINR(ins.startingPrice)} <small>/ yr (est.)</small>
            </div>
            <p class="insurer-coverage">${AutoSure.escapeHTML(ins.coverage)}</p>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:6px;">
            <span class="demo-pill">Illustrative</span>
            <a
              href="${AutoSure.escapeHTML(ins.url)}"
              target="_blank"
              rel="noopener noreferrer"
              class="btn btn-primary btn-sm"
              aria-label="Visit ${AutoSure.escapeHTML(ins.name)} website for ${AutoSure.escapeHTML(vehicleNumber)}"
            >
              Visit Website ↗
            </a>
          </div>
        </article>
      `
      )
      .join('');
  }

  function formatDaysText(result) {
    if (result.daysRemaining === null || result.daysRemaining === undefined) return 'Not Available';
    if (result.daysRemaining > 0) return `${result.daysRemaining} day(s) remaining`;
    if (result.daysRemaining === 0) return 'Expires today';
    return `Expired ${Math.abs(result.daysRemaining)} day(s) ago`;
  }

  /* ------------------------------------------------------------------------
     Single result
     ------------------------------------------------------------------------ */

  function renderSingleResult(result) {
    lastSingleLookupResult = result;
    const section = document.getElementById('singleScanResultSection');
    const banner = document.getElementById('singleResultBanner');
    const recoContainer = document.getElementById('singleRecommendationsContainer');
    if (!section || !banner || !recoContainer) return;

    section.classList.remove('hidden');

    let bannerClass = 'status-norecord';
    let headline = 'No verified insurance record found in the shared demo dataset.';
    if (result.insurance_status === 'Insured') {
      bannerClass = 'status-insured';
      headline = 'Your vehicle is insured. No action is required.';
    } else if (result.insurance_status === 'Expiring Soon') {
      bannerClass = 'status-expiring';
      headline = 'Insurance is expiring soon! Review renewal options below.';
    } else if (result.insurance_status === 'Expired') {
      bannerClass = 'status-expired';
      headline = 'Vehicle insurance has expired! Renew immediately using the options below.';
    }

    const badgeCls = AutoSure.getStatusBadgeClass(result.insurance_status);

    banner.className = `result-summary-banner ${bannerClass}`;
    banner.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
        <div>
          <span class="badge ${badgeCls}" style="margin-bottom:8px;">${AutoSure.escapeHTML(result.insurance_status)}</span>
          <h3 style="color:var(--dark-brown);">${AutoSure.escapeHTML(headline)}</h3>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <span class="demo-pill">${result.foundInDataset ? 'Shared Dataset Match' : 'Not in Dataset'}</span>
          <a href="pages/health-score.html" class="btn btn-dark btn-sm">View Health Score →</a>
        </div>
      </div>

      <div class="result-meta-grid">
        <div class="result-meta-item">
          <span>Vehicle Number</span>
          <strong class="mono">${AutoSure.escapeHTML(result.vehicle_number)}</strong>
        </div>
        <div class="result-meta-item">
          <span>Vehicle Type</span>
          <strong>${AutoSure.escapeHTML(result.vehicle_type || 'Unknown')}</strong>
        </div>
        <div class="result-meta-item">
          <span>Registration Status</span>
          <strong>${AutoSure.escapeHTML(result.registration_status || 'Unknown')}</strong>
        </div>
        <div class="result-meta-item">
          <span>Expiry Date</span>
          <strong>${AutoSure.formatDateDisplay(result.insurance_expiry_date)}</strong>
        </div>
        <div class="result-meta-item">
          <span>Remaining Days</span>
          <strong>${AutoSure.escapeHTML(formatDaysText(result))}</strong>
        </div>
        <div class="result-meta-item">
          <span>Insurer / Policy</span>
          <strong>${AutoSure.escapeHTML(result.insurer_name || 'Not Available')}</strong>
        </div>
      </div>
    `;

    if (result.insurance_status === 'Insured') {
      recoContainer.innerHTML = `
        <div class="alert-box alert-success" style="margin-bottom:0;">
          <strong>Your vehicle is insured. No action is required.</strong>
          Valid until ${AutoSure.formatDateDisplay(result.insurance_expiry_date)} (${result.daysRemaining} days remaining).
        </div>
      `;
    } else {
      const sortMode = 'trust';
      recoContainer.innerHTML = `
        <div class="recommendations-header">
          <div>
            <h3>Recommended Indian Insurance Providers (20 Demo Options)</h3>
            <p class="card-subtitle">
              Illustrative demo prices, rankings, and claim settlement ratios — not official quotations.
            </p>
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            <label for="singleInsurerSort" style="white-space:nowrap;">Sort By:</label>
            <select id="singleInsurerSort" style="width:auto;">
              <option value="trust" selected>Most Trusted</option>
              <option value="price_asc">Price Low to High</option>
              <option value="price_desc">Price High to Low</option>
            </select>
          </div>
        </div>
        <div id="singleInsurersGrid" class="insurers-grid">
          ${renderInsurerCardsHTML(sortMode, result.vehicle_number)}
        </div>
      `;

      document.getElementById('singleInsurerSort').addEventListener('change', function (e) {
        document.getElementById('singleInsurersGrid').innerHTML = renderInsurerCardsHTML(
          e.target.value,
          result.vehicle_number
        );
      });
    }
  }

  /* ------------------------------------------------------------------------
     Plate extraction (simulated, honest)
     ------------------------------------------------------------------------ */

  // FIX: never return a random plate. Only return a plate that is really
  // written in the file name. Otherwise return '' so the user types it.
  function simulatePlateFromFilename(filename) {
    const cleanName = String(filename || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!cleanName) return '';

    // 1) Filename contains a plate that exists in the shared dataset
    const dataset = AutoSure.getDataset();
    const matched = dataset.find((v) => cleanName.includes(v.vehicle_number));
    if (matched) return matched.vehicle_number;

    // 2) Filename contains something shaped like an Indian plate
    const regexMatch = /[A-Z]{2}[0-9]{1,2}[A-Z]{1,3}[0-9]{4}/.exec(cleanName);
    if (regexMatch) return regexMatch[0];

    return '';
  }

  /* ------------------------------------------------------------------------
     Shared dropzone helper
     ------------------------------------------------------------------------ */

  function bindDropzone(dropzone, fileInput, browseBtn, onFile) {
    if (browseBtn) {
      browseBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        fileInput.click();
      });
    }

    dropzone.addEventListener('click', function (e) {
      if (e.target === fileInput) return;
      fileInput.click();
    });

    // Keyboard support (Enter / Space) only when the dropzone itself is focused
    dropzone.addEventListener('keydown', function (e) {
      if (e.target !== dropzone) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        fileInput.click();
      }
    });

    dropzone.addEventListener('dragover', function (e) {
      e.preventDefault();
      dropzone.classList.add('drag-over');
    });
    dropzone.addEventListener('dragleave', function () {
      dropzone.classList.remove('drag-over');
    });
    dropzone.addEventListener('drop', function (e) {
      e.preventDefault();
      dropzone.classList.remove('drag-over');
      if (e.dataTransfer.files && e.dataTransfer.files[0]) {
        onFile(e.dataTransfer.files[0]);
      }
    });

    fileInput.addEventListener('change', function () {
      if (fileInput.files && fileInput.files[0]) {
        onFile(fileInput.files[0]);
      }
      // FIX: allow choosing the same file again
      fileInput.value = '';
    });
  }

  /* ------------------------------------------------------------------------
     Image scanner
     ------------------------------------------------------------------------ */

  function initImageScanner() {
    const dropzone = document.getElementById('userImageDropzone');
    if (!dropzone) return;

    const fileInput = document.getElementById('userImageInput');
    const browseBtn = document.getElementById('userBrowseImageBtn');
    const previewBox = document.getElementById('userImagePreviewBox');
    const previewImg = document.getElementById('userImagePreviewEl');
    const previewMeta = document.getElementById('userImageMeta');
    const plateInput = document.getElementById('extractedPlateInput');
    const checkBtn = document.getElementById('checkInsuranceBtn');
    const errorBox = document.getElementById('singleScanError');

    function showScanError(msg) {
      if (!errorBox) return;
      errorBox.textContent = msg;
      errorBox.classList.remove('hidden');
    }

    function handleImageFile(file) {
      if (!file) return;
      if (errorBox) errorBox.classList.add('hidden');

      const validTypes = ['image/jpeg', 'image/jpg', 'image/png'];
      if (!validTypes.includes(file.type) && !/\.(jpe?g|png)$/i.test(file.name)) {
        AutoSure.showToast('Please upload a JPG, JPEG, or PNG image.', 'error');
        return;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        AutoSure.showToast('Image is too large. Please upload an image under 8 MB.', 'error');
        return;
      }

      const reader = new FileReader();
      reader.onload = function (ev) {
        previewImg.src = ev.target.result;
        const detected = simulatePlateFromFilename(file.name);
        plateInput.value = detected;

        if (detected) {
          previewMeta.textContent = `${file.name} • Simulated plate from file name: ${detected} (editable)`;
          AutoSure.showToast(`Simulated plate extracted: ${detected}`, 'info');
        } else {
          previewMeta.textContent =
            `${file.name} • Plate could not be read automatically (demo mode). Please type the registration number.`;
          AutoSure.showToast('Plate not detected in demo mode. Please type the number manually.', 'warning');
          plateInput.focus();
        }
        previewBox.classList.remove('hidden');
      };
      reader.onerror = function () {
        AutoSure.showToast('Could not read this image file. Please try another one.', 'error');
      };
      reader.readAsDataURL(file);
    }

    bindDropzone(dropzone, fileInput, browseBtn, handleImageFile);

    // Quick Demo Plate Chips
    document.querySelectorAll('[data-demo-plate]').forEach((chip) => {
      chip.addEventListener('click', function () {
        plateInput.value = chip.getAttribute('data-demo-plate');
        if (errorBox) errorBox.classList.add('hidden');
      });
    });

    checkBtn.addEventListener('click', function () {
      if (errorBox) errorBox.classList.add('hidden');
      const clean = AutoSure.normalizeVehicleNumber(plateInput.value);
      if (!AutoSure.isValidVehicleNumber(clean)) {
        showScanError('Please enter a valid registration number (e.g., MH12AB1234, DL01CA9988).');
        return;
      }
      plateInput.value = clean;
      const result = lookupVehicleRecord(clean);

      const saved = saveUserScanHistory(historyEntryFromResult(result, 'Image / Plate Lookup'));
      if (!saved) {
        AutoSure.showToast('Result shown, but scan history could not be saved.', 'warning');
      }
      renderSingleResult(result);
    });
  }

  /* ------------------------------------------------------------------------
     CSV recommendations (capped)
     ------------------------------------------------------------------------ */

  function renderCsvRecommendationsSection(needsActionList) {
    const container = document.getElementById('csvPerVehicleRecommendations');
    if (!container) return;

    if (needsActionList.length === 0) {
      container.innerHTML = `
        <div class="alert-box alert-success" style="margin-top:16px;">
          All valid vehicles in your CSV are currently <strong>Insured</strong>. No action is required.
        </div>
      `;
      return;
    }

    const visible = needsActionList.slice(0, MAX_RECOMMENDATION_BLOCKS);
    const hiddenCount = needsActionList.length - visible.length;

    const blocksHTML = visible
      .map((item, idx) => {
        const selectId = `csvSort_${idx}`;
        const gridId = `csvGrid_${idx}`;
        const badgeCls = AutoSure.getStatusBadgeClass(item.insurance_status);

        return `
          <div class="csv-reco-block">
            <div class="recommendations-header">
              <div>
                <h4 style="color:var(--dark-brown);display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
                  <span>Recommendations for <span class="mono">${AutoSure.escapeHTML(item.vehicle_number)}</span></span>
                  <span class="badge ${badgeCls}">${AutoSure.escapeHTML(item.insurance_status)}</span>
                </h4>
                <p class="card-subtitle">20 illustrative Indian insurance company plans for renewal/coverage</p>
              </div>
              <div style="display:flex;align-items:center;gap:8px;">
                <label for="${selectId}">Sort:</label>
                <select id="${selectId}" data-csv-sort-idx="${idx}" style="width:auto;">
                  <option value="trust">Most Trusted</option>
                  <option value="price_asc">Price Low to High</option>
                  <option value="price_desc">Price High to Low</option>
                </select>
              </div>
            </div>
            <div id="${gridId}" class="insurers-grid">
              ${renderInsurerCardsHTML('trust', item.vehicle_number)}
            </div>
          </div>
        `;
      })
      .join('');

    const noteHTML =
      hiddenCount > 0
        ? `<div class="alert-box alert-warning" style="margin-top:16px;">
             Showing insurer recommendations for the first ${MAX_RECOMMENDATION_BLOCKS} vehicles that need action.
             ${hiddenCount} more vehicle(s) are listed in the table above.
           </div>`
        : '';

    container.innerHTML = blocksHTML + noteHTML;

    container.querySelectorAll('[data-csv-sort-idx]').forEach((sel) => {
      sel.addEventListener('change', function () {
        const idx = Number(sel.getAttribute('data-csv-sort-idx'));
        const item = visible[idx];
        const grid = document.getElementById(`csvGrid_${idx}`);
        if (item && grid) {
          grid.innerHTML = renderInsurerCardsHTML(sel.value, item.vehicle_number);
        }
      });
    });
  }

  /* ------------------------------------------------------------------------
     CSV upload
     ------------------------------------------------------------------------ */

  function initUserCsvUpload() {
    const dropzone = document.getElementById('userCsvDropzone');
    if (!dropzone) return;

    const fileInput = document.getElementById('userCsvInput');
    const browseBtn = document.getElementById('userBrowseCsvBtn');
    const sampleBtn = document.getElementById('userDownloadSampleCsvBtn');
    const resultsSection = document.getElementById('userCsvResultsSection');
    const tbody = document.getElementById('userCsvResultsTbody');
    const summaryLabel = document.getElementById('userCsvSummary');

    function processUserCsv(file) {
      if (!file) return;
      if (!file.name.toLowerCase().endsWith('.csv')) {
        AutoSure.showToast('Please select a valid .csv file.', 'error');
        return;
      }

      const reader = new FileReader();
      reader.onload = function (ev) {
        const parsed = AutoSure.parseCSV(ev.target.result);
        if (parsed.headers.length === 0 || parsed.records.length === 0) {
          AutoSure.showToast('Uploaded CSV is empty.', 'error');
          return;
        }

        let records = parsed.records;
        let truncated = false;
        if (records.length > MAX_CSV_ROWS) {
          records = records.slice(0, MAX_CSV_ROWS);
          truncated = true;
        }

        // Find vehicle_number column or fall back to first column
        const plateCol =
          parsed.headers.find((h) =>
            ['vehicle_number', 'vehiclenumber', 'reg_no', 'plate', 'number_plate', 'vehicle_no'].includes(
              h.toLowerCase().replace(/[^a-z0-9]/g, '_')
            )
          ) || parsed.headers[0];

        // FIX: load dataset ONCE into a Map for fast lookups
        const datasetMap = new Map(AutoSure.getDataset().map((r) => [r.vehicle_number, r]));

        const rows = [];
        const historyEntries = [];
        const seen = new Set(); // FIX: skip duplicate plates
        lastCsvNeedsAction = [];

        records.forEach((row) => {
          const clean = AutoSure.normalizeVehicleNumber(row[plateCol]);
          if (!clean || seen.has(clean)) return;
          seen.add(clean);

          if (!AutoSure.isValidVehicleNumber(clean)) {
            rows.push({
              vehicle_number: clean,
              valid: false,
              insurance_status: 'Invalid Plate',
              insurance_expiry_date: '',
              daysRemaining: null
            });
            return;
          }

          const result = lookupVehicleRecord(clean, datasetMap);
          rows.push({ ...result, valid: true });
          historyEntries.push(historyEntryFromResult(result, 'Bulk CSV Lookup'));

          if (result.insurance_status !== 'Insured') {
            lastCsvNeedsAction.push(result);
          }
        });

        // FIX: single history write for the whole CSV
        const saved = saveUserScanHistoryBatch(historyEntries);
        if (!saved) {
          AutoSure.showToast('Results shown, but scan history could not be saved.', 'warning');
        }

        resultsSection.classList.remove('hidden');
        summaryLabel.textContent =
          `Processed ${rows.length} unique vehicle number(s) from ${file.name}` +
          (truncated ? ` (only the first ${MAX_CSV_ROWS} rows were read)` : '');

        tbody.innerHTML = rows
          .map((r) => {
            if (!r.valid) {
              return `
                <tr>
                  <td class="mono"><strong>${AutoSure.escapeHTML(r.vehicle_number)}</strong></td>
                  <td><span class="badge badge-expired">Invalid Format</span></td>
                  <td>—</td>
                  <td>—</td>
                  <td>Invalid plate number format</td>
                </tr>
              `;
            }
            const cls = AutoSure.getStatusBadgeClass(r.insurance_status);
            const actionNote =
              r.insurance_status === 'Insured'
                ? 'Your vehicle is insured. No action is required.'
                : 'See insurer recommendations below';
            return `
              <tr>
                <td class="mono"><strong>${AutoSure.escapeHTML(r.vehicle_number)}</strong></td>
                <td><span class="badge ${cls}">${AutoSure.escapeHTML(r.insurance_status)}</span></td>
                <td>${AutoSure.formatDateDisplay(r.insurance_expiry_date)}</td>
                <td>${AutoSure.escapeHTML(formatDaysText(r))}</td>
                <td>${AutoSure.escapeHTML(actionNote)}</td>
              </tr>
            `;
          })
          .join('');

        renderCsvRecommendationsSection(lastCsvNeedsAction);
        AutoSure.showToast(`Checked ${rows.length} vehicles from CSV.`, 'success');
      };
      reader.onerror = function () {
        AutoSure.showToast('Could not read this CSV file. Please try again.', 'error');
      };
      reader.readAsText(file);
    }

    bindDropzone(dropzone, fileInput, browseBtn, processUserCsv);

    if (sampleBtn) {
      sampleBtn.addEventListener('click', function () {
        const csv = ['vehicle_number', 'MH12AB1234', 'DL01CA9988', 'KA03MG4521', 'TN09CD7741'].join('\n');
        AutoSure.downloadFile('autosure-user-check-sample.csv', csv, 'text/csv;charset=utf-8');
      });
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    // FIX: do not start the scanner behind the "Sign In Required" overlay
    const session = AutoSure.getUserSession();
    if (!session || session.role !== 'user') return;

    initImageScanner();
    initUserCsvUpload();
  });
})(window, document);