window.CampusFindSearch = (() => {
  const DEFAULT_CATEGORIES = [
    'Electronics',
    'ID & Cards',
    'Bags & Books',
    'Accessories',
    'Documents',
    'General'
  ];

  const DEFAULT_LANDMARKS = [
    'Main Building',
    'Textile Old Building',
    'Cafeteria',
    'Central Library',
    'Male Prayer Room',
    'Pharmacy Library'
  ];

  const STATUS_OPTIONS = [
    { value: 'all', label: 'Status: All' },
    { value: 'reported', label: 'Reported' },
    { value: 'matched', label: 'Matched' },
    { value: 'claimed', label: 'Claimed' },
    { value: 'approved', label: 'Approved / Verified' },
    { value: 'at_security_desk', label: 'At Security Desk' },
    { value: 'returned', label: 'Returned' }
  ];

  const state = {
    q: new URLSearchParams(window.location.search).get('q') || '',
    scope: 'all',
    status: 'all',
    category: 'all',
    location: 'all',
    sort: 'latest'
  };

  let results = [];
  let knownCategories = [...DEFAULT_CATEGORIES];
  let knownLocations = [...DEFAULT_LANDMARKS];
  let debounceTimer = null;
  let mountedContainerId = null;

  const escapeHtml = (str = '') =>
    String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const formatRelativeTime = (dateInput) => {
    if (!dateInput) return 'Recently';
    const diffSec = Math.max(1, Math.floor((Date.now() - new Date(dateInput).getTime()) / 1000));
    if (diffSec < 60) return `${diffSec}s ago`;
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    const diffDay = Math.floor(diffHr / 24);
    return `${diffDay}d ago`;
  };

  const formatStatusLabel = (item) => {
    const raw = item.displayStatus || item.status || 'reported';
    const map = {
      reported: 'Reported',
      matched: 'Matched',
      claimed: 'Claimed',
      verified: 'Verified',
      approved: 'Approved',
      at_security_desk: 'Security Desk',
      returned: 'Returned',
      archived: 'Archived'
    };
    return map[raw] || raw;
  };

  const syncTopSearchInput = () => {
    const topInput = document.getElementById('pcQuickSearch');
    if (topInput && topInput.value !== state.q) {
      topInput.value = state.q;
    }
    const pageInput = document.getElementById('cfSearchQueryInput');
    if (pageInput && pageInput.value !== state.q) {
      pageInput.value = state.q;
    }
  };

  const updateDynamicFilterLists = (items = []) => {
    const catSet = new Set(DEFAULT_CATEGORIES);
    const locSet = new Set(DEFAULT_LANDMARKS);
    items.forEach((it) => {
      if (it.category) catSet.add(String(it.category).trim());
      const baseLoc = String(it.locationName || '').split(/[•—]/)[0].trim();
      if (baseLoc) locSet.add(baseLoc);
    });
    knownCategories = Array.from(catSet);
    knownLocations = Array.from(locSet);

    const catSel = document.getElementById('cfSearchCategorySel');
    if (catSel) {
      const prev = state.category;
      catSel.innerHTML =
        '<option value="all">Category: All</option>' +
        knownCategories
          .map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`)
          .join('');
      catSel.value = knownCategories.includes(prev) ? prev : 'all';
    }

    const locSel = document.getElementById('cfSearchLocationSel');
    if (locSel) {
      const prev = state.location;
      locSel.innerHTML =
        '<option value="all">Location: All Landmarks</option>' +
        knownLocations
          .map((l) => `<option value="${escapeHtml(l)}">${escapeHtml(l)}</option>`)
          .join('');
      locSel.value = knownLocations.includes(prev) ? prev : 'all';
    }
  };

  const hasActiveFilters = () =>
    Boolean(
      state.q.trim() ||
        state.scope !== 'all' ||
        state.status !== 'all' ||
        state.category !== 'all' ||
        state.location !== 'all' ||
        state.sort !== 'latest'
    );

  const buildQueryString = () => {
    const params = new URLSearchParams();
    if (state.q.trim()) params.set('q', state.q.trim());
    if (state.scope === 'lost' || state.scope === 'found') {
      params.set('type', state.scope);
    }
    if (state.scope === 'campus') {
      params.set('campusOnly', 'true');
    }
    if (state.status !== 'all') params.set('status', state.status);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.location !== 'all') params.set('location', state.location);
    if (state.sort && state.sort !== 'latest') params.set('sort', state.sort);
    const qs = params.toString();
    return qs ? `/api/items?${qs}` : '/api/items';
  };

  const renderResultsList = () => {
    const listEl = document.getElementById('cfSearchResultsList');
    const countEl = document.getElementById('cfSearchResultCount');
    const clearBtn = document.getElementById('cfSearchClearBtn');
    if (!listEl) return;

    if (countEl) {
      countEl.textContent = `${results.length} item${results.length === 1 ? '' : 's'} found`;
    }
    if (clearBtn) {
      clearBtn.style.display = hasActiveFilters() ? 'inline-flex' : 'none';
    }

    if (results.length === 0) {
      listEl.innerHTML = `
        <div class="cf-empty-feed">
          <i class="fa-solid fa-magnifying-glass" style="font-size:20px;display:block;margin-bottom:6px;color:#94a3b8;"></i>
          No items match your search criteria. Try broadening your keywords or clearing filters.
        </div>
      `;
      return;
    }

    const fallbackImg =
      'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=400&q=80';

    listEl.innerHTML = results
      .map((item) => {
        const imgSrc =
          Array.isArray(item.photos) && item.photos.length > 0 ? item.photos[0] : fallbackImg;
        const isFound = item.type === 'found';
        const statusLabel = formatStatusLabel(item);
        const statusKey = item.displayStatus || item.status || 'reported';
        const relTime = formatRelativeTime(item.eventDate || item.createdAt);
        const reporterName =
          (item.reporter && typeof item.reporter === 'object' && item.reporter.name) || 'SEU Student';
        const claimCount = Number(item.claimCount ?? 0);

        return `
          <article class="cf-feed-row-card cf-search-card" data-item-id="${escapeHtml(item._id)}">
            <img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(item.title)}" class="cf-feed-thumb" />

            <div class="cf-feed-main">
              <div class="cf-feed-top">
                <h3 class="cf-feed-title">${escapeHtml(item.title || 'Campus Item')}</h3>
                <div class="cf-search-badges">
                  <span class="cf-type-badge ${isFound ? 'found' : 'lost'}">
                    <i class="fa-solid ${isFound ? 'fa-circle-check' : 'fa-circle-exclamation'}"></i>
                    ${isFound ? 'FOUND' : 'LOST'}
                  </span>
                  <span class="cf-status-tag status-${escapeHtml(statusKey)}">${escapeHtml(statusLabel)}</span>
                </div>
              </div>

              <p class="cf-feed-summary">${escapeHtml(item.description || '')}</p>

              <div class="cf-feed-submeta">
                <span><i class="fa-solid fa-tag"></i> ${escapeHtml(item.category || 'General')}</span>
                <span><i class="fa-solid fa-location-dot"></i> ${escapeHtml(item.locationName || 'Main Building')}</span>
                <span><i class="fa-regular fa-clock"></i> ${relTime}</span>
                <span><i class="fa-regular fa-user"></i> ${escapeHtml(reporterName)}</span>
                ${isFound ? `<span><i class="fa-solid fa-users"></i> ${claimCount} claim${claimCount === 1 ? '' : 's'}</span>` : ''}
              </div>
            </div>

            <div class="cf-search-actions-col">
              <button type="button" class="cf-btn-secondary cf-btn-sm" data-saction="details" data-item-id="${escapeHtml(item._id)}">
                <i class="fa-regular fa-eye"></i> Details
              </button>
              ${
                isFound
                  ? `<button type="button" class="cf-view-details-btn" data-saction="claim" data-item-id="${escapeHtml(item._id)}">
                      <i class="fa-solid fa-hand"></i> Claim Item
                    </button>`
                  : `<button type="button" class="cf-view-details-btn lost-found-btn" data-saction="report-found" data-item-title="${encodeURIComponent(
                      item.title || ''
                    )}">
                      <i class="fa-solid fa-box-open"></i> I Found This
                    </button>`
              }
            </div>
          </article>
        `;
      })
      .join('');

    listEl.querySelectorAll('[data-saction]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const action = btn.dataset.saction;
        if (action === 'report-found') {
          const title = decodeURIComponent(btn.dataset.itemTitle || '');
          window.location.href = title
            ? `/report-found.html?lostTitle=${encodeURIComponent(title)}`
            : '/report-found.html';
          return;
        }
        const item = results.find((it) => String(it._id) === String(btn.dataset.itemId));
        if (!item) return;

        if (action === 'details') {
          window.CampusFindDashboard?.openItemDetailModal?.(item);
        } else if (action === 'claim') {
          if (window.CampusFindClaims?.openClaimModal) {
            window.CampusFindClaims.openClaimModal(item, () => runSearch());
          } else {
            window.CampusFindModals?.openClaimModal?.(item);
          }
        }
      });
    });

    listEl.querySelectorAll('.cf-search-card').forEach((card) => {
      card.addEventListener('click', () => {
        const item = results.find((it) => String(it._id) === String(card.dataset.itemId));
        if (item) {
          window.CampusFindDashboard?.openItemDetailModal?.(item);
        }
      });
    });
  };

  const runSearch = async () => {
    const listEl = document.getElementById('cfSearchResultsList');
    if (listEl && results.length === 0) {
      listEl.innerHTML = '<div class="cf-empty-feed">Searching items...</div>';
    }

    try {
      const url = buildQueryString();
      const data = window.CampusFindApi
        ? await window.CampusFindApi.get(url)
        : await fetch(url).then((r) => r.json());
      results = data?.success && Array.isArray(data.items) ? data.items : [];
      if (!hasActiveFilters()) {
        updateDynamicFilterLists(results);
      }
      renderResultsList();
    } catch (_) {
      if (listEl) {
        listEl.innerHTML =
          '<div class="cf-empty-feed">Could not load search results. Please try again.</div>';
      }
    }
  };

  const scheduleSearch = (delay = 220) => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      runSearch();
    }, delay);
  };

  const ensureMarkup = (containerId = 'cfSearchMount') => {
    mountedContainerId = containerId;
    const mount = document.getElementById(containerId);
    if (!mount) return null;

    if (!mount.dataset.searchBuilt) {
      mount.dataset.searchBuilt = '1';
      mount.innerHTML = `
        <div class="cf-search-shell">
          <div class="cf-search-hero">
            <div class="cf-search-hero-left">
              <div class="cf-search-hero-icon"><i class="fa-solid fa-magnifying-glass"></i></div>
              <div>
                <h2>Search <span>Items</span></h2>
                <p>Filter lost and found reports by keyword, status, category, and SEU landmark</p>
              </div>
            </div>
            <span class="cf-search-count-pill" id="cfSearchResultCount">Loading...</span>
          </div>

          <div class="cf-search-bar-row">
            <div class="cf-feed-search-wrap cf-search-input-lg">
              <i class="fa-solid fa-magnifying-glass"></i>
              <input
                type="text"
                id="cfSearchQueryInput"
                placeholder="Search by item title, brand, color, building, or description..."
              />
            </div>
            <button type="button" class="cf-btn-secondary" id="cfSearchClearBtn" style="display:none;">
              <i class="fa-solid fa-rotate-left"></i> Clear Filters
            </button>
          </div>

          <div class="cf-pill-bar" id="cfSearchScopePills">
            <button type="button" class="cf-pill-btn active" data-scope="all">
              <i class="fa-solid fa-border-all"></i> All Items
            </button>
            <button type="button" class="cf-pill-btn" data-scope="lost">
              <i class="fa-solid fa-circle-exclamation"></i> Lost
            </button>
            <button type="button" class="cf-pill-btn" data-scope="found">
              <i class="fa-solid fa-circle-check"></i> Found
            </button>
            <button type="button" class="cf-pill-btn" data-scope="campus">
              <i class="fa-solid fa-building-columns"></i> SEU Campus
            </button>
          </div>

          <div class="cf-search-filters-grid">
            <select id="cfSearchStatusSel" class="cf-input cf-filter-select" aria-label="Filter by status">
              ${STATUS_OPTIONS.map(
                (opt) => `<option value="${opt.value}">${opt.label}</option>`
              ).join('')}
            </select>
            <select id="cfSearchCategorySel" class="cf-input cf-filter-select" aria-label="Filter by category">
              <option value="all">Category: All</option>
              ${knownCategories
                .map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`)
                .join('')}
            </select>
            <select id="cfSearchLocationSel" class="cf-input cf-filter-select" aria-label="Filter by location">
              <option value="all">Location: All Landmarks</option>
              ${knownLocations
                .map((l) => `<option value="${escapeHtml(l)}">${escapeHtml(l)}</option>`)
                .join('')}
            </select>
            <select id="cfSearchSortSel" class="cf-input cf-filter-select" aria-label="Sort items">
              <option value="latest">Sort: Latest First</option>
              <option value="oldest">Sort: Oldest First</option>
              <option value="claims">Sort: Most Claims</option>
              <option value="title">Sort: Title (A–Z)</option>
            </select>
          </div>

          <div class="cf-feed-list" id="cfSearchResultsList"></div>
        </div>
      `;

      document.getElementById('cfSearchQueryInput')?.addEventListener('input', (e) => {
        state.q = e.target.value || '';
        const topInput = document.getElementById('pcQuickSearch');
        if (topInput && topInput.value !== state.q) topInput.value = state.q;
        scheduleSearch(220);
      });

      mount.querySelectorAll('#cfSearchScopePills .cf-pill-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.scope = btn.dataset.scope || 'all';
          mount
            .querySelectorAll('#cfSearchScopePills .cf-pill-btn')
            .forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          runSearch();
        });
      });

      document.getElementById('cfSearchStatusSel')?.addEventListener('change', (e) => {
        state.status = e.target.value || 'all';
        runSearch();
      });
      document.getElementById('cfSearchCategorySel')?.addEventListener('change', (e) => {
        state.category = e.target.value || 'all';
        runSearch();
      });
      document.getElementById('cfSearchLocationSel')?.addEventListener('change', (e) => {
        state.location = e.target.value || 'all';
        runSearch();
      });
      document.getElementById('cfSearchSortSel')?.addEventListener('change', (e) => {
        state.sort = e.target.value || 'latest';
        runSearch();
      });

      document.getElementById('cfSearchClearBtn')?.addEventListener('click', () => {
        state.q = '';
        state.scope = 'all';
        state.status = 'all';
        state.category = 'all';
        state.location = 'all';
        state.sort = 'latest';
        syncControlsToState();
        runSearch();
      });
    }

    return mount;
  };

  const syncControlsToState = () => {
    syncTopSearchInput();
    const mount = mountedContainerId ? document.getElementById(mountedContainerId) : null;
    mount?.querySelectorAll('#cfSearchScopePills .cf-pill-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.scope === state.scope);
    });
    const setVal = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.value = val;
    };
    setVal('cfSearchStatusSel', state.status);
    setVal('cfSearchCategorySel', state.category);
    setVal('cfSearchLocationSel', state.location);
    setVal('cfSearchSortSel', state.sort);
  };

  const renderSearchView = (containerId = 'cfSearchMount', opts = {}) => {
    ensureMarkup(containerId);
    if (typeof opts.query === 'string') {
      state.q = opts.query;
    }
    if (Array.isArray(opts.seedItems) && opts.seedItems.length > 0) {
      updateDynamicFilterLists(opts.seedItems);
    }
    syncControlsToState();
    runSearch();
    if (opts.focusInput) {
      setTimeout(() => {
        document.getElementById('cfSearchQueryInput')?.focus();
      }, 60);
    }
  };

  const setQuery = (query, { immediate = false } = {}) => {
    state.q = String(query || '');
    syncTopSearchInput();
    if (immediate) runSearch();
    else scheduleSearch(220);
  };

  return {
    renderSearchView,
    setQuery,
    runSearch
  };
})();
