(() => {
  window.CampusFindShell?.mount('report-found');

  const token = window.CampusFindSession?.requireAuth();
  if (!token) return;

  const api = window.CampusFindApi;

  const lostTitleParam = new URLSearchParams(window.location.search).get('lostTitle');
  if (lostTitleParam) {
    const tInput = document.getElementById('foundTitle');
    if (tInput && !tInput.value) {
      tInput.value = lostTitleParam;
    }
  }

  const nowLocal = new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
  document.getElementById('foundDate').value = nowLocal;

  const qContainer = document.getElementById('proofQuestionsContainer');
  document.getElementById('addProofQBtn').addEventListener('click', () => {
    const idx = qContainer.querySelectorAll('.proof-q-row').length + 1;
    const div = document.createElement('div');
    div.className = 'proof-q-row';
    div.innerHTML = `
      <input class="cf-input pq-question" placeholder='Question ${idx} (e.g. "What is inside the front pocket?")' style="margin-bottom:6px;" />
      <input class="cf-input pq-answer" placeholder="Expected answer key (optional)" />
      <button type="button" class="rm-pq-btn">Remove</button>
    `;
    div.querySelector('.rm-pq-btn').addEventListener('click', () => div.remove());
    qContainer.appendChild(div);
  });

  const dropCheck = document.getElementById('dropAtSecurityCheck');
  const pinPanel = document.getElementById('securityPinPanel');
  const pinInput = document.getElementById('foundPin');

  const randomFourDigitPin = () => String(Math.floor(1000 + Math.random() * 9000));

  dropCheck.addEventListener('change', () => {
    pinPanel.classList.toggle('open', dropCheck.checked);
    if (dropCheck.checked && !pinInput.value.trim()) {
      pinInput.value = randomFourDigitPin();
    }
  });

  document.getElementById('generatePinBtn').addEventListener('click', () => {
    dropCheck.checked = true;
    pinPanel.classList.add('open');
    pinInput.value = randomFourDigitPin();
  });

  window.CampusFindMap?.initLocationPicker({
    mapId: 'foundMapPicker',
    latInputId: 'foundLat',
    lngInputId: 'foundLng',
    labelInputId: 'foundLocationLabel',
    buildingSelectId: 'foundBuilding',
    chipSelector: '.spot-chip'
  });

  document.getElementById('foundPhotos').addEventListener('change', (e) => {
    const preview = document.getElementById('foundPhotoPreview');
    preview.innerHTML = '';
    Array.from(e.target.files || [])
      .slice(0, 3)
      .forEach((file) => {
        const img = document.createElement('img');
        img.src = URL.createObjectURL(file);
        preview.appendChild(img);
      });
  });

  document.getElementById('reportFoundForm').addEventListener('submit', async (e) => {
    e.preventDefault();

    const questionsList = Array.from(qContainer.querySelectorAll('.proof-q-row'))
      .map((row) => ({
        question: row.querySelector('.pq-question')?.value.trim() || '',
        expectedAnswer: row.querySelector('.pq-answer')?.value.trim() || ''
      }))
      .filter((q) => q.question.length > 0);

    if (questionsList.length === 0) {
      return window.CfToast.show('Please enter at least one proof question.', 'error');
    }

    const dropAtSecurity = dropCheck.checked;
    let pinVal = pinInput.value.trim();
    if (dropAtSecurity && !pinVal) {
      pinVal = randomFourDigitPin();
      pinInput.value = pinVal;
    }
    if (pinVal && !/^[0-9]{4}$/.test(pinVal)) {
      return window.CfToast.show('Security PIN must be exactly 4 digits.', 'error');
    }

    const btn = document.getElementById('submitFoundBtn');
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Publishing...';

    try {
      const fd = new FormData();
      const buildingVal = document.getElementById('foundBuilding').value.trim();
      const floorVal = document.getElementById('foundFloor').value.trim();
      const roomVal = document.getElementById('foundRoom').value.trim();
      const rangeVal = document.getElementById('foundRoomRange').value.trim();
      const exactTimeVal = document.getElementById('foundExactTime').value.trim();
      const labelVal =
        document.getElementById('foundLocationLabel').value.trim() || buildingVal || 'Main Building';

      const locParts = [
        labelVal,
        floorVal,
        roomVal || (rangeVal ? `Expected: ${rangeVal}` : '')
      ].filter(Boolean);
      const fullLoc = locParts.join(' • ');

      const baseDesc = document.getElementById('foundDesc').value.trim();
      const extraDetails = [
        rangeVal && !roomVal ? `Expected Room Range: ${rangeVal}` : '',
        exactTimeVal ? `Found Time: ${exactTimeVal}` : ''
      ].filter(Boolean);
      const fullDesc = extraDetails.length
        ? `${baseDesc} (${extraDetails.join(' | ')})`
        : baseDesc;

      const latVal = document.getElementById('foundLat').value || '23.7692668';
      const lngVal = document.getElementById('foundLng').value || '90.4049922';

      fd.append('type', 'found');
      fd.append('title', document.getElementById('foundTitle').value.trim());
      fd.append('category', document.getElementById('foundCategory').value);
      fd.append('eventDate', document.getElementById('foundDate').value);
      fd.append('locationName', fullLoc);
      fd.append('coordinates.lat', latVal);
      fd.append('coordinates.lng', lngVal);
      fd.append('description', fullDesc);
      fd.append('proofQuestion', questionsList[0].question);
      fd.append('proofQuestions', JSON.stringify(questionsList));
      fd.append('dropAtSecurity', String(dropAtSecurity));
      if (pinVal) {
        fd.append('securityPin', pinVal);
      }

      Array.from(document.getElementById('foundPhotos').files || [])
        .slice(0, 3)
        .forEach((file) => fd.append('photos', file));

      const data = await api.post('/api/items', fd, { auth: true });
      if (!data.success) {
        window.CfToast.show(data.message || 'Could not publish found item', 'error');
        return;
      }

      const matchCount = Array.isArray(data.matches) ? data.matches.length : 0;
      const msg =
        matchCount > 0
          ? `Found item published! ${matchCount} matching lost report(s) alerted!`
          : 'Found item published! Thank you for helping the campus.';
      window.CfToast.show(msg, 'success');
      setTimeout(() => {
        window.location.href = '/';
      }, 700);
    } catch (_) {
      window.CfToast.show('Network error publishing item', 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-circle-check"></i> Publish Found Item';
    }
  });
})();
