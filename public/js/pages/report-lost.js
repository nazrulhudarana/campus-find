(() => {
  window.CampusFindShell?.mount('report-lost');

  const token = window.CampusFindSession?.requireAuth();
  if (!token) return;

  const api = window.CampusFindApi;
  const nowLocal = new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
  document.getElementById('lostDate').value = nowLocal;

  window.CampusFindMap?.initLocationPicker({
    mapId: 'lostMapPicker',
    latInputId: 'lostLat',
    lngInputId: 'lostLng',
    labelInputId: 'lostLocationLabel',
    buildingSelectId: 'lostBuilding',
    chipSelector: '.spot-chip'
  });

  document.getElementById('lostPhotos').addEventListener('change', (e) => {
    const preview = document.getElementById('lostPhotoPreview');
    preview.innerHTML = '';
    Array.from(e.target.files || [])
      .slice(0, 3)
      .forEach((file) => {
        const img = document.createElement('img');
        img.src = URL.createObjectURL(file);
        preview.appendChild(img);
      });
  });

  document.getElementById('reportLostForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('submitLostBtn');
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Submitting...';

    try {
      const fd = new FormData();
      const buildingVal = document.getElementById('lostBuilding').value.trim();
      const floorVal = document.getElementById('lostFloor').value.trim();
      const roomVal = document.getElementById('lostRoom').value.trim();
      const rangeVal = document.getElementById('lostRoomRange').value.trim();
      const exactTimeVal = document.getElementById('lostExactTime').value.trim();
      const labelVal =
        document.getElementById('lostLocationLabel').value.trim() || buildingVal || 'Main Building';

      const locParts = [
        labelVal,
        floorVal,
        roomVal || (rangeVal ? `Expected: ${rangeVal}` : '')
      ].filter(Boolean);
      const fullLoc = locParts.join(' • ');

      const baseDesc = document.getElementById('lostDesc').value.trim();
      const extraDetails = [
        rangeVal && !roomVal ? `Expected Room Range: ${rangeVal}` : '',
        exactTimeVal ? `Lost Time: ${exactTimeVal}` : ''
      ].filter(Boolean);
      const fullDesc = extraDetails.length
        ? `${baseDesc} (${extraDetails.join(' | ')})`
        : baseDesc;

      const latVal = document.getElementById('lostLat').value || '23.7692668';
      const lngVal = document.getElementById('lostLng').value || '90.4049922';

      fd.append('type', 'lost');
      fd.append('title', document.getElementById('lostTitle').value.trim());
      fd.append('category', document.getElementById('lostCategory').value);
      fd.append('eventDate', document.getElementById('lostDate').value);
      fd.append('locationName', fullLoc);
      fd.append('coordinates.lat', latVal);
      fd.append('coordinates.lng', lngVal);
      fd.append('description', fullDesc);

      Array.from(document.getElementById('lostPhotos').files || [])
        .slice(0, 3)
        .forEach((file) => fd.append('photos', file));

      const data = await api.post('/api/items', fd, { auth: true });
      if (!data.success) {
        window.CfToast.show(data.message || 'Could not submit lost report', 'error');
        return;
      }

      const matchCount = Array.isArray(data.matches) ? data.matches.length : 0;
      window.CfToast.show(
        matchCount > 0
          ? `Lost report posted! ${matchCount} potential match(es) found!`
          : 'Lost report posted successfully!',
        'success'
      );
      setTimeout(() => {
        window.location.href = '/';
      }, 700);
    } catch (_) {
      window.CfToast.show('Network error submitting report', 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-paper-plane"></i> Submit Lost Report';
    }
  });
})();
