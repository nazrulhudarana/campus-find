window.CampusFindMyReports = (() => {
  let myItems = [];
  let activeFilter = 'all';
  let searchQuery = '';
  let mountedContainerId = 'cfMyReportsMount';

  const esc = (value = '') =>
    window.CampusFindSession?.escapeHtml
      ? window.CampusFindSession.escapeHtml(value)
      : String(value ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');

  const getCurrentUser = () =>
    window.CampusFindSession?.getSavedUser() || window.CampusFindAuth?.getSavedUser() || null;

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

  const filterMyItems = (allItems = []) => {
    const me = getCurrentUser();
    const myId = String(me?._id || me?.id || '');
    if (!myId) return [];
    return allItems.filter((it) => {
      const repId = String(it?.reporter?._id || it?.reporter?.id || it?.reporter || '');
      return repId === myId;
    });
  };

  const renderCards = () => {
    const listEl = document.getElementById('cfMyReportsList');
    const summaryEl = document.getElementById('cfMyReportsSummary');
    if (!listEl) return;

    const lostCount = myItems.filter((i) => i.type === 'lost').length;
    const foundCount = myItems.filter((i) => i.type === 'found').length;
    const returnedCount = myItems.filter((i) => i.status === 'returned').length;

    if (summaryEl) {
      summaryEl.innerHTML = `
        <span><strong>${myItems.length}</strong> Total</span>
        <span><strong>${lostCount}</strong> Lost</span>
        <span><strong>${foundCount}</strong> Found</span>
        <span><strong>${returnedCount}</strong> Returned</span>
      `;
    }

    const q = searchQuery.trim().toLowerCase();
    const filtered = myItems.filter((it) => {
      if (activeFilter === 'lost' && it.type !== 'lost') return false;
      if (activeFilter === 'found' && it.type !== 'found') return false;
      if (activeFilter === 'active' && ['returned', 'archived'].includes(it.status)) return false;
      if (activeFilter === 'returned' && it.status !== 'returned') return false;
      if (q) {
        const hay = `${it.title || ''} ${it.description || ''} ${it.locationName || ''} ${
          it.category || ''
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      listEl.innerHTML = `
        <div class="cf-empty-feed">
          <i class="fa-regular fa-file-lines" style="font-size:20px;display:block;margin-bottom:6px;color:#94a3b8;"></i>
          ${
            myItems.length === 0
              ? 'You have not submitted any lost or found reports yet. Use Report Lost or Report Found above to create one.'
              : 'No reports match this filter.'
          }
        </div>
      `;
      return;
    }

    const fallbackImg =
      'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=400&q=80';

    listEl.innerHTML = filtered
      .map((item) => {
        const imgSrc =
          Array.isArray(item.photos) && item.photos.length > 0 ? item.photos[0] : fallbackImg;
        const isFound = item.type === 'found';
        const statusKey = item.displayStatus || item.status || 'reported';
        const statusLabel = formatStatusLabel(item);
        const relTime = formatRelativeTime(item.eventDate || item.createdAt);
        const claimCount = Number(item.claimCount ?? 0);
        const rejectedCount = Number(item.rejectedCount ?? 0);

        return `
          <article class="cf-feed-row-card cf-myreport-card" data-item-id="${esc(item._id)}">
            <img src="${esc(imgSrc)}" alt="${esc(item.title)}" class="cf-feed-thumb" />

            <div class="cf-feed-main">
              <div class="cf-feed-top">
                <h3 class="cf-feed-title">${esc(item.title || 'Campus Item')}</h3>
                <div class="cf-search-badges">
                  <span class="cf-type-badge ${isFound ? 'found' : 'lost'}">
                    <i class="fa-solid ${isFound ? 'fa-circle-check' : 'fa-circle-exclamation'}"></i>
                    ${isFound ? 'FOUND' : 'LOST'}
                  </span>
                  <span class="cf-status-tag status-${esc(statusKey)}">${esc(statusLabel)}</span>
                </div>
              </div>

              <p class="cf-feed-summary">${esc(item.description || '')}</p>

              <div class="cf-feed-submeta">
                <span><i class="fa-solid fa-tag"></i> ${esc(item.category || 'General')}</span>
                <span><i class="fa-solid fa-location-dot"></i> ${esc(item.locationName || 'Main Building')}</span>
                <span><i class="fa-regular fa-clock"></i> ${relTime}</span>
                ${
                  isFound
                    ? `<span><i class="fa-solid fa-users"></i> ${claimCount} claim${
                        claimCount === 1 ? '' : 's'
                      }${rejectedCount ? ` (${rejectedCount} rejected)` : ''}</span>`
                    : ''
                }
              </div>
            </div>

            <div class="cf-myreport-actions">
              <button type="button" class="cf-btn-secondary cf-btn-sm" data-mract="edit" data-item-id="${esc(item._id)}">
                <i class="fa-solid fa-pen"></i> Details / Edit
              </button>
              <button type="button" class="cf-btn-secondary cf-btn-sm" data-mract="qr" data-item-id="${esc(item._id)}">
                <i class="fa-solid fa-qrcode"></i> QR Tag
              </button>
              ${
                isFound && claimCount > 0
                  ? `<a href="/claims.html" class="cf-btn-secondary cf-btn-sm" style="text-decoration:none;">
                      <i class="fa-regular fa-comments"></i> Claims (${claimCount})
                    </a>`
                  : ''
              }
              <button type="button" class="cf-myreport-del-btn" data-mract="delete" data-item-id="${esc(item._id)}">
                <i class="fa-solid fa-trash"></i> Delete
              </button>
            </div>
          </article>
        `;
      })
      .join('');

    listEl.querySelectorAll('[data-mract]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const action = btn.dataset.mract;
        const item = myItems.find((it) => String(it._id) === String(btn.dataset.itemId));
        if (!item) return;

        if (action === 'edit') {
          window.CampusFindDashboard?.openItemDetailModal?.(item);
        } else if (action === 'qr') {
          window.CampusFindModals?.openQrModal?.(item._id);
        } else if (action === 'delete') {
          if (!window.confirm(`Delete "${item.title}" permanently?`)) return;
          const res = await window.CampusFindApi?.del(
            `/api/items/${encodeURIComponent(item._id)}`,
            { auth: true }
          );
          if (!res?.success) {
            return window.CfToast?.show(res?.message || 'Could not delete report', 'error');
          }
          window.CfToast?.show('Report deleted', 'success');
          await loadMyReports();
          const u = getCurrentUser();
          window.CampusFindDashboard?.loadRealData?.(u);
        }
      });
    });

    listEl.querySelectorAll('.cf-myreport-card').forEach((card) => {
      card.addEventListener('click', () => {
        const item = myItems.find((it) => String(it._id) === String(card.dataset.itemId));
        if (item) window.CampusFindDashboard?.openItemDetailModal?.(item);
      });
    });
  };

  const loadMyReports = async ({ seedItems = null } = {}) => {
    const me = getCurrentUser();
    const myId = String(me?._id || me?.id || '');
    if (!myId) {
      myItems = [];
      renderCards();
      return;
    }

    if (Array.isArray(seedItems)) {
      myItems = filterMyItems(seedItems);
      renderCards();
    }

    try {
      const url = `/api/items?reporter=${encodeURIComponent(myId)}`;
      const data = window.CampusFindApi
        ? await window.CampusFindApi.get(url)
        : await fetch(url).then((r) => r.json());
      const items = data?.success && Array.isArray(data.items) ? data.items : [];
      myItems = filterMyItems(items);
      renderCards();
    } catch (_) {
      renderCards();
    }
  };

  const ensureMarkup = (containerId = 'cfMyReportsMount') => {
    mountedContainerId = containerId;
    const mount = document.getElementById(containerId);
    if (!mount) return null;

    if (!mount.dataset.myReportsBuilt) {
      mount.dataset.myReportsBuilt = '1';
      mount.innerHTML = `
        <div class="cf-myreports-shell">
          <div class="cf-myreports-hero">
            <div class="cf-myreports-hero-left">
              <div class="cf-myreports-hero-icon"><i class="fa-solid fa-file-lines"></i></div>
              <div>
                <h2>My <span>Reports</span></h2>
                <p>Track, edit, generate QR tags, or manage your submitted lost &amp; found posts</p>
                <div class="cf-myreports-summary" id="cfMyReportsSummary"></div>
              </div>
            </div>
            <div class="cf-myreports-hero-actions">
              <a href="/report-lost.html" class="cf-btn-secondary cf-btn-sm" style="text-decoration:none;">
                <i class="fa-solid fa-circle-exclamation"></i> Report Lost
              </a>
              <a href="/report-found.html" class="cf-btn-secondary cf-btn-sm" style="text-decoration:none;">
                <i class="fa-solid fa-circle-check"></i> Report Found
              </a>
            </div>
          </div>

          <div class="cf-myreports-toolbar">
            <div class="cf-pill-bar" id="cfMyReportsPills">
              <button type="button" class="cf-pill-btn active" data-mrfilter="all">
                <i class="fa-solid fa-border-all"></i> All
              </button>
              <button type="button" class="cf-pill-btn" data-mrfilter="lost">
                <i class="fa-solid fa-circle-exclamation"></i> Lost
              </button>
              <button type="button" class="cf-pill-btn" data-mrfilter="found">
                <i class="fa-solid fa-circle-check"></i> Found
              </button>
              <button type="button" class="cf-pill-btn" data-mrfilter="active">
                <i class="fa-solid fa-clock"></i> Active
              </button>
              <button type="button" class="cf-pill-btn" data-mrfilter="returned">
                <i class="fa-solid fa-check-double"></i> Returned
              </button>
            </div>

            <div class="cf-myreports-search-row">
              <div class="cf-feed-search-wrap">
                <i class="fa-solid fa-magnifying-glass"></i>
                <input type="text" id="cfMyReportsSearchInput" placeholder="Search my reports..." />
              </div>
              <button type="button" class="cf-btn-secondary cf-btn-sm" id="cfMyReportsRefreshBtn">
                <i class="fa-solid fa-rotate-right"></i> Refresh
              </button>
            </div>
          </div>

          <div class="cf-feed-list" id="cfMyReportsList">
            <div class="cf-empty-feed">Loading your reports...</div>
          </div>
        </div>
      `;

      mount.querySelectorAll('#cfMyReportsPills .cf-pill-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          activeFilter = btn.dataset.mrfilter || 'all';
          mount
            .querySelectorAll('#cfMyReportsPills .cf-pill-btn')
            .forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          renderCards();
        });
      });

      document.getElementById('cfMyReportsSearchInput')?.addEventListener('input', (e) => {
        searchQuery = e.target.value || '';
        renderCards();
      });

      document.getElementById('cfMyReportsRefreshBtn')?.addEventListener('click', () => {
        loadMyReports();
      });
    }

    return mount;
  };

  const renderMyReportsView = (containerId = 'cfMyReportsMount', opts = {}) => {
    ensureMarkup(containerId);
    loadMyReports({ seedItems: opts.seedItems || null });
  };

  return {
    renderMyReportsView,
    loadMyReports
  };
})();
