/* ==========================================================================
   AutoSure AI - Illustrative Insurance Premium Calculator
   ========================================================================== */

(function (window, document) {
  'use strict';

  let latestCalculation = null;

  function computePremiumEstimate(inputs) {
    const idv = Math.max(10000, Number(inputs.idv) || 0);
    const age = Math.max(0, Math.min(25, Number(inputs.age) || 0));
    const cc = Math.max(50, Number(inputs.cc) || 0);

    // 1. Third Party Base (Illustrative IRDAI-inspired slab)
    let tpBase = 0;
    if (inputs.vehicleType === 'Bike') {
      if (cc <= 75) tpBase = 538;
      else if (cc <= 150) tpBase = 714;
      else if (cc <= 350) tpBase = 1366;
      else tpBase = 2804;
    } else {
      if (cc <= 1000) tpBase = 2094;
      else if (cc <= 1500) tpBase = 3416;
      else tpBase = 7897;
    }

    // 2. Own Damage Base (percentage of IDV adjusted by age & fuel)
    let odRate = inputs.vehicleType === 'Bike' ? 0.0175 : 0.022;
    if (age > 5) odRate += 0.004;
    else if (age >= 2) odRate += 0.002;

    if (inputs.fuelType === 'Diesel') odRate *= 1.08;
    else if (inputs.fuelType === 'CNG') odRate *= 1.05;
    else if (inputs.fuelType === 'Electric') odRate *= 0.88; // Illustrative EV green discount

    const odBase = idv * odRate;

    let basePremium = 0;
    let addons = 0;

    if (inputs.insuranceType === 'Third Party') {
      basePremium = tpBase;
      addons = 0;
    } else if (inputs.insuranceType === 'Own Damage') {
      basePremium = odBase;
      addons = idv * 0.0035; // Zero Dep + Consumables illustrative estimate
    } else {
      // Comprehensive
      basePremium = tpBase + odBase;
      addons = idv * 0.0045 + (inputs.vehicleType === 'Bike' ? 250 : 650); // Zero Dep + RSA
    }

    const subtotal = basePremium + addons;
    const gst = subtotal * 0.18;
    const total = subtotal + gst;

    return {
      ...inputs,
      basePremium: Math.round(basePremium),
      addons: Math.round(addons),
      tax: Math.round(gst),
      totalPremium: Math.round(total),
      calculatedAt: new Date().toISOString()
    };
  }

  function saveCalculationHistory(calc) {
    const user = AutoSure.getUserSession();
    if (!user) return;
    const list = AutoSure.readJSON(AutoSure.STORAGE_KEYS.USER_PREMIUM_HISTORY, []);
    list.unshift({
      id: 'PRM-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      userEmail: user.email,
      ...calc
    });
    AutoSure.writeJSON(AutoSure.STORAGE_KEYS.USER_PREMIUM_HISTORY, list.slice(0, 80));
  }

  function renderCalculationResult(calc) {
    latestCalculation = calc;
    document.getElementById('calcPlaceholder').classList.add('hidden');
    document.getElementById('calcResultBox').classList.remove('hidden');

    document.getElementById('calcTotalDisplay').textContent = AutoSure.formatCurrencyINR(calc.totalPremium);
    document.getElementById('calcPlanSubtitle').textContent = `${calc.vehicleType} • ${calc.fuelType} • ${calc.insuranceType}`;
    document.getElementById('calcBaseDisplay').textContent = AutoSure.formatCurrencyINR(calc.basePremium);
    document.getElementById('calcAddonsDisplay').textContent = AutoSure.formatCurrencyINR(calc.addons);
    document.getElementById('calcTaxDisplay').textContent = AutoSure.formatCurrencyINR(calc.tax);
    document.getElementById('calcGrandTotalDisplay').textContent = AutoSure.formatCurrencyINR(calc.totalPremium);

    const sampleCompanies = AutoSure.INDIAN_INSURERS.slice(0, 6);
    const factors = [0.95, 1.0, 1.04, 0.98, 0.92, 0.9];

    document.getElementById('calcComparisonsGrid').innerHTML = sampleCompanies
      .map((ins, i) => {
        const price = Math.round(calc.totalPremium * factors[i]);
        return `
          <div class="comparison-card">
            <h4>${AutoSure.escapeHTML(ins.name)}</h4>
            <div class="comp-price">${AutoSure.formatCurrencyINR(price)} / yr</div>
            <p style="font-size:0.78rem;color:var(--text-muted);margin-top:4px;">
              Trust #${ins.rank} • CSR ${ins.csr}% (Demo)
            </p>
          </div>
        `;
      })
      .join('');
  }

  function downloadCalculationReport() {
    if (!latestCalculation) {
      AutoSure.showToast('Calculate a premium estimate first.', 'warning');
      return;
    }
    const c = latestCalculation;
    const report = [
      'AUTOSURE AI - ILLUSTRATIVE PREMIUM ESTIMATE REPORT (DEMO)',
      '========================================================',
      `Generated On: ${AutoSure.formatDateTimeDisplay(c.calculatedAt)}`,
      `Vehicle Type: ${c.vehicleType}`,
      `Fuel Type: ${c.fuelType}`,
      `Vehicle Age: ${c.age} year(s)`,
      `Engine Capacity: ${c.cc} cc/kW`,
      `Vehicle IDV: ${AutoSure.formatCurrencyINR(c.idv)}`,
      `Insurance Plan: ${c.insuranceType}`,
      '--------------------------------------------------------',
      `Estimated Base Premium: ${AutoSure.formatCurrencyINR(c.basePremium)}`,
      `Add-on Charges:         ${AutoSure.formatCurrencyINR(c.addons)}`,
      `Illustrative Tax (18%): ${AutoSure.formatCurrencyINR(c.tax)}`,
      `Estimated Total:        ${AutoSure.formatCurrencyINR(c.totalPremium)}`,
      '========================================================',
      'DISCLAIMER: These figures are simple illustrative estimates for',
      'demonstration only and are NOT official insurance quotations.'
    ].join('\n');

    AutoSure.downloadFile(`autosure-premium-estimate-${Date.now()}.txt`, report, 'text/plain;charset=utf-8');
  }

  function initCalculatorPage() {
    const form = document.getElementById('premiumCalcForm');
    if (!form) return;

    const session = AutoSure.requireUser();
    if (!session) return;

    const errorBox = document.getElementById('calcFormError');

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      errorBox.classList.add('hidden');

      const vehicleType = document.getElementById('calcVehicleType').value;
      const fuelType = document.getElementById('calcFuelType').value;
      const age = Number(document.getElementById('calcVehicleAge').value);
      const cc = Number(document.getElementById('calcEngineCc').value);
      const idv = Number(document.getElementById('calcVehicleIdv').value);
      const insuranceType = document.getElementById('calcInsuranceType').value;

      if (Number.isNaN(age) || age < 0 || age > 30) {
        errorBox.textContent = 'Please enter a valid Vehicle Age between 0 and 30 years.';
        errorBox.classList.remove('hidden');
        return;
      }
      if (Number.isNaN(cc) || cc < 50) {
        errorBox.textContent = 'Please enter a valid Engine Capacity (minimum 50).';
        errorBox.classList.remove('hidden');
        return;
      }
      if (Number.isNaN(idv) || idv < 10000) {
        errorBox.textContent = 'Please enter a valid Vehicle IDV / Value (minimum ₹10,000).';
        errorBox.classList.remove('hidden');
        return;
      }

      const calc = computePremiumEstimate({ vehicleType, fuelType, age, cc, idv, insuranceType });
      saveCalculationHistory(calc);
      renderCalculationResult(calc);
      AutoSure.showToast('Estimated premium calculated & saved to History.', 'success');
    });

    document.getElementById('calcResetBtn').addEventListener('click', function () {
      form.reset();
      latestCalculation = null;
      errorBox.classList.add('hidden');
      document.getElementById('calcResultBox').classList.add('hidden');
      document.getElementById('calcPlaceholder').classList.remove('hidden');
    });

    document.getElementById('calcDownloadBtn').addEventListener('click', downloadCalculationReport);
  }

  document.addEventListener('DOMContentLoaded', initCalculatorPage);
})(window, document);
