/* ==========================================================================
   AutoSure AI - Vehicle Insurance Health Score (Out of 100)
   ========================================================================== */

(function (window, document) {
  'use strict';

  function calculateHealthScore(record) {
    const calc = AutoSure.calculateInsuranceStatus(record.insurance_expiry_date, record.verified);
    const days = calc.daysRemaining;

    // 1. Insurance Validity - 40 marks
    let validityScore = 0;
    if (calc.status === 'Insured') validityScore = 40;
    else if (calc.status === 'Expiring Soon') validityScore = 25;
    else validityScore = 0;

    // 2. Expiry Proximity - 25 marks
    let proximityScore = 0;
    if (days !== null) {
      if (days > 180) proximityScore = 25;
      else if (days > 90) proximityScore = 20;
      else if (days > 30) proximityScore = 15;
      else if (days >= 0) proximityScore = 8;
      else proximityScore = 0;
    }

    // 3. Vehicle Information - 15 marks
    let vehicleInfoScore = 0;
    if (AutoSure.isValidVehicleNumber(record.vehicle_number)) vehicleInfoScore += 5;
    if (['Car', 'Bike', 'Other'].includes(record.vehicle_type)) vehicleInfoScore += 5;
    if (record.registration_status === 'Registered') vehicleInfoScore += 5;

    // 4. Documents - 10 marks
    let documentsScore = 0;
    if (record.verified && record.insurance_expiry_date) documentsScore += 10;

    // 5. Policy Information - 10 marks
    let policyScore = 0;
    if (record.policy_number && record.policy_number.trim() !== '') policyScore += 5;
    if (record.insurer_name && record.insurer_name.trim() !== '') policyScore += 5;

    const total = validityScore + proximityScore + vehicleInfoScore + documentsScore + policyScore;

    const warnings = [];
    const suggestions = [];

    if (calc.status === 'Expired') {
      warnings.push('Insurance policy has expired. Vehicle is currently uncovered.');
      suggestions.push('Renew your motor insurance immediately using the recommended providers on the Home scanner.');
    } else if (calc.status === 'Expiring Soon') {
      warnings.push(`Policy expires in ${days} day(s). Renewal deadline is approaching.`);
      suggestions.push('Compare renewal plans now to retain your No Claim Bonus (NCB) without lapse.');
    } else {
      suggestions.push('Policy is active. Keep digital copy ready and review coverage before next renewal.');
    }

    if (record.registration_status !== 'Registered') {
      warnings.push('Vehicle registration status is marked Unregistered.');
      suggestions.push('Verify RTO registration details with the administrator or local RTO.');
    }
    if (!record.policy_number) {
      warnings.push('Policy number is missing from the record.');
      suggestions.push('Add or update the verified policy number for smoother claims.');
    }
    if (!record.insurer_name) {
      warnings.push('Insurance company name is missing.');
      suggestions.push('Record the active insurer name to keep policy metadata complete.');
    }

    return {
      total,
      status: calc.status,
      daysRemaining: days,
      breakdown: [
        { label: 'Insurance Validity', score: validityScore, max: 40 },
        { label: 'Expiry Proximity', score: proximityScore, max: 25 },
        { label: 'Vehicle Information', score: vehicleInfoScore, max: 15 },
        { label: 'Documents', score: documentsScore, max: 10 },
        { label: 'Policy Information', score: policyScore, max: 10 }
      ],
      warnings,
      suggestions
    };
  }

  async function initHealthScorePage() {
    const rootContainer = document.getElementById('healthScoreContent');
    if (!rootContainer) return;

    const session = AutoSure.requireUser();
    if (!session) return;

    await AutoSure.initDataset();

    const lastMap = AutoSure.readJSON(AutoSure.STORAGE_KEYS.USER_LAST_SCAN, {});
    const lastScan = lastMap[session.email];

    const noScanBox = document.getElementById('healthNoScanState');
    const unverifiedBox = document.getElementById('healthUnverifiedState');
    const scoreDashboard = document.getElementById('healthScoreDashboard');

    // Condition 1: If no vehicle has been scanned
    if (!lastScan || !lastScan.vehicle_number) {
      noScanBox.classList.remove('hidden');
      return;
    }

    // Always pull live data from shared Admin dataset so Admin updates reflect immediately
    const liveRecord = AutoSure.findVehicle(lastScan.vehicle_number);

    // Condition 2: If insurance information is unavailable / unverified
    if (!liveRecord || !liveRecord.verified || !liveRecord.insurance_expiry_date) {
      document.getElementById('unverifiedPlateText').textContent = lastScan.vehicle_number;
      unverifiedBox.classList.remove('hidden');
      return;
    }

    const result = calculateHealthScore(liveRecord);
    scoreDashboard.classList.remove('hidden');

    document.getElementById('healthPlateTitle').textContent = liveRecord.vehicle_number;
    const statusBadge = document.getElementById('healthStatusBadge');
    statusBadge.className = `badge ${AutoSure.getStatusBadgeClass(result.status)}`;
    statusBadge.textContent = result.status;

    document.getElementById('healthScoreValue').textContent = String(result.total);

    const deg = (result.total / 100) * 360;
    const color =
      result.total >= 75 ? 'var(--status-green)' : result.total >= 45 ? 'var(--status-orange)' : 'var(--status-red)';
    document.getElementById('healthCircularGauge').style.background = `conic-gradient(${color} 0deg ${deg}deg, var(--latte) ${deg}deg 360deg)`;

    document.getElementById('healthScoreSummaryText').textContent =
      result.total >= 80
        ? 'Excellent insurance health & documentation completeness.'
        : result.total >= 50
        ? 'Moderate health. Attention needed on expiry or missing policy fields.'
        : 'Critical attention required: insurance is expired or incomplete.';

    document.getElementById('scoreBreakdownList').innerHTML = result.breakdown
      .map((item) => {
        const pct = Math.round((item.score / item.max) * 100);
        return `
          <div class="score-metric">
            <div class="score-metric-top">
              <span>${AutoSure.escapeHTML(item.label)}</span>
              <span>${item.score} / ${item.max}</span>
            </div>
            <div class="score-bar-track">
              <div class="score-bar-fill" style="width:${pct}%"></div>
            </div>
          </div>
        `;
      })
      .join('');

    const warningsEl = document.getElementById('healthWarningsList');
    warningsEl.innerHTML =
      result.warnings.length > 0
        ? result.warnings.map((w) => `<li>⚠️ ${AutoSure.escapeHTML(w)}</li>`).join('')
        : '<li>✓ No missing information warnings detected.</li>';

    document.getElementById('healthSuggestionsList').innerHTML = result.suggestions
      .map((s) => `<li>💡 ${AutoSure.escapeHTML(s)}</li>`)
      .join('');
  }

  document.addEventListener('DOMContentLoaded', initHealthScorePage);
})(window, document);
