/* ==========================================================================
   AutoSure AI - Core Shared Store, Dataset Utilities & Role Helpers
   PATCHED: safe localStorage access (write/remove/read-number), bulk upsert
   ========================================================================== */

(function (window) {
  'use strict';

  const STORAGE_KEYS = {
    ADMIN_SESSION: 'autosure_admin_session',
    USER_SESSION: 'autosure_user_session',
    USERS: 'autosure_users',
    DATASET: 'autosure_vehicles_dataset',
    ADMIN_ACTIVITY: 'autosure_admin_activity',
    ADMIN_IMPORT_COUNT: 'autosure_admin_import_count',
    USER_SCAN_HISTORY: 'autosure_user_scan_history',
    USER_PREMIUM_HISTORY: 'autosure_user_premium_history',
    USER_LAST_SCAN: 'autosure_user_last_scan',
    CONTACT_MESSAGES: 'autosure_contact_messages'
  };

  // Fallback embedded demo dataset (used if fetch fails on file:// protocol)
  const FALLBACK_VEHICLES = [
    {
      vehicle_number: 'MH12AB1234',
      vehicle_type: 'Car',
      registration_status: 'Registered',
      insurance_status: 'Insured',
      insurance_expiry_date: '2027-08-15',
      policy_number: 'POL-HDFC-908123',
      insurer_name: 'HDFC ERGO General Insurance',
      verified: true,
      last_updated: '2026-12-01T10:30:00.000Z',
      source: 'DEMO DATA'
    },
    {
      vehicle_number: 'DL01CA9988',
      vehicle_type: 'Car',
      registration_status: 'Registered',
      insurance_status: 'Expiring Soon',
      insurance_expiry_date: '2026-12-24',
      policy_number: 'POL-ICICI-441209',
      insurer_name: 'ICICI Lombard General Insurance',
      verified: true,
      last_updated: '2026-12-03T14:15:00.000Z',
      source: 'DEMO DATA'
    },
    {
      vehicle_number: 'KA03MG4521',
      vehicle_type: 'Bike',
      registration_status: 'Registered',
      insurance_status: 'Expired',
      insurance_expiry_date: '2026-09-12',
      policy_number: 'POL-BAJAJ-773104',
      insurer_name: 'Bajaj Allianz General Insurance',
      verified: true,
      last_updated: '2026-11-28T09:00:00.000Z',
      source: 'DEMO DATA'
    },
    {
      vehicle_number: 'TN09CD7741',
      vehicle_type: 'Car',
      registration_status: 'Unregistered',
      insurance_status: 'No Record Found',
      insurance_expiry_date: '',
      policy_number: '',
      insurer_name: '',
      verified: false,
      last_updated: '2026-12-02T11:45:00.000Z',
      source: 'DEMO DATA'
    },
    {
      vehicle_number: 'GJ05EF3312',
      vehicle_type: 'Car',
      registration_status: 'Registered',
      insurance_status: 'Insured',
      insurance_expiry_date: '2027-05-20',
      policy_number: 'POL-TATA-551920',
      insurer_name: 'Tata AIG General Insurance',
      verified: true,
      last_updated: '2026-12-05T16:20:00.000Z',
      source: 'DEMO DATA'
    },
    {
      vehicle_number: 'UP16XY5500',
      vehicle_type: 'Bike',
      registration_status: 'Registered',
      insurance_status: 'Expiring Soon',
      insurance_expiry_date: '2026-12-19',
      policy_number: 'POL-ACKO-310884',
      insurer_name: 'Acko General Insurance',
      verified: true,
      last_updated: '2026-12-06T08:10:00.000Z',
      source: 'DEMO DATA'
    },
    {
      vehicle_number: 'MH02DE8890',
      vehicle_type: 'Other',
      registration_status: 'Registered',
      insurance_status: 'Expired',
      insurance_expiry_date: '2026-04-30',
      policy_number: 'POL-NIA-204911',
      insurer_name: 'The New India Assurance',
      verified: true,
      last_updated: '2026-11-18T12:00:00.000Z',
      source: 'DEMO DATA'
    },
    {
      vehicle_number: 'KA01ZZ1122',
      vehicle_type: 'Bike',
      registration_status: 'Registered',
      insurance_status: 'No Record Found',
      insurance_expiry_date: '',
      policy_number: '',
      insurer_name: '',
      verified: false,
      last_updated: '2026-12-04T17:30:00.000Z',
      source: 'DEMO DATA'
    }
  ];

  // 20 Illustrative Indian Insurance Companies (DEMO DATA)
  const INDIAN_INSURERS = [
    { rank: 1, name: 'HDFC ERGO General Insurance', csr: 98.6, startingPrice: 2450, coverage: 'Zero Dep, Cashless Garages (13,000+), Roadside Assistance', url: 'https://www.hdfcergo.com' },
    { rank: 2, name: 'ICICI Lombard General Insurance', csr: 98.2, startingPrice: 2590, coverage: 'Comprehensive Cover, Instant Claims, 24x7 RSA', url: 'https://www.icicilombard.com' },
    { rank: 3, name: 'Tata AIG General Insurance', csr: 97.9, startingPrice: 2680, coverage: 'Engine Protect, Consumables Cover, Key Replacement', url: 'https://www.tataaig.com' },
    { rank: 4, name: 'Bajaj Allianz General Insurance', csr: 97.5, startingPrice: 2390, coverage: 'Motor On-The-Spot Claims, Geo-tagged Repairs', url: 'https://www.bajajallianz.com' },
    { rank: 5, name: 'Go Digit General Insurance', csr: 97.1, startingPrice: 2094, coverage: 'Paperless Claims, Smartphone Self-Inspection, Zero Dep', url: 'https://www.godigit.com' },
    { rank: 6, name: 'Acko General Insurance', csr: 96.8, startingPrice: 1999, coverage: 'Zero Commission, Instant Policy, Free Pickup & Drop', url: 'https://www.acko.com' },
    { rank: 7, name: 'SBI General Insurance', csr: 96.4, startingPrice: 2350, coverage: 'Pan-India Garage Network, Personal Accident Cover', url: 'https://www.sbigeneral.in' },
    { rank: 8, name: 'Reliance General Insurance', csr: 95.9, startingPrice: 2290, coverage: 'Pay As You Drive, Return to Invoice Add-on', url: 'https://www.reliancegeneral.co.in' },
    { rank: 9, name: 'The New India Assurance', csr: 95.7, startingPrice: 2150, coverage: 'PSU Reliability, Broad Third-Party & Own Damage Plans', url: 'https://www.newindia.co.in' },
    { rank: 10, name: 'Cholamandalam MS General Insurance', csr: 95.3, startingPrice: 2410, coverage: 'Quick Cashless Settlement, Engine & Gearbox Protection', url: 'https://www.cholainsurance.com' },
    { rank: 11, name: 'Zurich Kotak General Insurance', csr: 95.0, startingPrice: 2520, coverage: 'Depreciation Cover, Daily Allowance Benefit', url: 'https://www.zurichkotak.com' },
    { rank: 12, name: 'Royal Sundaram General Insurance', csr: 94.8, startingPrice: 2620, coverage: 'Windshield & Tyre Cover, Express Claim Desk', url: 'https://www.royalsundaram.in' },
    { rank: 13, name: 'IFFCO Tokio General Insurance', csr: 94.5, startingPrice: 2240, coverage: 'Quick Claim Settlement, Towing & Emergency Fuel', url: 'https://www.iffcotokio.co.in' },
    { rank: 14, name: 'United India Insurance', csr: 94.2, startingPrice: 2120, coverage: 'Trusted Public Sector Motor Protection & NCB Retention', url: 'https://uiic.co.in' },
    { rank: 15, name: 'National Insurance Company', csr: 93.9, startingPrice: 2180, coverage: 'Comprehensive & Liability-Only Motor Policies', url: 'https://nationalinsurance.nic.co.in' },
    { rank: 16, name: 'The Oriental Insurance Company', csr: 93.5, startingPrice: 2160, coverage: 'Standard Motor Package & Personal Accident Coverage', url: 'https://orientalinsurance.org.in' },
    { rank: 17, name: 'Future Generali India Insurance', csr: 93.2, startingPrice: 2490, coverage: 'Cashless Network, NCB Protector & Nuisance Cover', url: 'https://general.futuregenerali.in' },
    { rank: 18, name: 'Magma HDI General Insurance', csr: 92.8, startingPrice: 2320, coverage: 'Flexible Deductibles, Commercial & Private Cover', url: 'https://www.magmahdi.com' },
    { rank: 19, name: 'Universal Sompo General Insurance', csr: 92.4, startingPrice: 2275, coverage: 'Comprehensive Accident, Fire & Theft Protection', url: 'https://www.universalsompo.com' },
    { rank: 20, name: 'Raheja QBE General Insurance', csr: 92.0, startingPrice: 2380, coverage: 'Custom Add-ons, Roadside Breakdown Support', url: 'https://www.rahejaqbe.com' }
  ];

  function getRootPath() {
    const meta = document.querySelector('meta[name="root-path"]');
    return meta ? meta.getAttribute('content') : './';
  }

  function navigate(relativePathFromFrontendRoot) {
    const clean = String(relativePathFromFrontendRoot || '').replace(/^\/+/, '');
    window.location.href = getRootPath() + clean;
  }

  /* ------------------------------------------------------------------------
     SAFE STORAGE LAYER (FIX): every localStorage call is wrapped so a blocked
     or full browser storage can never crash a form handler silently.
     ------------------------------------------------------------------------ */

  // Reads and parses JSON. Returns fallback on missing / corrupted / blocked.
  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (err) {
      console.warn('Failed reading localStorage key:', key, err);
      return fallback;
    }
  }

  // Writes JSON. Returns true on success, false on failure (never throws).
  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      console.error('Storage write failed for key:', key, err);
      try {
        showToast('Browser storage is blocked or full. Your data could not be saved.', 'error');
      } catch (e) {
        /* DOM not ready yet - error already logged to console */
      }
      return false;
    }
  }

  // Removes a key safely. Returns true/false (never throws).
  function removeKey(key) {
    try {
      localStorage.removeItem(key);
      return true;
    } catch (err) {
      console.error('Storage remove failed for key:', key, err);
      return false;
    }
  }

  // Reads a plain number stored as a string. Returns fallback on any problem.
  function readNumber(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null || raw === '') return fallback;
      const n = Number(raw);
      return Number.isNaN(n) ? fallback : n;
    } catch (err) {
      return fallback;
    }
  }

  // Writes a plain string value safely. Returns true/false (never throws).
  function writeRaw(key, value) {
    try {
      localStorage.setItem(key, String(value));
      return true;
    } catch (err) {
      console.error('Storage write failed for key:', key, err);
      return false;
    }
  }

  // Quick check used by pages that want to warn the user up-front.
  function isStorageAvailable() {
    try {
      const testKey = '__autosure_storage_test__';
      localStorage.setItem(testKey, '1');
      localStorage.removeItem(testKey);
      return true;
    } catch (err) {
      return false;
    }
  }

  function normalizeVehicleNumber(num) {
    return String(num || '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .trim();
  }

  function isValidVehicleNumber(num) {
    const clean = normalizeVehicleNumber(num);
    // Indian registration plate patterns (e.g., MH12AB1234, DL01C1234, KA03MG4521, 22BH1234AA)
    const standardIndia = /^[A-Z]{2}[0-9]{1,2}[A-Z]{0,3}[0-9]{4}$/;
    const bhSeries = /^[0-9]{2}BH[0-9]{4}[A-Z]{1,2}$/;
    return clean.length >= 6 && clean.length <= 12 && (standardIndia.test(clean) || bhSeries.test(clean));
  }

  function parseDateOnly(dateStr) {
    if (!dateStr) return null;
    const str = String(dateStr).trim();
    if (!str) return null;
    const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
    if (isoMatch) {
      const y = Number(isoMatch[1]);
      const m = Number(isoMatch[2]) - 1;
      const d = Number(isoMatch[3]);
      const dt = new Date(y, m, d);
      if (dt.getFullYear() === y && dt.getMonth() === m && dt.getDate() === d) {
        return dt;
      }
      return null;
    }
    // Also support DD/MM/YYYY or DD-MM-YYYY from Kaggle CSVs
    const dmyMatch = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/.exec(str);
    if (dmyMatch) {
      const d = Number(dmyMatch[1]);
      const m = Number(dmyMatch[2]) - 1;
      const y = Number(dmyMatch[3]);
      const dt = new Date(y, m, d);
      if (dt.getFullYear() === y && dt.getMonth() === m && dt.getDate() === d) {
        return dt;
      }
      return null;
    }
    const parsed = new Date(str);
    if (Number.isNaN(parsed.getTime())) return null;
    return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
  }

  function toISODate(dateStr) {
    const dt = parseDateOnly(dateStr);
    if (!dt) return '';
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function getDaysRemaining(expiryDateStr) {
    const expiry = parseDateOnly(expiryDateStr);
    if (!expiry) return null;
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diffMs = expiry.getTime() - today.getTime();
    return Math.round(diffMs / (1000 * 60 * 60 * 24));
  }

  function calculateInsuranceStatus(expiryDateStr, verifiedFlag) {
    if (verifiedFlag === false) {
      return { status: 'No Record Found', daysRemaining: null };
    }
    const days = getDaysRemaining(expiryDateStr);
    if (days === null) {
      return { status: 'No Record Found', daysRemaining: null };
    }
    if (days > 30) {
      return { status: 'Insured', daysRemaining: days };
    }
    if (days >= 0) {
      return { status: 'Expiring Soon', daysRemaining: days };
    }
    return { status: 'Expired', daysRemaining: days };
  }

  function refreshVehicleCalculatedFields(record) {
    const cleanNum = normalizeVehicleNumber(record.vehicle_number);
    const isoDate = toISODate(record.insurance_expiry_date);
    const verified = record.verified === false ? false : Boolean(isoDate);
    const calc = calculateInsuranceStatus(isoDate, verified);
    return {
      vehicle_number: cleanNum,
      vehicle_type: ['Car', 'Bike', 'Other'].includes(record.vehicle_type) ? record.vehicle_type : 'Car',
      registration_status: record.registration_status === 'Unregistered' ? 'Unregistered' : 'Registered',
      insurance_status: calc.status,
      insurance_expiry_date: verified ? isoDate : '',
      policy_number: (record.policy_number || '').trim(),
      insurer_name: (record.insurer_name || '').trim(),
      verified: verified,
      last_updated: record.last_updated || new Date().toISOString(),
      source: record.source || 'DEMO DATA'
    };
  }

  async function initDataset() {
    const existing = readJSON(STORAGE_KEYS.DATASET, null);
    if (Array.isArray(existing) && existing.length > 0) {
      const normalized = existing.map(refreshVehicleCalculatedFields);
      writeJSON(STORAGE_KEYS.DATASET, normalized);
      return normalized;
    }

    let seedData = FALLBACK_VEHICLES;
    try {
      const res = await fetch(getRootPath() + 'data/sample-vehicles.json');
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json) && json.length > 0) {
          seedData = json;
        }
      }
    } catch (e) {
      // Fallback already set
    }

    const normalized = seedData.map(refreshVehicleCalculatedFields);
    writeJSON(STORAGE_KEYS.DATASET, normalized);

    const existingLog = readJSON(STORAGE_KEYS.ADMIN_ACTIVITY, null);
    if (!Array.isArray(existingLog)) {
      writeJSON(STORAGE_KEYS.ADMIN_ACTIVITY, [
        {
          id: 'ACT-' + Date.now(),
          action: 'Seeded Demo Dataset',
          details: `Initialized ${normalized.length} DEMO DATA vehicle records.`,
          timestamp: new Date().toISOString()
        }
      ]);
    }
    return normalized;
  }

  function getDataset() {
    const data = readJSON(STORAGE_KEYS.DATASET, []);
    return Array.isArray(data) ? data.map(refreshVehicleCalculatedFields) : [];
  }

  function saveDataset(records) {
    const normalized = (records || []).map(refreshVehicleCalculatedFields);
    const ok = writeJSON(STORAGE_KEYS.DATASET, normalized);
    return ok ? normalized : null; // null = save failed
  }

  function logAdminActivity(action, details) {
    const logs = readJSON(STORAGE_KEYS.ADMIN_ACTIVITY, []);
    logs.unshift({
      id: 'ACT-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      action,
      details,
      timestamp: new Date().toISOString()
    });
    writeJSON(STORAGE_KEYS.ADMIN_ACTIVITY, logs.slice(0, 50));
  }

  function getAdminActivity() {
    return readJSON(STORAGE_KEYS.ADMIN_ACTIVITY, []);
  }

  function getDatasetStats() {
    const records = getDataset();
    const now = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

    let registered = 0;
    let unregistered = 0;
    let insured = 0;
    let expiringSoon = 0;
    let expired = 0;
    let noRecord = 0;
    let recentCount = 0;

    records.forEach((v) => {
      if (v.registration_status === 'Registered') registered++;
      else unregistered++;

      if (v.insurance_status === 'Insured') insured++;
      else if (v.insurance_status === 'Expiring Soon') expiringSoon++;
      else if (v.insurance_status === 'Expired') expired++;
      else noRecord++;

      if (v.last_updated) {
        const ts = new Date(v.last_updated).getTime();
        if (!Number.isNaN(ts) && now - ts <= sevenDaysMs) {
          recentCount++;
        }
      }
    });

    const totalImported = readNumber(STORAGE_KEYS.ADMIN_IMPORT_COUNT, 0);

    return {
      total: records.length,
      registered,
      unregistered,
      insured,
      expiringSoon,
      expired,
      noRecord,
      recentCount,
      totalImported
    };
  }

  function findVehicle(vehicleNumber) {
    const clean = normalizeVehicleNumber(vehicleNumber);
    if (!clean) return null;
    const records = getDataset();
    return records.find((r) => r.vehicle_number === clean) || null;
  }

  function upsertVehicle(record) {
    const normalized = refreshVehicleCalculatedFields({
      ...record,
      last_updated: new Date().toISOString()
    });
    const records = getDataset();
    const idx = records.findIndex((r) => r.vehicle_number === normalized.vehicle_number);
    let mode = 'added';
    if (idx >= 0) {
      records[idx] = normalized;
      mode = 'updated';
    } else {
      records.unshift(normalized);
    }
    const saved = saveDataset(records);
    return { record: normalized, mode, saved: saved !== null };
  }

  /* NEW (performance fix for large CSV imports):
     Loads the dataset ONCE, applies all rows in memory using a Map, and
     writes ONCE at the end. Use this from dataset.js instead of calling
     upsertVehicle() inside a loop.
     Returns { added, updated, saved }. */
  function upsertVehiclesBulk(recordList) {
    const map = new Map();
    getDataset().forEach((r) => map.set(r.vehicle_number, r));

    let added = 0;
    let updated = 0;
    const nowIso = new Date().toISOString();

    (recordList || []).forEach((rec) => {
      const normalized = refreshVehicleCalculatedFields({ ...rec, last_updated: nowIso });
      if (!normalized.vehicle_number) return;
      if (map.has(normalized.vehicle_number)) {
        updated++;
      } else {
        added++;
      }
      map.set(normalized.vehicle_number, normalized);
    });

    // Newest-first ordering similar to single upsert
    const finalList = Array.from(map.values()).sort(
      (a, b) => new Date(b.last_updated).getTime() - new Date(a.last_updated).getTime()
    );
    const saved = saveDataset(finalList);
    return { added, updated, saved: saved !== null };
  }

  function deleteVehicle(vehicleNumber) {
    const clean = normalizeVehicleNumber(vehicleNumber);
    const records = getDataset();
    const filtered = records.filter((r) => r.vehicle_number !== clean);
    saveDataset(filtered);
    return filtered.length !== records.length;
  }

  function getStatusBadgeClass(status) {
    switch (status) {
      case 'Insured':
        return 'badge-insured';
      case 'Expiring Soon':
        return 'badge-expiring';
      case 'Expired':
        return 'badge-expired';
      default:
        return 'badge-norecord';
    }
  }

  function formatDateDisplay(isoDate) {
    if (!isoDate) return 'Not Available';
    const dt = parseDateOnly(isoDate);
    if (!dt) return isoDate;
    return dt.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  }

  function formatDateTimeDisplay(isoString) {
    if (!isoString) return '—';
    const dt = new Date(isoString);
    if (Number.isNaN(dt.getTime())) return isoString;
    return dt.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function formatCurrencyINR(amount) {
    const num = Number(amount) || 0;
    return '₹' + Math.round(num).toLocaleString('en-IN');
  }

  function escapeHTML(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Session & Role Helpers
  function getAdminSession() {
    return readJSON(STORAGE_KEYS.ADMIN_SESSION, null);
  }

  function getUserSession() {
    return readJSON(STORAGE_KEYS.USER_SESSION, null);
  }

  function showAccessDeniedAndRedirect(title, message, targetPage) {
    const existing = document.getElementById('autosure-access-denied-overlay');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.id = 'autosure-access-denied-overlay';
    overlay.className = 'access-denied-overlay';
    overlay.innerHTML = `
      <div class="access-denied-card">
        <div class="access-denied-icon">🔒</div>
        <h2>${escapeHTML(title)}</h2>
        <p>${escapeHTML(message)}</p>
        <p class="access-denied-sub">Redirecting automatically in 2 seconds...</p>
        <button type="button" class="btn btn-primary" id="accessDeniedGoBtn">Go Now</button>
      </div>
    `;
    document.body.appendChild(overlay);

    const go = () => navigate(targetPage);
    document.getElementById('accessDeniedGoBtn').addEventListener('click', go);
    setTimeout(go, 2000);
  }

  function requireAdmin() {
    const adminSession = getAdminSession();
    const userSession = getUserSession();

    if (!adminSession || adminSession.role !== 'admin') {
      const msg = userSession
        ? 'Normal User accounts cannot open Admin Dataset Management pages. Please sign in with Admin credentials.'
        : 'Admin authentication is required to access this page.';
      showAccessDeniedAndRedirect('Access Denied – Admin Only', msg, 'admin-login.html');
      return null;
    }
    return adminSession;
  }

  function requireUser() {
    const userSession = getUserSession();
    const adminSession = getAdminSession();

    if (adminSession && adminSession.role === 'admin' && !userSession) {
      showAccessDeniedAndRedirect(
        'Access Denied – Normal User Area',
        'Admins cannot access the Normal User Dashboard as an ordinary user. Please log out of Admin and sign in as a Normal User.',
        'login.html'
      );
      return null;
    }

    if (!userSession || userSession.role !== 'user') {
      showAccessDeniedAndRedirect(
        'Sign In Required',
        'Please sign in with a Normal User account to access the User Dashboard.',
        'login.html'
      );
      return null;
    }
    return userSession;
  }

  // RFC-4180 style lightweight CSV parser
  function parseCSV(text) {
    const rows = [];
    let currentRow = [];
    let currentVal = '';
    let inQuotes = false;
    const cleanText = String(text || '').replace(/^\uFEFF/, '');

    for (let i = 0; i < cleanText.length; i++) {
      const ch = cleanText[i];
      const next = cleanText[i + 1];

      if (inQuotes) {
        if (ch === '"' && next === '"') {
          currentVal += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          currentVal += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ',') {
          currentRow.push(currentVal.trim());
          currentVal = '';
        } else if (ch === '\r' && next === '\n') {
          currentRow.push(currentVal.trim());
          if (currentRow.some((cell) => cell !== '')) rows.push(currentRow);
          currentRow = [];
          currentVal = '';
          i++;
        } else if (ch === '\n' || ch === '\r') {
          currentRow.push(currentVal.trim());
          if (currentRow.some((cell) => cell !== '')) rows.push(currentRow);
          currentRow = [];
          currentVal = '';
        } else {
          currentVal += ch;
        }
      }
    }

    if (currentVal.length > 0 || currentRow.length > 0) {
      currentRow.push(currentVal.trim());
      if (currentRow.some((cell) => cell !== '')) rows.push(currentRow);
    }

    if (rows.length === 0) return { headers: [], records: [] };
    const headers = rows[0].map((h) => h.trim());
    const records = rows.slice(1).map((cols) => {
      const obj = {};
      headers.forEach((h, idx) => {
        obj[h] = cols[idx] !== undefined ? cols[idx] : '';
      });
      return obj;
    });

    return { headers, records };
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function showToast(message, type) {
    let container = document.getElementById('autosure-toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'autosure-toast-container';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }
    const toast = document.createElement('div');
    toast.className = `toast toast-${type || 'info'}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.classList.add('toast-hide');
      setTimeout(() => toast.remove(), 300);
    }, 3400);
  }

  /* ==========================================================================
     Interactive Starfield Canvas + Box-Only Cursor Glow Effect
     ========================================================================== */

  function isDesktopPointerDevice() {
    if (window.matchMedia) {
      return (
        window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
        window.innerWidth > 768
      );
    }
    return window.innerWidth > 768;
  }

  function initInteractiveStarfield() {
    if (typeof document === 'undefined' || document.getElementById('autosure-starfield')) return;

    const canvas = document.createElement('canvas');
    canvas.id = 'autosure-starfield';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.insertBefore(canvas, document.body.firstChild);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    let stars = [];
    let pointerX = -9999;
    let pointerY = -9999;
    let prevPointerX = null;
    let prevPointerY = null;
    let cursorVelX = 0;
    let cursorVelY = 0;
    let targetParallaxX = 0;
    let targetParallaxY = 0;
    let parallaxX = 0;
    let parallaxY = 0;
    let animId = null;

    function createStars() {
      const area = width * height;
      const count = Math.min(165, Math.max(70, Math.floor(area / 11500)));
      stars = [];
      for (let i = 0; i < count; i++) {
        const depth = 0.35 + Math.random() * 1.15;
        stars.push({
          x: Math.random() * width,
          y: Math.random() * height,
          ox: 0,
          oy: 0,
          r: 0.7 + Math.random() * 1.45,
          vx: (Math.random() - 0.5) * 0.28 * depth,
          vy: (-0.18 - Math.random() * 0.26) * depth,
          depth,
          baseAlpha: 0.28 + Math.random() * 0.5,
          twinklePhase: Math.random() * Math.PI * 2,
          twinkleSpeed: 0.018 + Math.random() * 0.025,
          tint: Math.random() > 0.7 ? '125, 211, 252' : '255, 255, 255'
        });
      }
    }

    function resizeCanvas() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      createStars();
    }

    function drawFrame() {
      ctx.clearRect(0, 0, width, height);

      // Smooth multi-layer camera parallax from cursor position + velocity impulse
      parallaxX += (targetParallaxX - parallaxX) * 0.085;
      parallaxY += (targetParallaxY - parallaxY) * 0.085;
      cursorVelX *= 0.9;
      cursorVelY *= 0.9;

      const mouseActive = pointerX > -1000 && isDesktopPointerDevice();

      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];

        if (!prefersReducedMotion) {
          // Continuous gentle drift + slight wind response to cursor motion
          s.x += s.vx + cursorVelX * 0.022 * s.depth;
          s.y += s.vy + cursorVelY * 0.022 * s.depth;
          s.twinklePhase += s.twinkleSpeed;

          if (s.x < -12) s.x = width + 12;
          else if (s.x > width + 12) s.x = -12;
          if (s.y < -12) s.y = height + 12;
          else if (s.y > height + 12) s.y = -12;
        }

        const px = s.x + parallaxX * s.depth;
        const py = s.y + parallaxY * s.depth;

        // Visible local shift away when cursor moves near stars outside boxes
        let targetOx = 0;
        let targetOy = 0;
        if (mouseActive && !prefersReducedMotion) {
          const dx = px - pointerX;
          const dy = py - pointerY;
          const distSq = dx * dx + dy * dy;
          const radius = 210;
          if (distSq > 0.1 && distSq < radius * radius) {
            const dist = Math.sqrt(distSq);
            const push = ((radius - dist) / radius) * 38 * s.depth;
            targetOx = (dx / dist) * push;
            targetOy = (dy / dist) * push;
          }
        }

        s.ox += (targetOx - s.ox) * 0.14;
        s.oy += (targetOy - s.oy) * 0.14;

        // Keep wrapped positions within canvas bounds cleanly
        let drawX = (px + s.ox) % (width + 24);
        let drawY = (py + s.oy) % (height + 24);
        if (drawX < -12) drawX += width + 24;
        if (drawY < -12) drawY += height + 24;

        const alpha =
          s.baseAlpha + (prefersReducedMotion ? 0 : Math.sin(s.twinklePhase) * 0.16);

        ctx.beginPath();
        ctx.arc(drawX, drawY, s.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${s.tint}, ${Math.max(0.1, Math.min(0.9, alpha)).toFixed(3)})`;
        ctx.fill();
      }

      if (!prefersReducedMotion && !document.hidden) {
        animId = window.requestAnimationFrame(drawFrame);
      } else {
        animId = null;
      }
    }

    window.addEventListener('resize', resizeCanvas);

    window.addEventListener('mousemove', function (e) {
      if (!isDesktopPointerDevice()) return;
      if (prevPointerX !== null && prevPointerY !== null) {
        cursorVelX = Math.max(-25, Math.min(25, e.clientX - prevPointerX));
        cursorVelY = Math.max(-25, Math.min(25, e.clientY - prevPointerY));
      }
      prevPointerX = e.clientX;
      prevPointerY = e.clientY;
      pointerX = e.clientX;
      pointerY = e.clientY;
      targetParallaxX = ((e.clientX / (width || 1)) - 0.5) * -68;
      targetParallaxY = ((e.clientY / (height || 1)) - 0.5) * -68;
    });

    document.addEventListener('mouseleave', function () {
      pointerX = -9999;
      pointerY = -9999;
      prevPointerX = null;
      prevPointerY = null;
      targetParallaxX = 0;
      targetParallaxY = 0;
    });

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && !prefersReducedMotion && !animId) {
        animId = window.requestAnimationFrame(drawFrame);
      }
    });

    resizeCanvas();
    drawFrame();
  }

  function initCardHoverGlow() {
    const CARD_SELECTOR =
      '.card, .auth-card, .role-card, .kpi-card, .insurer-card, .guide-step-card, .comparison-card';
    let activeCard = null;

    function clearActiveCard() {
      if (activeCard) {
        activeCard.classList.remove('card-glow-active');
        activeCard = null;
      }
    }

    document.addEventListener('mousemove', function (e) {
      if (!isDesktopPointerDevice()) {
        clearActiveCard();
        return;
      }

      const card = e.target && e.target.closest ? e.target.closest(CARD_SELECTOR) : null;
      if (activeCard && activeCard !== card) {
        activeCard.classList.remove('card-glow-active');
        activeCard = null;
      }

      if (card) {
        const rect = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${e.clientX - rect.left}px`);
        card.style.setProperty('--my', `${e.clientY - rect.top}px`);
        card.classList.add('card-glow-active');
        activeCard = card;
      }
    });

    document.addEventListener('mouseleave', clearActiveCard);
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', function () {
      initInteractiveStarfield();
      initCardHoverGlow();
    });
  }

  window.AutoSure = {
    STORAGE_KEYS,
    INDIAN_INSURERS,
    getRootPath,
    navigate,
    readJSON,
    writeJSON,
    removeKey,
    readNumber,
    writeRaw,
    isStorageAvailable,
    normalizeVehicleNumber,
    isValidVehicleNumber,
    parseDateOnly,
    toISODate,
    getDaysRemaining,
    calculateInsuranceStatus,
    refreshVehicleCalculatedFields,
    initDataset,
    getDataset,
    saveDataset,
    logAdminActivity,
    getAdminActivity,
    getDatasetStats,
    findVehicle,
    upsertVehicle,
    upsertVehiclesBulk,
    deleteVehicle,
    getStatusBadgeClass,
    formatDateDisplay,
    formatDateTimeDisplay,
    formatCurrencyINR,
    escapeHTML,
    getAdminSession,
    getUserSession,
    requireAdmin,
    requireUser,
    parseCSV,
    downloadFile,
    showToast
  };
})(window);