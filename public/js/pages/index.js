window.CampusFindDashboard = (() => {
  const mapHelper = window.CampusFindMap;
  const api = window.CampusFindApi;
  const esc = (value = '') =>
    window.CampusFindSession?.escapeHtml
      ? window.CampusFindSession.escapeHtml(value)
      : String(value ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');

  let cachedItems = [];
  let activeFeedTab = 'all';
  let activeCategory = 'all';
  let activeLocation = 'all';
  let activeSort = 'latest';
  let activeQuery = '';
  const initialParams = new URLSearchParams(window.location.search);
  const initialParamView = initialParams.get('view');
  const initialSearchQuery = initialParams.get('q') || '';
  let activeViewMode = ['feed', 'profile', 'notifications', 'search', 'reports'].includes(
    initialParamView
  )
    ? initialParamView
    : 'home';
  let isFeedMode = activeViewMode === 'feed';
  let isProfileMode = activeViewMode === 'profile';
  let isNotificationsMode = activeViewMode === 'notifications';
  let isSearchMode = activeViewMode === 'search';
  let isReportsMode = activeViewMode === 'reports';
  let dashCampusMap = null;
  let dashMarkersLayer = null;

  const DYNAMIC_VIEW_IDS = new Set([
    'cfCampusNewsfeedSection',
    'cfProfileMount',
    'cfNotificationsMount',
    'cfSearchMount',
    'cfMyReportsMount'
  ]);

  const shortDept = (dept = '') => {
    const match = dept.match(/\(([^)]+)\)/);
    return match ? match[1] : dept || 'CSE';
  };

  const formatRelativeTime = (dateInput) => {
    if (!dateInput) return 'Recently';
    const diffSec = Math.max(1, Math.floor((Date.now() - new Date(dateInput).getTime()) / 1000));
    if (diffSec < 60) return `${diffSec}s ago`;
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin} min${diffMin === 1 ? '' : 's'} ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr} hour${diffHr === 1 ? '' : 's'} ago`;
    const diffDay = Math.floor(diffHr / 24);
    return `${diffDay} day${diffDay === 1 ? '' : 's'} ago`;
  };

  const renderUser = (user) => {
    if (!user) return;
    const deptShort = shortDept(user.department);
    const avatarUrl =
      user.avatarUrl ||
      `https://ui-avatars.com/api/?name=${encodeURIComponent(
        user.name || 'Student'
      )}&background=1261D6&color=ffffff&size=128`;

    ['pcTopAvatar', 'mobTopAvatar', 'dashProfileAvatar'].forEach((id) => {
      const img = document.getElementById(id);
      if (img) img.src = avatarUrl;
    });

    const nameEl = document.getElementById('dashUserName');
    const subEl = document.getElementById('dashUserSub');
    const ptsEl = document.getElementById('dashHeroPoints');
    const pcNameEl = document.getElementById('pcTopUserName');
    const pcSubEl = document.getElementById('pcTopUserSub');

    if (nameEl) nameEl.textContent = `${user.name}!`;
    if (subEl) subEl.textContent = `${user.studentId} • ${deptShort}`;
    if (ptsEl) ptsEl.textContent = `★ ${user.heroPoints ?? 0}`;
    if (pcNameEl) pcNameEl.textContent = user.name;
    if (pcSubEl) {
      pcSubEl.textContent =
        user.role === 'admin' ? 'Admin' : user.role === 'security' ? 'Security Desk' : 'Student';
    }

    const isStaff = ['admin', 'security'].includes(user.role);
    document.querySelectorAll('.cf-staff-only').forEach((el) => {
      el.style.display = isStaff ? '' : 'none';
    });
  };

  const ensureMapDetailModal = () => {
    let modal = document.getElementById('cfMapItemDetailModal');
    if (modal) return modal;

    modal = document.createElement('div');
    modal.id = 'cfMapItemDetailModal';
    modal.className = 'cf-modal-backdrop';
    modal.innerHTML = `
      <div class="cf-modal-card" style="max-width:520px;">
        <div class="cf-modal-head">
          <h3 id="cfDetailModalTitle">Item Details</h3>
          <button type="button" class="cf-modal-close" id="cfDetailModalClose" aria-label="Close">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>
        <div class="cf-modal-body" id="cfDetailModalBody"></div>
      </div>
    `;
    document.body.appendChild(modal);

    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.remove('open');
    });
    document.getElementById('cfDetailModalClose')?.addEventListener('click', () => {
      modal.classList.remove('open');
    });

    return modal;
  };

  const openItemDetailModal = (item) => {
    if (!item) return;
    const modal = ensureMapDetailModal();
    const titleEl = document.getElementById('cfDetailModalTitle');
    const bodyEl = document.getElementById('cfDetailModalBody');
    if (!modal || !titleEl || !bodyEl) return;

    const isFound = item.type === 'found';
    const reporterName =
      (item?.reporter && typeof item.reporter === 'object' && item.reporter.name) || 'SEU Student';
    const reporterPic = mapHelper.resolveReporterAvatar(item, window.CampusFindAuth?.getSavedUser());
    const photoSrc = Array.isArray(item.photos) && item.photos.length > 0 ? item.photos[0] : '';
    const me = window.CampusFindSession?.getSavedUser() || window.CampusFindAuth?.getSavedUser() || {};
    const myId = String(me?._id || me?.id || '');
    const repId = String(item?.reporter?._id || item?.reporter?.id || item?.reporter || '');
    const isOwner = Boolean(myId && repId && myId === repId);
    const canEdit = isOwner || ['admin', 'security'].includes(me?.role);
    const canDelete = isOwner || me?.role === 'admin';

    titleEl.textContent = item.title || 'Campus Item';

    bodyEl.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
        <div style="display:flex;align-items:center;gap:10px;">
          ${mapHelper.renderAvatarBadgeHtml(esc(reporterName), reporterPic, 'lg', isFound ? '#16a34a' : '#FF7900')}
          <div>
            <strong style="display:block;font-size:13.5px;color:#082B59;">${esc(reporterName)}</strong>
            <small style="color:#64748b;font-size:11.5px;">${esc(
              item.locationName || 'Main Building'
            )} • ${formatRelativeTime(item.eventDate || item.createdAt)}</small>
          </div>
        </div>
        <span class="cf-type-badge ${isFound ? 'found' : 'lost'}">
          ${isFound ? 'FOUND' : 'LOST'}
        </span>
      </div>

      ${
        photoSrc
          ? `<img src="${esc(photoSrc)}" alt="${esc(item.title)}" style="width:100%;max-height:220px;object-fit:cover;border-radius:12px;border:1px solid #e2e8f0;" />`
          : ''
      }

      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:12px;font-size:13px;color:#1e293b;line-height:1.5;">
        ${esc(item.description || 'No additional description provided.')}
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" class="cf-btn-primary" id="cfDetailActionBtn" style="flex:1;min-width:170px;background:${
          isFound ? '#1261D6' : '#FF7900'
        };">
          <i class="fa-solid ${isFound ? 'fa-hand' : 'fa-box-open'}"></i>
          ${isFound ? 'Claim This Item' : 'I Found This Item (Report Found)'}
        </button>
        <button type="button" class="cf-btn-secondary" id="cfDetailQrBtn" title="Generate QR Tag">
          <i class="fa-solid fa-qrcode"></i> QR
        </button>
      </div>

      ${
        canEdit || canDelete
          ? `
        <div style="display:flex;gap:8px;flex-wrap:wrap;padding-top:6px;border-top:1px solid #e2e8f0;">
          ${
            canEdit
              ? `<button type="button" class="cf-btn-secondary cf-btn-sm" id="cfDetailEditToggleBtn" style="flex:1;">
                  <i class="fa-solid fa-pen"></i> Edit Report
                </button>`
              : ''
          }
          ${
            canDelete
              ? `<button type="button" class="cf-btn-secondary cf-btn-sm" id="cfDetailDeleteBtn" style="flex:1;color:#dc2626;border-color:#fecaca;background:#fef2f2;">
                  <i class="fa-solid fa-trash"></i> Delete Report
                </button>`
              : ''
          }
        </div>
        <form id="cfDetailEditForm" style="display:none;background:#f8fafc;border:1px solid #dbeafe;border-radius:12px;padding:12px;">
          <div class="cf-form-group">
            <label>Title</label>
            <input type="text" id="cfEditTitle" class="cf-input" value="${esc(item.title || '')}" required />
          </div>
          <div class="cf-form-group">
            <label>Location</label>
            <input type="text" id="cfEditLocation" class="cf-input" value="${esc(item.locationName || '')}" required />
          </div>
          <div class="cf-form-group">
            <label>Description</label>
            <textarea id="cfEditDesc" class="cf-input" rows="3" required>${esc(item.description || '')}</textarea>
          </div>
          <button type="submit" class="cf-btn-primary">
            <i class="fa-solid fa-floppy-disk"></i> Save Changes
          </button>
        </form>
      `
          : ''
      }
    `;

    document.getElementById('cfDetailQrBtn')?.addEventListener('click', () => {
      modal.classList.remove('open');
      window.CampusFindModals?.openQrModal(item._id);
    });

    document.getElementById('cfDetailEditToggleBtn')?.addEventListener('click', () => {
      const f = document.getElementById('cfDetailEditForm');
      if (f) f.style.display = f.style.display === 'none' ? 'block' : 'none';
    });

    document.getElementById('cfDetailEditForm')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const payload = {
        title: document.getElementById('cfEditTitle')?.value.trim() || '',
        locationName: document.getElementById('cfEditLocation')?.value.trim() || '',
        description: document.getElementById('cfEditDesc')?.value.trim() || ''
      };
      const res = await api.patch(`/api/items/${encodeURIComponent(item._id)}`, payload, { auth: true });
      if (!res?.success) {
        return window.CfToast?.show(res?.message || 'Could not update item', 'error');
      }
      window.CfToast?.show('Item updated!', 'success');
      modal.classList.remove('open');
      const u = window.CampusFindAuth?.getSavedUser();
      await loadRealData(u);
      if (isSearchMode) window.CampusFindSearch?.runSearch();
      if (isReportsMode) window.CampusFindMyReports?.loadMyReports();
    });

    document.getElementById('cfDetailDeleteBtn')?.addEventListener('click', async () => {
      if (!window.confirm('Delete this report permanently?')) return;
      const res = await api.del(`/api/items/${encodeURIComponent(item._id)}`, { auth: true });
      if (!res?.success) {
        return window.CfToast?.show(res?.message || 'Could not delete item', 'error');
      }
      window.CfToast?.show('Item deleted', 'success');
      modal.classList.remove('open');
      const u = window.CampusFindAuth?.getSavedUser();
      await loadRealData(u);
      if (isSearchMode) window.CampusFindSearch?.runSearch();
      if (isReportsMode) window.CampusFindMyReports?.loadMyReports();
    });

    document.getElementById('cfDetailActionBtn')?.addEventListener('click', () => {
      modal.classList.remove('open');
      if (!isFound) {
        const targetUrl = `/report-found.html?lostTitle=${encodeURIComponent(item.title || '')}`;
        window.location.assign(targetUrl);
        return;
      }
      if (window.CampusFindClaims?.openClaimModal) {
        window.CampusFindClaims.openClaimModal(item, () => {
          const u = window.CampusFindAuth?.getSavedUser();
          loadRealData(u);
        });
      } else if (window.CampusFindModals?.openClaimModal) {
        window.CampusFindModals.openClaimModal(item);
      } else {
        window.location.assign(`/claims.html?itemId=${encodeURIComponent(item._id || '')}`);
      }
    });

    modal.classList.add('open');
  };

  const plotItemMarkersOnDashboardMap = () => {
    if (!dashCampusMap || !dashMarkersLayer || !window.L) return;
    dashMarkersLayer.clearLayers();

    mapHelper.addCampusSpotMarkers(dashMarkersLayer);

    cachedItems.forEach((item) => {
      const lat = Number(item?.coordinates?.lat);
      const lng = Number(item?.coordinates?.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

      const isFound = item.type === 'found';
      const reporterName =
        (item?.reporter && typeof item.reporter === 'object' && item.reporter.name) || 'SEU Student';
      const reporterPic = mapHelper.resolveReporterAvatar(item, window.CampusFindAuth?.getSavedUser());
      const ringColor = isFound ? '#16a34a' : '#FF7900';

      const avatarIcon = window.L.divIcon({
        className: 'cf-map-profile-divicon',
        html: mapHelper.renderAvatarBadgeHtml(reporterName, reporterPic, 'map-pin', ringColor),
        iconSize: [38, 38],
        iconAnchor: [19, 19]
      });

      const marker = window.L.marker([lat, lng], { icon: avatarIcon });

      marker.bindPopup(
        `<div class="cf-map-popup-card cf-clickable-popup" data-item-id="${esc(item._id)}">
          ${mapHelper.renderAvatarBadgeHtml(esc(reporterName), reporterPic, 'lg', ringColor)}
          <div class="cf-map-popup-body">
            <strong>${isFound ? 'FOUND' : 'LOST'}: ${esc(item.title || 'Item')}</strong>
            <small>Posted by ${esc(reporterName)}</small>
          </div>
        </div>`,
        { className: 'cf-clean-popup' }
      );

      marker.bindTooltip(`${isFound ? 'FOUND' : 'LOST'}: ${esc(item.title || 'Item')}`);

      marker.on('click', () => {
        marker.openPopup();
      });

      marker.addTo(dashMarkersLayer);
    });
  };

  const ensureDashboardMapView = () => {
    const mapEl = document.getElementById('campusMapPreview');
    if (!mapEl) return;

    if (!mapEl.dataset.cfMapEnhanced) {
      mapEl.dataset.cfMapEnhanced = '1';
      mapEl.classList.add('cf-dash-map-host');

      const headerBar = document.createElement('div');
      headerBar.className = 'cf-dash-map-meta';
      headerBar.innerHTML = `
        <div>
          <strong><i class="fa-solid fa-university"></i> Southeast University Campus Map</strong>
          <span>Main Building, Textile Old Building, Cafeteria, Central Library, Male Prayer Room &amp; Pharmacy Library</span>
        </div>
        <button type="button" id="cfCenterSeuBtn" class="cf-mini-tool-btn">
          <i class="fa-solid fa-crosshairs"></i> Reset View
        </button>
      `;

      const chipsBar = document.createElement('div');
      chipsBar.className = 'cf-dash-spot-chips';
      chipsBar.innerHTML = mapHelper.SEU_SPOTS.map(
        (s, idx) => `
          <button type="button" class="cf-dash-spot-chip ${idx === 0 ? 'active' : ''}" data-lat="${s.lat}" data-lng="${s.lng}">
            <i class="fa-solid fa-location-dot"></i> ${s.name}
          </button>
        `
      ).join('');

      const canvasDiv = document.createElement('div');
      canvasDiv.id = 'cfSeuLeafletCanvas';
      canvasDiv.className = 'cf-dash-leaflet-canvas';

      mapEl.innerHTML = '';
      mapEl.appendChild(headerBar);
      mapEl.appendChild(chipsBar);
      mapEl.appendChild(canvasDiv);

      document.getElementById('cfCenterSeuBtn')?.addEventListener('click', () => {
        dashCampusMap?.setView(mapHelper.MAIN_BUILDING_COORDS, 17);
      });

      chipsBar.querySelectorAll('.cf-dash-spot-chip').forEach((btn) => {
        btn.addEventListener('click', () => {
          chipsBar
            .querySelectorAll('.cf-dash-spot-chip')
            .forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          const lat = Number(btn.dataset.lat);
          const lng = Number(btn.dataset.lng);
          if (Number.isFinite(lat) && Number.isFinite(lng)) {
            dashCampusMap?.setView([lat, lng], 18);
          }
        });
      });
    }

    const canvasTarget = document.getElementById('cfSeuLeafletCanvas');
    if (window.L && canvasTarget && !dashCampusMap) {
      try {
        dashCampusMap = mapHelper.createLeafletMap(canvasTarget, {
          center: mapHelper.MAIN_BUILDING_COORDS,
          zoom: 17,
          zoomControl: true
        });
        dashMarkersLayer = window.L.layerGroup().addTo(dashCampusMap);

        dashCampusMap.on('popupopen', (e) => {
          const popupEl = e.popup?.getElement();
          const clickableCard = popupEl?.querySelector('.cf-clickable-popup');
          if (!clickableCard) return;
          const itemId = clickableCard.getAttribute('data-item-id');
          const targetItem = cachedItems.find((it) => String(it._id) === String(itemId));
          if (!targetItem) return;
          clickableCard.onclick = (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            dashCampusMap.closePopup();
            openItemDetailModal(targetItem);
          };
        });
      } catch (_) {}
    }

    plotItemMarkersOnDashboardMap();
    setTimeout(() => {
      try {
        dashCampusMap?.invalidateSize();
      } catch (_) {}
    }, 120);
  };

  const ensureProfileMount = () => {
    let mount = document.getElementById('cfProfileMount');
    if (mount) return mount;

    const mainContent = document.querySelector('#dashboardView .main-content');
    if (!mainContent) return null;

    mount = document.createElement('section');
    mount.id = 'cfProfileMount';
    mount.style.display = 'none';
    mainContent.appendChild(mount);
    return mount;
  };

  const ensureNotificationsMount = () => {
    let mount = document.getElementById('cfNotificationsMount');
    if (mount) return mount;

    const mainContent = document.querySelector('#dashboardView .main-content');
    if (!mainContent) return null;

    mount = document.createElement('section');
    mount.id = 'cfNotificationsMount';
    mount.style.display = 'none';
    mainContent.appendChild(mount);
    return mount;
  };

  const ensureSearchMount = () => {
    let mount = document.getElementById('cfSearchMount');
    if (mount) return mount;

    const mainContent = document.querySelector('#dashboardView .main-content');
    if (!mainContent) return null;

    mount = document.createElement('section');
    mount.id = 'cfSearchMount';
    mount.style.display = 'none';
    mainContent.appendChild(mount);
    return mount;
  };

  const ensureMyReportsMount = () => {
    let mount = document.getElementById('cfMyReportsMount');
    if (mount) return mount;

    const mainContent = document.querySelector('#dashboardView .main-content');
    if (!mainContent) return null;

    mount = document.createElement('section');
    mount.id = 'cfMyReportsMount';
    mount.style.display = 'none';
    mainContent.appendChild(mount);
    return mount;
  };

  const setActiveNavHighlight = (mode) => {
    const trackedTabs = new Set(['home', 'feed', 'search', 'reports', 'profile', 'notifications']);
    document.querySelectorAll('.pc-nav-btn, .drawer-link, .nav-item').forEach((btn) => {
      const t = btn.dataset.tab;
      if (trackedTabs.has(t)) {
        btn.classList.toggle('active', t === mode);
      } else {
        btn.classList.remove('active');
      }
    });
  };

  const switchViewMode = (mode, opts = {}) => {
    const resolvedMode = ['home', 'feed', 'profile', 'notifications', 'search', 'reports'].includes(
      mode
    )
      ? mode
      : 'home';

    activeViewMode = resolvedMode;
    isFeedMode = resolvedMode === 'feed';
    isProfileMode = resolvedMode === 'profile';
    isNotificationsMode = resolvedMode === 'notifications';
    isSearchMode = resolvedMode === 'search';
    isReportsMode = resolvedMode === 'reports';

    const mainContent = document.querySelector('#dashboardView .main-content');
    const feedSec = ensureNewsfeedSection();
    const profSec = ensureProfileMount();
    const notifSec = ensureNotificationsMount();
    const searchSec = ensureSearchMount();
    const reportsSec = ensureMyReportsMount();
    if (!mainContent || !feedSec || !profSec || !notifSec || !searchSec || !reportsSec) return;

    Array.from(mainContent.children).forEach((child) => {
      if (DYNAMIC_VIEW_IDS.has(child.id)) return;
      child.style.display = resolvedMode === 'home' ? '' : 'none';
    });

    feedSec.style.display = isFeedMode ? 'flex' : 'none';
    profSec.style.display = isProfileMode ? 'block' : 'none';
    notifSec.style.display = isNotificationsMode ? 'block' : 'none';
    searchSec.style.display = isSearchMode ? 'block' : 'none';
    reportsSec.style.display = isReportsMode ? 'block' : 'none';

    setActiveNavHighlight(resolvedMode);

    if (isFeedMode) {
      renderNewsfeedCards();
    } else if (isProfileMode) {
      window.CampusFindProfile?.renderProfileView('cfProfileMount');
    } else if (isNotificationsMode) {
      window.CampusFindNotifications?.renderNotificationsView('cfNotificationsMount', {
        forceFetch: true
      });
    } else if (isSearchMode) {
      window.CampusFindSearch?.renderSearchView('cfSearchMount', {
        query: opts.query,
        seedItems: cachedItems,
        focusInput: Boolean(opts.focusInput)
      });
    } else if (isReportsMode) {
      window.CampusFindMyReports?.renderMyReportsView('cfMyReportsMount', {
        seedItems: cachedItems
      });
    } else {
      ensureDashboardMapView();
    }

    if (!opts.skipScroll) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const populateFilterOptions = () => {
    const catSel = document.getElementById('cfFeedCategorySel');
    const locSel = document.getElementById('cfFeedLocationSel');

    if (catSel) {
      const prev = activeCategory;
      const cats = Array.from(new Set(cachedItems.map((i) => i.category).filter(Boolean)));
      catSel.innerHTML =
        '<option value="all">Category: All</option>' +
        cats.map((c) => `<option value="${c}">${c}</option>`).join('');
      catSel.value = cats.includes(prev) ? prev : 'all';
      activeCategory = catSel.value;
    }

    if (locSel) {
      const prev = activeLocation;
      const locs = Array.from(
        new Set(
          cachedItems
            .map((i) => String(i.locationName || '').split('•')[0].trim())
            .filter(Boolean)
        )
      );
      locSel.innerHTML =
        '<option value="all">Location: All</option>' +
        locs.map((l) => `<option value="${l}">${l}</option>`).join('');
      locSel.value = locs.includes(prev) ? prev : 'all';
      activeLocation = locSel.value;
    }
  };

  const ensureNewsfeedSection = () => {
    let sec = document.getElementById('cfCampusNewsfeedSection');
    if (sec) return sec;

    const mainContent = document.querySelector('#dashboardView .main-content');
    if (!mainContent) return null;

    sec = document.createElement('section');
    sec.id = 'cfCampusNewsfeedSection';
    sec.className = 'cf-feed-shell';
    sec.style.display = isFeedMode ? 'flex' : 'none';
    sec.innerHTML = `
      <div class="cf-feed-hero">
        <div class="cf-feed-hero-inner">
          <div class="cf-feed-hero-icon"><i class="fa-solid fa-users"></i></div>
          <div>
            <h2>Community <span>Feed</span></h2>
            <p>Browse lost and found items shared by our SEU community</p>
          </div>
        </div>
      </div>

      <div class="cf-pill-bar" id="cfFeedPillBar">
        <button type="button" class="cf-pill-btn active" data-feed="all">
          <i class="fa-solid fa-border-all"></i> <span>All Posts</span>
        </button>
        <button type="button" class="cf-pill-btn" data-feed="lost">
          <i class="fa-solid fa-circle-exclamation"></i> <span>Lost</span>
        </button>
        <button type="button" class="cf-pill-btn" data-feed="found">
          <i class="fa-solid fa-circle-check"></i> <span>Found</span>
        </button>
        <button type="button" class="cf-pill-btn" data-feed="campus">
          <i class="fa-solid fa-location-dot"></i> <span>My Campus</span>
        </button>
      </div>

      <div class="cf-feed-search-row">
        <div class="cf-feed-search-wrap">
          <i class="fa-solid fa-magnifying-glass"></i>
          <input type="text" id="cfFeedSearchInput" placeholder="Search items..." />
        </div>
        <button type="button" class="cf-filter-toggle-btn" id="cfFilterToggleBtn" aria-expanded="false">
          <i class="fa-solid fa-sliders"></i>
          <span>Filter</span>
          <i class="fa-solid fa-chevron-down" id="cfFilterChev"></i>
        </button>
      </div>

      <div class="cf-filter-drawer" id="cfFilterDrawer">
        <div class="cf-select-row">
          <select id="cfFeedCategorySel" class="cf-mini-select">
            <option value="all">Category: All</option>
          </select>
          <select id="cfFeedLocationSel" class="cf-mini-select">
            <option value="all">Location: All</option>
          </select>
          <select id="cfFeedSortSel" class="cf-mini-select">
            <option value="latest">Sort: Latest First</option>
            <option value="claims">Sort: Most Claims</option>
          </select>
          <button type="button" id="cfFeedRefreshBtn" class="cf-refresh-btn">
            <i class="fa-solid fa-rotate-right"></i> <span>Refresh</span>
          </button>
        </div>
      </div>

      <div class="cf-feed-list" id="cfNewsfeedGrid"></div>
    `;

    mainContent.appendChild(sec);

    sec.querySelectorAll('.cf-pill-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeFeedTab = btn.dataset.feed || 'all';
        sec.querySelectorAll('.cf-pill-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        renderNewsfeedCards();
      });
    });

    document.getElementById('cfFilterToggleBtn')?.addEventListener('click', () => {
      const drawer = document.getElementById('cfFilterDrawer');
      const chev = document.getElementById('cfFilterChev');
      const btn = document.getElementById('cfFilterToggleBtn');
      const opened = drawer?.classList.toggle('open');
      btn?.setAttribute('aria-expanded', String(Boolean(opened)));
      if (chev) {
        chev.className = opened ? 'fa-solid fa-chevron-up' : 'fa-solid fa-chevron-down';
      }
    });

    document.getElementById('cfFeedSearchInput')?.addEventListener('input', (e) => {
      activeQuery = e.target.value || '';
      renderNewsfeedCards();
    });

    document.getElementById('cfFeedCategorySel')?.addEventListener('change', (e) => {
      activeCategory = e.target.value || 'all';
      renderNewsfeedCards();
    });

    document.getElementById('cfFeedLocationSel')?.addEventListener('change', (e) => {
      activeLocation = e.target.value || 'all';
      renderNewsfeedCards();
    });

    document.getElementById('cfFeedSortSel')?.addEventListener('change', (e) => {
      activeSort = e.target.value || 'latest';
      renderNewsfeedCards();
    });

    document.getElementById('cfFeedRefreshBtn')?.addEventListener('click', () => {
      const u = window.CampusFindAuth?.getSavedUser();
      loadRealData(u);
    });

    return sec;
  };

  const renderNewsfeedCards = () => {
    ensureNewsfeedSection();
    populateFilterOptions();

    const grid = document.getElementById('cfNewsfeedGrid');
    if (!grid) return;

    const q = activeQuery.trim().toLowerCase();

    let filtered = cachedItems.filter((item) => {
      if (activeFeedTab === 'lost' && item.type !== 'lost') return false;
      if (activeFeedTab === 'found' && item.type !== 'found') return false;
      if (activeFeedTab === 'campus') {
        const loc = String(item.locationName || '').toLowerCase();
        if (
          !loc.includes('seu') &&
          !loc.includes('campus') &&
          !loc.includes('building') &&
          !loc.includes('textile') &&
          !loc.includes('cafeteria') &&
          !loc.includes('library') &&
          !loc.includes('prayer')
        ) {
          return false;
        }
      }

      if (activeCategory !== 'all' && item.category !== activeCategory) {
        return false;
      }

      if (activeLocation !== 'all') {
        const baseLoc = String(item.locationName || '').split('•')[0].trim();
        if (baseLoc !== activeLocation) return false;
      }

      if (q) {
        const hay = `${item.title || ''} ${item.description || ''} ${item.locationName || ''} ${
          item.category || ''
        } ${item.reporter?.name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    if (activeSort === 'claims') {
      filtered = [...filtered].sort((a, b) => Number(b.claimCount ?? 0) - Number(a.claimCount ?? 0));
    } else {
      filtered = [...filtered].sort(
        (a, b) => new Date(b.createdAt || b.eventDate || 0) - new Date(a.createdAt || a.eventDate || 0)
      );
    }

    if (filtered.length === 0) {
      grid.innerHTML =
        '<div class="cf-empty-feed">No lost or found posts match your current filter.</div>';
      return;
    }

    const fallbackImg =
      'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=400&q=80';

    grid.innerHTML = filtered
      .map((item) => {
        const imgSrc =
          Array.isArray(item.photos) && item.photos.length > 0 ? item.photos[0] : fallbackImg;
        const isFound = item.type === 'found';
        const isApproved = Boolean(item.hasApprovedClaim || item.displayStatus === 'approved');
        const claimCount = Number(item.claimCount ?? 0);
        const rejectedCount = Number(item.rejectedCount ?? 0);
        const relTime = formatRelativeTime(item.eventDate || item.createdAt);

        const rightStatsHtml = isFound
          ? `
            <div class="cf-stat-pair">
              <div class="cf-stat-box claims">
                <i class="fa-solid fa-users"></i>
                <strong>${claimCount}</strong>
                <span>Claim${claimCount === 1 ? '' : 's'}</span>
              </div>
              <div class="cf-stat-box rejected">
                <i class="fa-solid fa-circle-xmark"></i>
                <strong>${rejectedCount}</strong>
                <span>Rejected</span>
              </div>
            </div>
            <button type="button" class="cf-view-details-btn" data-action="claim" data-item-id="${item._id}">
              Claim Item <i class="fa-solid fa-arrow-right"></i>
            </button>
          `
          : `
            <button type="button" class="cf-view-details-btn lost-found-btn" data-action="report-found" data-item-title="${encodeURIComponent(
              item.title || ''
            )}">
              I Found This <i class="fa-solid fa-arrow-right"></i>
            </button>
          `;

        return `
          <article class="cf-feed-row-card">
            <img src="${esc(imgSrc)}" alt="${esc(item.title)}" class="cf-feed-thumb" />

            <div class="cf-feed-main">
              <div class="cf-feed-top">
                <h3 class="cf-feed-title">${esc(item.title)}</h3>
                <span class="cf-type-badge ${isFound ? 'found' : 'lost'}">
                  <i class="fa-solid ${isFound ? 'fa-circle-check' : 'fa-circle-exclamation'}"></i>
                  ${isFound ? 'FOUND' : 'LOST'}
                </span>
              </div>

              <p class="cf-feed-summary">${esc(item.description || '')}</p>

              <div class="cf-feed-submeta">
                <span><i class="fa-solid fa-location-dot"></i> ${esc(item.locationName || 'Main Building')}</span>
                <span><i class="fa-regular fa-clock"></i> ${relTime}</span>
              </div>

              ${
                isApproved
                  ? `
                <div class="cf-returned-banner">
                  <span><i class="fa-solid fa-circle-check"></i> Returned to <strong>${esc(
                    item.approvedRecipientName || 'Verified Claimant'
                  )}</strong></span>
                  <span class="cf-returned-pill"><i class="fa-solid fa-check"></i> Approved</span>
                </div>
              `
                  : ''
              }
            </div>

            <div class="cf-feed-right-panel">
              ${rightStatsHtml}
            </div>
          </article>
        `;
      })
      .join('');

    grid.querySelectorAll('.cf-view-details-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const action = btn.dataset.action;
        if (action === 'report-found') {
          const t = decodeURIComponent(btn.dataset.itemTitle || '');
          window.location.href = t
            ? `/report-found.html?lostTitle=${encodeURIComponent(t)}`
            : '/report-found.html';
          return;
        }

        const targetItem = cachedItems.find((it) => String(it._id) === String(btn.dataset.itemId));
        if (!targetItem) return;
        if (window.CampusFindClaims) {
          window.CampusFindClaims.openClaimModal(targetItem, () => {
            const u = window.CampusFindAuth?.getSavedUser();
            loadRealData(u);
          });
        } else {
          window.CampusFindModals?.openClaimModal(targetItem);
        }
      });
    });
  };

  const openClaimsPage = () => {
    window.location.href = '/claims.html';
  };

  const loadRealData = async (currentUser) => {
    renderUser(currentUser);
    ensureNewsfeedSection();
    ensureProfileMount();
    ensureNotificationsMount();
    ensureSearchMount();
    ensureMyReportsMount();

    try {
      const statsData = await api.get('/api/admin/stats');
      if (statsData.success && statsData.stats) {
        document.getElementById('statTotal').textContent = statsData.stats.total ?? 0;
        document.getElementById('statMatched').textContent = statsData.stats.matched ?? 0;
        document.getElementById('statPending').textContent = statsData.stats.pending ?? 0;
        document.getElementById('statResolved').textContent = statsData.stats.resolved ?? 0;
      }
    } catch (_) {}

    try {
      const itemsData = await api.get('/api/items');
      const items = (itemsData.success && itemsData.items) || [];
      cachedItems = items;
      window.CampusFindNotifications?.refresh({
        dashboardListId: 'dashboardNotifList'
      }).then(() => {
        if (isNotificationsMode) {
          window.CampusFindNotifications?.renderNotificationsView('cfNotificationsMount');
        }
      });

      if (isFeedMode) {
        renderNewsfeedCards();
      } else if (isProfileMode) {
        window.CampusFindProfile?.renderProfileView('cfProfileMount');
      } else if (isNotificationsMode) {
        window.CampusFindNotifications?.renderNotificationsView('cfNotificationsMount');
      } else if (isSearchMode) {
        window.CampusFindSearch?.renderSearchView('cfSearchMount', {
          seedItems: cachedItems
        });
      } else if (isReportsMode) {
        window.CampusFindMyReports?.renderMyReportsView('cfMyReportsMount', {
          seedItems: cachedItems
        });
      } else {
        ensureDashboardMapView();
      }

      const container = document.getElementById('recentItemsList');
      if (!container) return;

      if (items.length === 0) {
        container.innerHTML =
          '<p class="item-meta">No recent Lost &amp; Found reports yet. Click "Report Lost" or "Report Found" to post.</p>';
        return;
      }

      const latest = items[0];
      const imgSrc =
        latest.photos && latest.photos.length
          ? latest.photos[0]
          : 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=300&q=80';
      const isFound = latest.type === 'found';
      const isApproved = Boolean(latest.hasApprovedClaim || latest.displayStatus === 'approved');
      const claimCount = Number(latest.claimCount ?? 0);
      const rejectedCount = Number(latest.rejectedCount ?? 0);

      container.innerHTML = `
        <article class="item-card">
          <img src="${esc(imgSrc)}" alt="${esc(latest.title)}" class="item-thumb" />
          <div class="item-body">
            <div class="item-top-row">
              <strong>${esc(latest.title)}</strong>
              <span class="badge-lost">${
                isApproved ? 'Approved' : isFound ? 'Found' : 'Lost'
              }</span>
            </div>
            <p class="item-meta"><i class="fa-solid fa-location-dot"></i> ${esc(
              latest.locationName || latest.locationLabel || 'Main Building'
            )}</p>
            <p class="item-meta" style="font-weight:700;">
              ${
                isFound
                  ? `${claimCount} Claim(s) • ${rejectedCount} Rejected`
                  : 'Lost item report • Report if found'
              }
            </p>
            <button class="match-banner" type="button" id="recentClaimBtn">
              <span><i class="fa-solid ${isFound ? 'fa-hand' : 'fa-box-open'}"></i> ${
                isFound
                  ? isApproved
                    ? 'Approved • View / Chat'
                    : 'Claim Item'
                  : 'I Found This Item'
              }</span>
              <span>&rsaquo;</span>
            </button>
          </div>
        </article>
      `;

      document.getElementById('recentClaimBtn')?.addEventListener('click', () => {
        if (!isFound) {
          window.location.href = `/report-found.html?lostTitle=${encodeURIComponent(
            latest.title || ''
          )}`;
          return;
        }
        if (window.CampusFindClaims) {
          window.CampusFindClaims.openClaimModal(latest, () => {
            const u = window.CampusFindAuth?.getSavedUser();
            loadRealData(u);
          });
        } else {
          window.CampusFindModals?.openClaimModal(latest);
        }
      });
    } catch (_) {}
  };

  const setupUserDropdown = (btnId, ddId) => {
    const btn = document.getElementById(btnId);
    const dd = document.getElementById(ddId);
    if (!btn || !dd) return;

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      document.querySelectorAll('.user-dropdown.open').forEach((other) => {
        if (other !== dd) other.classList.remove('open');
      });
      const next = !dd.classList.contains('open');
      dd.classList.toggle('open', next);
      btn.setAttribute('aria-expanded', String(next));
    });

    dd.querySelectorAll('[data-action]').forEach((item) => {
      item.addEventListener('click', () => {
        dd.classList.remove('open');
        const action = item.dataset.action;
        if (action === 'logout') {
          window.CampusFindAuth?.showLanding();
        } else if (action === 'profile') {
          switchViewMode('profile');
        }
      });
    });
  };

  document.addEventListener('DOMContentLoaded', () => {
    if (activeViewMode === 'search') {
      switchViewMode('search', { query: initialSearchQuery });
    } else if (activeViewMode !== 'home') {
      switchViewMode(activeViewMode);
    } else {
      setActiveNavHighlight('home');
      ensureDashboardMapView();
    }

    setInterval(() => {
      if (document.visibilityState === 'visible') {
        window.CampusFindNotifications?.refreshUnreadCount();
      }
    }, 45000);

    document.getElementById('viewFullMapLink')?.addEventListener('click', (e) => {
      e.preventDefault();
      window.location.href = '/map.html';
    });

    document.querySelectorAll('.pc-search-box input').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        const val = e.target.value || '';
        activeQuery = val;
        if (!isSearchMode) {
          switchViewMode('search', { query: val, skipScroll: true });
        } else {
          window.CampusFindSearch?.setQuery(val);
        }
      });
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          const val = inp.value || '';
          if (!isSearchMode) {
            switchViewMode('search', { query: val });
          } else {
            window.CampusFindSearch?.setQuery(val, { immediate: true });
          }
        }
      });
    });

    document.querySelectorAll('[data-tab="home"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        switchViewMode('home');
      });
    });

    document.querySelectorAll('[data-tab="feed"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        switchViewMode('feed');
      });
    });

    document.querySelectorAll('[data-tab="profile"]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        document.getElementById('mobileDrawer')?.classList.remove('open');
        document.getElementById('drawerBackdrop')?.classList.remove('open');
        switchViewMode('profile');
      });
    });

    const openNotificationsView = (e) => {
      e?.preventDefault();
      document.getElementById('mobileDrawer')?.classList.remove('open');
      document.getElementById('drawerBackdrop')?.classList.remove('open');
      switchViewMode('notifications');
    };

    document.querySelectorAll('[data-tab="notifications"]').forEach((btn) => {
      btn.addEventListener('click', openNotificationsView);
    });
    document.getElementById('pcNotifBtn')?.addEventListener('click', openNotificationsView);
    document.getElementById('mobNotifBtn')?.addEventListener('click', openNotificationsView);
    document.getElementById('notifViewAllLink')?.addEventListener('click', openNotificationsView);

    document.querySelectorAll('[data-tab="search"]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        document.getElementById('mobileDrawer')?.classList.remove('open');
        document.getElementById('drawerBackdrop')?.classList.remove('open');
        switchViewMode('search', { focusInput: true });
      });
    });

    document.querySelectorAll('[data-tab="reports"]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        document.getElementById('mobileDrawer')?.classList.remove('open');
        document.getElementById('drawerBackdrop')?.classList.remove('open');
        switchViewMode('reports');
      });
    });

    document.getElementById('recentViewAllLink')?.addEventListener('click', (e) => {
      e.preventDefault();
      switchViewMode('feed');
    });

    document.querySelectorAll('[data-tab="hero"]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        window.CampusFindModals?.openLeaderboardModal();
      });
    });

    document.querySelectorAll('[data-tab="admin"]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        window.location.href = '/admin.html';
      });
    });

    document.querySelectorAll('[data-tab="map"]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        document.getElementById('mobileDrawer')?.classList.remove('open');
        document.getElementById('drawerBackdrop')?.classList.remove('open');
        window.location.href = '/map.html';
      });
    });

    document.getElementById('mobReportLostBtn')?.addEventListener('click', () => {
      window.location.href = '/report-lost.html';
    });
    document.getElementById('mobReportFoundBtn')?.addEventListener('click', () => {
      window.location.href = '/report-found.html';
    });
    document.getElementById('qaReportLostBtn')?.addEventListener('click', () => {
      window.location.href = '/report-lost.html';
    });
    document.getElementById('qaReportFoundBtn')?.addEventListener('click', () => {
      window.location.href = '/report-found.html';
    });
    document.getElementById('openReportBtn')?.addEventListener('click', () => {
      window.location.href = '/report-lost.html';
    });

    document.querySelectorAll('[data-tab="report-lost"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        window.location.href = '/report-lost.html';
      });
    });
    document.querySelectorAll('[data-tab="report-found"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        window.location.href = '/report-found.html';
      });
    });

    document.querySelectorAll('[data-tab="claims"]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        openClaimsPage();
      });
    });

    document.getElementById('qaSearchBtn')?.addEventListener('click', () => {
      switchViewMode('search', { focusInput: true });
    });
    document.getElementById('openSearchBtn')?.addEventListener('click', () => {
      switchViewMode('search', { focusInput: true });
    });
    document.getElementById('qaMapBtn')?.addEventListener('click', () => {
      window.location.href = '/map.html';
    });
    document.getElementById('pcExploreMapBtn')?.addEventListener('click', () => {
      window.location.href = '/map.html';
    });

    document.getElementById('qrCenterBtn')?.addEventListener('click', () => {
      window.CampusFindModals?.openQrModal();
    });
    document.getElementById('qaScanQrBtn')?.addEventListener('click', () => {
      window.CampusFindModals?.openQrModal();
    });

    document
      .querySelectorAll('.mobile-hero-banner button, .pc-points-cta, .hero-points-pill, #pcJoinHeroBtn')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          window.CampusFindModals?.openLeaderboardModal();
        });
      });

    setupUserDropdown('pcUserMenuBtn', 'pcUserDropdown');
    setupUserDropdown('mobUserMenuBtn', 'mobUserDropdown');

    document.addEventListener('click', () => {
      document.querySelectorAll('.user-dropdown.open').forEach((dd) => dd.classList.remove('open'));
    });

    const logoutHandler = () => {
      window.CampusFindAuth?.showLanding();
    };
    document.getElementById('drawerLogoutBtn')?.addEventListener('click', logoutHandler);
    document.getElementById('pcLogoutBtn')?.addEventListener('click', logoutHandler);
  });

  return { loadRealData, openClaimsPage, switchViewMode, openItemDetailModal };
})();
