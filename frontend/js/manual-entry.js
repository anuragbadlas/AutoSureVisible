/* ==========================================================================
   AutoSure AI - Admin Manual Vehicle Entry & Image Upload Manual Entry
   PATCHED:
   - Expiry date is required unless "unverified" is ticked (no silent No Record)
   - Success is shown only if the record was really saved
   - Reset clears preview/feedback, edit mode locks the plate number
   - Safe feedback box, image size limit, input reset, keyboard support
   Requires the patched main.js (upsertVehicle returns { saved })
   ========================================================================== */

(function (window, document) {
  'use strict';

  const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB

  function showFeedback(box, type, message) {
    if (!box) return;
    box.className = 'alert-box alert-' + type;
    box.textContent = message;
    box.classList.remove('hidden');
  }

  function hideFeedback(box) {
    if (box) box.classList.add('hidden');
  }

  function updateCalculatedStatusPreview(expiryInput, statusSelect, previewEl, unverifiedCheckbox) {
    if (!previewEl) return;
    const isUnverified = unverifiedCheckbox ? unverifiedCheckbox.checked : false;
    const expiryVal = expiryInput ? expiryInput.value : '';

    if (isUnverified || (statusSelect && statusSelect.value === 'No Record Found' && !expiryVal)) {
      previewEl.innerHTML = `<span class="badge badge-norecord">Auto-Calculated: No Record Found (Unverified)</span>`;
      return;
    }

    if (!expiryVal) {
      previewEl.innerHTML = `<span class="badge badge-norecord">Select an expiry date to calculate the status</span>`;
      return;
    }

    const calc = AutoSure.calculateInsuranceStatus(expiryVal, true);
    const badgeCls = AutoSure.getStatusBadgeClass(calc.status);
    const daysText =
      calc.daysRemaining > 0
        ? `${calc.daysRemaining} day(s) remaining`
        : calc.daysRemaining === 0
        ? 'Expires today'
        : `${Math.abs(calc.daysRemaining)} day(s) overdue`;

    previewEl.innerHTML = `<span class="badge ${badgeCls}">Auto-Calculated: ${calc.status} (${daysText})</span>`;
  }

  function bindVehicleFormLogic(config) {
    const form = document.getElementById(config.formId);
    if (!form) return;

    const numInput = document.getElementById(config.numberId);
    const typeInput = document.getElementById(config.typeId);
    const regInput = document.getElementById(config.regId);
    const statusSelect = document.getElementById(config.statusId);
    const expiryInput = document.getElementById(config.expiryId);
    const policyInput = document.getElementById(config.policyId);
    const insurerInput = document.getElementById(config.insurerId);
    const unverifiedCheckbox = document.getElementById(config.unverifiedId);
    const previewEl = document.getElementById(config.previewId);
    const feedbackBox = document.getElementById(config.feedbackId);

    const refreshPreview = () =>
      updateCalculatedStatusPreview(expiryInput, statusSelect, previewEl, unverifiedCheckbox);

    if (expiryInput) expiryInput.addEventListener('change', refreshPreview);
    if (statusSelect) {
      statusSelect.addEventListener('change', function () {
        if (statusSelect.value === 'No Record Found' && unverifiedCheckbox) {
          unverifiedCheckbox.checked = true;
        } else if (unverifiedCheckbox && statusSelect.value !== 'No Record Found') {
          unverifiedCheckbox.checked = false;
        }
        refreshPreview();
      });
    }
    if (unverifiedCheckbox) {
      unverifiedCheckbox.addEventListener('change', refreshPreview);
    }

    // FIX: Clear Form must also clear preview + messages
    form.addEventListener('reset', function () {
      setTimeout(function () {
        hideFeedback(feedbackBox);
        refreshPreview();
      }, 0);
    });

    // Edit mode via URL ?edit=PLATE
    const params = new URLSearchParams(window.location.search);
    const editPlate = params.get('edit');
    if (editPlate && config.allowQueryEdit) {
      const existing = AutoSure.findVehicle(editPlate);
      if (existing) {
        numInput.value = existing.vehicle_number;
        numInput.readOnly = true; // FIX: avoid creating a new record by changing the plate
        if (typeInput) typeInput.value = existing.vehicle_type;
        regInput.value = existing.registration_status;
        statusSelect.value = existing.insurance_status;
        expiryInput.value = existing.insurance_expiry_date || '';
        policyInput.value = existing.policy_number || '';
        insurerInput.value = existing.insurer_name || '';
        if (unverifiedCheckbox) unverifiedCheckbox.checked = !existing.verified;

        const heading = document.getElementById('manualEntryHeading');
        if (heading) heading.textContent = `Edit Vehicle Record (${existing.vehicle_number})`;
      } else {
        showFeedback(
          feedbackBox,
          'warning',
          `No record found for "${AutoSure.normalizeVehicleNumber(editPlate)}". You can add it as a new vehicle below.`
        );
      }
    }

    refreshPreview();

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      hideFeedback(feedbackBox);

      const cleanNum = AutoSure.normalizeVehicleNumber(numInput.value);
      if (!AutoSure.isValidVehicleNumber(cleanNum)) {
        showFeedback(
          feedbackBox,
          'error',
          'Invalid Vehicle Registration Number. Use format like MH12AB1234 or DL01CA9988.'
        );
        return;
      }

      if (config.requireImage && !config.hasImageSelected()) {
        showFeedback(feedbackBox, 'error', 'Please upload a vehicle image (JPG, JPEG, or PNG) first.');
        return;
      }

      const isUnverified =
        (unverifiedCheckbox && unverifiedCheckbox.checked) ||
        (statusSelect.value === 'No Record Found' && !expiryInput.value);

      // FIX: expiry date is required unless the record is marked unverified
      if (!isUnverified && !expiryInput.value) {
        showFeedback(
          feedbackBox,
          'error',
          'Please select an Insurance Expiry Date, or tick "No verified insurance information available".'
        );
        return;
      }

      const expiryVal = isUnverified ? '' : AutoSure.toISODate(expiryInput.value);
      if (!isUnverified && !expiryVal) {
        showFeedback(feedbackBox, 'error', 'The expiry date is not valid. Please select a proper date.');
        return;
      }

      const calc = AutoSure.calculateInsuranceStatus(expiryVal, !isUnverified && Boolean(expiryVal));

      const statusOverridden =
        statusSelect.value !== calc.status && !(isUnverified && statusSelect.value === 'No Record Found');

      const payload = {
        vehicle_number: cleanNum,
        vehicle_type: typeInput ? typeInput.value : 'Car',
        registration_status: regInput.value,
        insurance_status: calc.status,
        insurance_expiry_date: expiryVal,
        policy_number: policyInput.value.trim(),
        insurer_name: insurerInput.value.trim(),
        verified: !isUnverified && Boolean(expiryVal),
        source: config.sourceLabel
      };

      const res = AutoSure.upsertVehicle(payload);

      // FIX: show success only when the data was really saved
      if (!res.saved) {
        showFeedback(
          feedbackBox,
          'error',
          'Could not save the record because browser storage is full or blocked. Nothing was changed.'
        );
        return;
      }

      AutoSure.logAdminActivity(
        res.mode === 'added' ? 'Added Vehicle Record' : 'Updated Vehicle Record',
        `${cleanNum} (${payload.registration_status}, ${payload.insurance_status}) via ${config.logMethod}.`
      );

      let msg = `Vehicle ${cleanNum} ${res.mode === 'added' ? 'saved' : 'updated'} successfully! Calculated Insurance Status: ${calc.status}.`;
      if (statusOverridden) {
        msg += ` (Manual selection "${statusSelect.value}" was adjusted to "${calc.status}" based on the expiry date.)`;
      }
      showFeedback(feedbackBox, 'success', msg);

      AutoSure.showToast(`Saved ${cleanNum} (${calc.status})`, 'success');
      numInput.value = cleanNum; // show the cleaned plate
      if (statusSelect) statusSelect.value = calc.status;
      refreshPreview();
    });
  }

  function initImageUploadHelper() {
    const dropzone = document.getElementById('adminImageDropzone');
    if (!dropzone) return { hasImageSelected: () => false };

    const fileInput = document.getElementById('adminVehicleImageInput');
    const browseBtn = document.getElementById('adminBrowseImageBtn');
    const previewContainer = document.getElementById('adminImagePreviewBox');
    const previewImg = document.getElementById('adminImagePreviewEl');
    const fileMeta = document.getElementById('adminImageMeta');
    let imageLoaded = false;

    function handleFile(file) {
      if (!file) return;
      const validTypes = ['image/jpeg', 'image/jpg', 'image/png'];
      const extOk = /\.(jpe?g|png)$/i.test(file.name);
      if (!validTypes.includes(file.type) && !extOk) {
        AutoSure.showToast('Only JPG, JPEG, and PNG images are supported.', 'error');
        return;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        AutoSure.showToast('Image is too large. Please upload an image under 8 MB.', 'error');
        return;
      }

      const reader = new FileReader();
      reader.onload = function (ev) {
        previewImg.src = ev.target.result;
        fileMeta.textContent = `${file.name} (${Math.round(file.size / 1024)} KB)`;
        previewContainer.classList.remove('hidden');
        imageLoaded = true;
      };
      reader.onerror = function () {
        imageLoaded = false;
        AutoSure.showToast('Could not read this image file. Please try another one.', 'error');
      };
      reader.readAsDataURL(file);
    }

    browseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      fileInput.click();
    });

    dropzone.addEventListener('click', (e) => {
      if (e.target === fileInput) return;
      fileInput.click();
    });

    // Keyboard support when the dropzone itself is focused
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
        handleFile(e.dataTransfer.files[0]);
      }
    });
    fileInput.addEventListener('change', () => {
      if (fileInput.files && fileInput.files[0]) handleFile(fileInput.files[0]);
      fileInput.value = ''; // FIX: allow selecting the same file again
    });

    return {
      hasImageSelected: () => imageLoaded
    };
  }

  async function initAdminEntryPages() {
    const manualForm = document.getElementById('manualVehicleForm');
    const imageForm = document.getElementById('adminImageEntryForm');
    if (!manualForm && !imageForm) return;

    const session = AutoSure.requireAdmin();
    if (!session) return;
    await AutoSure.initDataset();

    const adminNameEl = document.getElementById('adminSessionName');
    if (adminNameEl) adminNameEl.textContent = `${session.displayName} (${session.adminId})`;

    if (manualForm) {
      bindVehicleFormLogic({
        formId: 'manualVehicleForm',
        numberId: 'manualVehicleNumber',
        typeId: 'manualVehicleType',
        regId: 'manualRegStatus',
        statusId: 'manualInsStatus',
        expiryId: 'manualExpiryDate',
        policyId: 'manualPolicyNumber',
        insurerId: 'manualInsurerName',
        unverifiedId: 'manualUnverifiedCheck',
        previewId: 'manualStatusPreview',
        feedbackId: 'manualEntryFeedback',
        allowQueryEdit: true,
        requireImage: false,
        sourceLabel: 'DEMO DATA (Manual Entry)',
        logMethod: 'Manual Entry'
      });
    }

    if (imageForm) {
      const imgHelper = initImageUploadHelper();
      bindVehicleFormLogic({
        formId: 'adminImageEntryForm',
        numberId: 'imgVehicleNumber',
        typeId: 'imgVehicleType',
        regId: 'imgRegStatus',
        statusId: 'imgInsStatus',
        expiryId: 'imgExpiryDate',
        policyId: 'imgPolicyNumber',
        insurerId: 'imgInsurerName',
        unverifiedId: 'imgUnverifiedCheck',
        previewId: 'imgStatusPreview',
        feedbackId: 'imgEntryFeedback',
        allowQueryEdit: false,
        requireImage: true,
        hasImageSelected: imgHelper.hasImageSelected,
        sourceLabel: 'DEMO DATA (Image Entry)',
        logMethod: 'Image Upload Manual Entry'
      });
    }
  }

  document.addEventListener('DOMContentLoaded', initAdminEntryPages);
})(window, document);