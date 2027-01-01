(() => {
  window.CampusFindShell?.mount('map');

  const mapHelper = window.CampusFindMap;
  const api = window.CampusFindApi;
  const esc = (v = '') =>
    window.CampusFindSession?.escapeHtml
      ? window.CampusFindSession.escapeHtml(v)
      : String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  let allItems = [];
  let selectedType = 'all';
  let searchText = '';
  const markersById = new Map();

  const resolveReporterPic = (item) => {
    const direct = mapHelper.resolveReporterAvatar(item);
    if (direct) return direct;
    const rep = item?.reporter && typeof item.reporter === 'object' ? item.reporter : {};
    const repId = String(rep._id || rep.id || item?.reporter || '');
    const me = window.CampusFindSession?.getSavedUser() || {};
    if (!repId && me.avatarUrl) return String(me.avatarUrl).trim();
    return '';
  };

  const map = mapHelper.createLeafletMap('fullCampusMap', {
    center: mapHelper.MAIN_BUILDING_COORDS,
    zoom: 18,
    zoomControl: true
  });
  const markersLayer = window.L.layerGroup().addTo(map);

  const openDetailModal = (item) => {
    const modal = document.getElementById('fmDetailModal');
    const titleEl = document.getElementById('fmDetailTitle');
    const bodyEl = document.getElementById('fmDetailBody');
    if (!modal || !titleEl || !bodyEl || !item) return;

    const isFound = item.type === 'found';
    const repName =
      (item.reporter && typeof item.reporter === 'object' && item.reporter.name) || 'SEU Student';
    const repPic = resolveReporterPic(item);
    const photoSrc = Array.isArray(item.photos) && item.photos.length ? item.photos[0] : '';

    titleEl.textContent = item.title || 'Campus Item';
    bodyEl.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
        <div style="display:flex;align-items:center;gap:10px;">
          ${mapHelper.renderAvatarBadgeHtml(esc(repName), repPic, 'lg', isFound ? '#16a34a' : '#FF7900')}
          <div>
            <strong style="display:block;font-size:13.5px;color:#082B59;">${esc(repName)}</strong>
            <small style="color:#64748b;font-size:11.5px;">${esc(item.locationName || 'Main Building')}</small>
          </div>
        </div>
        <span class="cf-type-badge ${isFound ? 'found' : 'lost'}">${isFound ? 'FOUND' : 'LOST'}</span>
      </div>
      ${photoSrc ? `<img src="${esc(photoSrc)}" alt="${esc(item.title)}" style="width:100%;max-height:220px;object-fit:cover;border-radius:12px;" />` : ''}
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:12px;font-size:13px;color:#1e293b;">
        ${esc(item.description || 'No description provided.')}
      </div>
      <button type="button" class="cf-btn-primary" id="fmActionBtn" style="background:${isFound ? '#1261D6' : '#FF7900'};">
        <i class="fa-solid ${isFound ? 'fa-hand' : 'fa-box-open'}"></i>
        ${isFound ? 'Claim This Item' : 'I Found This Item'}
      </button>
    `;

    document.getElementById('fmActionBtn')?.addEventListener('click', () => {
      modal.classList.remove('open');
      if (!isFound) {
        window.location.assign(`/report-found.html?lostTitle=${encodeURIComponent(item.title || '')}`);
        return;
      }
      if (window.CampusFindClaims?.openClaimModal) {
        window.CampusFindClaims.openClaimModal(item, loadMapItems);
      } else {
        window.location.assign('/claims.html');
      }
    });

    modal.classList.add('open');
  };

  document.getElementById('fmDetailClose')?.addEventListener('click', () => {
    document.getElementById('fmDetailModal')?.classList.remove('open');
  });
  document.getElementById('fmDetailModal')?.addEventListener('click', (e) => {
    if (e.target.id === 'fmDetailModal') e.target.classList.remove('open');
  });

  map.on('popupopen', (e) => {
    const card = e.popup?.getElement()?.querySelector('.cf-clickable-popup');
    if (!card) return;
    const id = card.getAttribute('data-item-id');
    const foundItem = allItems.find((x) => String(x._id) === String(id));
    if (!foundItem) return;
    card.onclick = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      map.closePopup();
      openDetailModal(foundItem);
    };
  });

  const renderMapAndList = () => {
    markersLayer.clearLayers();
    markersById.clear();

    mapHelper.addCampusSpotMarkers(markersLayer);

    const q = searchText.trim().toLowerCase();
    const filtered = allItems.filter((it) => {
      if (selectedType !== 'all' && it.type !== selectedType) return false;
      if (!q) return true;
      const hay = `${it.title || ''} ${it.locationName || ''} ${it.description || ''}`.toLowerCase();
      return hay.includes(q);
    });

    document.getElementById('fmItemCount').textContent = String(filtered.length);
    const listEl = document.getElementById('fmItemsList');

    if (!filtered.length) {
      listEl.innerHTML = '<div class="cf-empty-feed">No pinned posts match this filter.</div>';
      return;
    }

    listEl.innerHTML = filtered
      .map((it) => {
        const isFound = it.type === 'found';
        const repName =
          (it.reporter && typeof it.reporter === 'object' && it.reporter.name) || 'SEU Student';
        const repPic = resolveReporterPic(it);
        const lat = Number(it?.coordinates?.lat);
        const lng = Number(it?.coordinates?.lng);
        const ring = isFound ? '#16a34a' : '#FF7900';

        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          const icon = window.L.divIcon({
            className: 'cf-map-profile-divicon',
            html: mapHelper.renderAvatarBadgeHtml(repName, repPic, 'map-pin', ring),
            iconSize: [38, 38],
            iconAnchor: [19, 19]
          });
          const m = window.L.marker([lat, lng], { icon })
            .bindPopup(
              `<div class="cf-map-popup-card cf-clickable-popup" data-item-id="${esc(it._id)}">
                ${mapHelper.renderAvatarBadgeHtml(esc(repName), repPic, 'lg', ring)}
                <div class="cf-map-popup-body">
                  <strong>${isFound ? 'FOUND' : 'LOST'}: ${esc(it.title || 'Item')}</strong>
                  <small>Posted by ${esc(repName)}</small>
                </div>
              </div>`,
              { className: 'cf-clean-popup' }
            )
            .bindTooltip(`${isFound ? 'FOUND' : 'LOST'}: ${esc(it.title || 'Item')}`);
          m.on('click', () => m.openPopup());
          m.addTo(markersLayer);
          markersById.set(String(it._id), { marker: m, lat, lng });
        }

        return `
          <div class="fm-item-tile" data-id="${esc(it._id)}">
            ${mapHelper.renderAvatarBadgeHtml(esc(repName), repPic, '', ring)}
            <div class="fm-item-meta">
              <div class="fm-item-top">
                <strong>${esc(it.title || 'Campus Item')}</strong>
                <span class="cf-type-badge ${isFound ? 'found' : 'lost'}">${isFound ? 'FOUND' : 'LOST'}</span>
              </div>
              <small>${esc(it.locationName || 'Main Building')} • ${esc(repName)}</small>
            </div>
          </div>
        `;
      })
      .join('');

    listEl.querySelectorAll('.fm-item-tile').forEach((tile) => {
      tile.addEventListener('click', () => {
        const entry = markersById.get(String(tile.dataset.id));
        if (entry) {
          map.setView([entry.lat, entry.lng], 18);
          entry.marker.openPopup();
        }
      });
    });
  };

  const loadMapItems = async () => {
    try {
      const data = await api.get('/api/items');
      allItems = (data.success && data.items) || [];
      renderMapAndList();
    } catch (_) {}
  };

  document.querySelectorAll('#fmTypePills .fm-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#fmTypePills .fm-pill').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      selectedType = btn.dataset.type || 'all';
      renderMapAndList();
    });
  });

  document.getElementById('fmSearchInput')?.addEventListener('input', (e) => {
    searchText = e.target.value || '';
    renderMapAndList();
  });

  document.querySelectorAll('#fmSpotsRow .fm-spot-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#fmSpotsRow .fm-spot-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      map.setView([Number(btn.dataset.lat), Number(btn.dataset.lng)], 18);
    });
  });

  loadMapItems();
})();
