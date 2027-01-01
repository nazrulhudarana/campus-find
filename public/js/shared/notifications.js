window.CampusFindNotifications = (() => {
  let cachedNotifications = [];
  let cachedUnreadCount = 0;
  let activeFilter = 'all';

  const getToken = () =>
    window.CampusFindSession?.getToken() || window.CampusFindAuth?.getToken() || '';

  const escapeHtml = (str = '') =>
    String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const formatTimeAgo = (dateInput) => {
    if (!dateInput) return 'Just now';
    const diffSec = Math.max(1, Math.floor((Date.now() - new Date(dateInput).getTime()) / 1000));
    if (diffSec < 60) return 'Just now';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    const diffDay = Math.floor(diffHr / 24);
    return `${diffDay}d ago`;
  };

  const getVisualForType = (type) => {
    switch (type) {
      case 'match':
        return { tone: 'blue', icon: 'fa-solid fa-wand-magic-sparkles' };
      case 'claim_created':
        return { tone: 'orange', icon: 'fa-solid fa-hand-holding' };
      case 'claim_approved':
      case 'claim_resolved':
      case 'profile_change_approved':
        return { tone: 'green', icon: 'fa-solid fa-circle-check' };
      case 'claim_rejected':
      case 'profile_change_rejected':
        return { tone: 'red', icon: 'fa-solid fa-circle-xmark' };
      case 'meetup_scheduled':
        return { tone: 'blue', icon: 'fa-solid fa-calendar-check' };
      case 'meetup_reminder':
        return { tone: 'orange', icon: 'fa-solid fa-clock' };
      case 'claim_message':
        return { tone: 'blue', icon: 'fa-regular fa-comments' };
      default:
        return { tone: 'blue', icon: 'fa-solid fa-bell' };
    }
  };

  const syncBadges = (count) => {
    const num = Math.max(0, Number(count) || 0);
    cachedUnreadCount = num;
    const label = num > 99 ? '99+' : String(num);

    const targets = [
      document.getElementById('sideNotifCount'),
      document.getElementById('pcNotifCount'),
      document.getElementById('mobNotifCount'),
      ...Array.from(document.querySelectorAll('.cf-notif-badge'))
    ].filter(Boolean);

    targets.forEach((el) => {
      if (num > 0) {
        el.textContent = label;
        el.style.display = 'inline-grid';
      } else {
        el.textContent = '';
        el.style.display = 'none';
      }
    });
  };

  const apiCall = async (url, { method = 'GET' } = {}) => {
    const token = getToken();
    if (!token) return { success: false };

    if (window.CampusFindApi) {
      return window.CampusFindApi.request(url, { method, auth: true });
    }
    const res = await fetch(url, {
      method,
      headers: { Authorization: `Bearer ${token}` }
    });
    return res.json();
  };

  const markRead = async (notifId) => {
    if (!notifId) return;
    const existing = cachedNotifications.find((n) => String(n._id) === String(notifId));
    if (existing && !existing.isRead) {
      existing.isRead = true;
      syncBadges(Math.max(0, cachedUnreadCount - 1));
    }

    try {
      const data = await apiCall(`/api/notifications/${encodeURIComponent(notifId)}/read`, {
        method: 'PATCH'
      });
      if (data?.success && typeof data.unreadCount === 'number') {
        syncBadges(data.unreadCount);
      }
    } catch (_) {}
  };

  const markAllRead = async () => {
    cachedNotifications = cachedNotifications.map((n) => ({ ...n, isRead: true }));
    syncBadges(0);

    try {
      const data = await apiCall('/api/notifications/read-all', { method: 'PATCH' });
      if (data?.success && typeof data.unreadCount === 'number') {
        syncBadges(data.unreadCount);
      }
    } catch (_) {}
  };

  const openNotificationTarget = async (notif) => {
    if (!notif) return;
    if (!notif.isRead) {
      await markRead(notif._id);
    }

    const link = String(notif.link || '').trim();
    const isDashboardPage = Boolean(document.getElementById('dashboardView'));

    if (isDashboardPage && link.startsWith('/?view=profile')) {
      window.CampusFindDashboard?.switchViewMode('profile');
      return;
    }

    if (isDashboardPage && link.startsWith('/?view=search')) {
      const parsed = new URL(link, window.location.origin);
      const q = parsed.searchParams.get('q') || '';
      window.CampusFindDashboard?.switchViewMode('search', { query: q });
      return;
    }

    if (isDashboardPage && link.startsWith('/?view=feed')) {
      window.CampusFindDashboard?.switchViewMode('feed');
      return;
    }

    const claimId = notif.claim?._id || notif.claim;
    if (claimId && window.CampusFindClaims?.openReviewModal && window.innerWidth > 768) {
      window.CampusFindClaims.openReviewModal({ _id: claimId });
      return;
    }

    if (link) {
      window.location.href = link;
    } else if (claimId) {
      window.location.href = `/chat.html?claimId=${encodeURIComponent(claimId)}`;
    }
  };

  const renderDashboardPreview = (dashboardListId = 'dashboardNotifList') => {
    const listEl = document.getElementById(dashboardListId);
    if (!listEl) return;

    const topItems = cachedNotifications.slice(0, 3);
    if (topItems.length === 0) {
      listEl.innerHTML = `
        <div class="cf-notif-empty-mini">
          <i class="fa-regular fa-bell-slash"></i>
          <span>You're all caught up! New matches, claims, meetups, and status updates will appear here.</span>
        </div>
      `;
      return;
    }

    listEl.innerHTML = topItems
      .map((n) => {
        const vis = getVisualForType(n.type);
        const iconTone = vis.tone === 'red' ? 'red' : vis.tone;
        return `
          <button type="button" class="notif-feed-item cf-notif-preview-btn ${!n.isRead ? 'is-unread' : ''}" data-notif-id="${escapeHtml(n._id)}">
            <span class="nf-icon nf-${iconTone}"><i class="${vis.icon}"></i></span>
            <div class="nf-body">
              <strong>${escapeHtml(n.title)}</strong>
              <span>${escapeHtml(n.message)}</span>
            </div>
            <span class="nf-time">${formatTimeAgo(n.createdAt)}</span>
          </button>
        `;
      })
      .join('');

    listEl.querySelectorAll('.cf-notif-preview-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = cachedNotifications.find((n) => String(n._id) === String(btn.dataset.notifId));
        openNotificationTarget(target);
      });
    });
  };

  const renderNotificationsView = async (containerId = 'cfNotificationsMount', { forceFetch = false } = {}) => {
    const mount = document.getElementById(containerId);
    if (!mount) return;

    if ((forceFetch || cachedNotifications.length === 0) && getToken()) {
      mount.innerHTML =
        '<div class="cf-notif-shell"><p class="item-meta">Loading notifications...</p></div>';
      await refresh();
    }

    const unreadCount = cachedNotifications.filter((n) => !n.isRead).length;
    syncBadges(unreadCount);

    const visible =
      activeFilter === 'unread'
        ? cachedNotifications.filter((n) => !n.isRead)
        : cachedNotifications;

    mount.innerHTML = `
      <div class="cf-notif-shell">
        <div class="cf-notif-hero">
          <div class="cf-notif-hero-left">
            <div class="cf-notif-hero-icon"><i class="fa-solid fa-bell"></i></div>
            <div>
              <h2>Notifications</h2>
              <p>${
                unreadCount > 0
                  ? `${unreadCount} unread update${unreadCount === 1 ? '' : 's'} across claims, meetups, matches, and profile reviews`
                  : 'All caught up — no unread updates right now'
              }</p>
            </div>
          </div>
          <div class="cf-notif-hero-actions">
            <button type="button" class="cf-btn-secondary cf-btn-sm" id="cfNotifRefreshBtn">
              <i class="fa-solid fa-rotate-right"></i> Refresh
            </button>
            ${
              unreadCount > 0
                ? `<button type="button" class="cf-btn-secondary cf-btn-sm" id="cfNotifMarkAllBtn">
                    <i class="fa-solid fa-check-double"></i> Mark All Read
                  </button>`
                : ''
            }
          </div>
        </div>

        <div class="cf-pill-bar">
          <button type="button" class="cf-pill-btn ${activeFilter === 'all' ? 'active' : ''}" data-nfilter="all">
            <i class="fa-solid fa-list"></i> All (${cachedNotifications.length})
          </button>
          <button type="button" class="cf-pill-btn ${activeFilter === 'unread' ? 'active' : ''}" data-nfilter="unread">
            <i class="fa-solid fa-circle-dot"></i> Unread (${unreadCount})
          </button>
        </div>

        <div class="cf-notif-list">
          ${
            visible.length === 0
              ? `
                <div class="cf-empty-feed">
                  <i class="fa-regular fa-bell-slash" style="font-size:20px;display:block;margin-bottom:6px;color:#94a3b8;"></i>
                  ${
                    activeFilter === 'unread'
                      ? 'No unread notifications right now.'
                      : 'No notifications yet. Activity on your items, claims, meetups, and profile requests will appear here.'
                  }
                </div>
              `
              : visible
                  .map((n) => {
                    const vis = getVisualForType(n.type);
                    return `
                      <article class="cf-notif-card ${!n.isRead ? 'unread' : ''}" data-notif-id="${escapeHtml(n._id)}">
                        <span class="nf-icon nf-${vis.tone}">
                          <i class="${vis.icon}"></i>
                        </span>
                        <div class="cf-notif-card-body">
                          <div class="cf-notif-card-top">
                            <strong>${escapeHtml(n.title)}</strong>
                            <span class="cf-notif-time">${formatTimeAgo(n.createdAt)}</span>
                          </div>
                          <p>${escapeHtml(n.message)}</p>
                        </div>
                        <div class="cf-notif-card-right">
                          ${
                            !n.isRead
                              ? `<button type="button" class="cf-notif-read-btn" data-mark-read="${escapeHtml(
                                  n._id
                                )}" title="Mark as read">
                                  <i class="fa-solid fa-check"></i>
                                </button>
                                <span class="cf-notif-dot" aria-label="Unread"></span>`
                              : ''
                          }
                        </div>
                      </article>
                    `;
                  })
                  .join('')
          }
        </div>
      </div>
    `;

    mount.querySelectorAll('[data-nfilter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeFilter = btn.dataset.nfilter || 'all';
        renderNotificationsView(containerId);
      });
    });

    document.getElementById('cfNotifRefreshBtn')?.addEventListener('click', async () => {
      await refresh();
      renderNotificationsView(containerId);
    });

    document.getElementById('cfNotifMarkAllBtn')?.addEventListener('click', async () => {
      await markAllRead();
      renderDashboardPreview();
      renderNotificationsView(containerId);
      window.CfToast?.show('All notifications marked as read', 'success');
    });

    mount.querySelectorAll('[data-mark-read]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        await markRead(btn.dataset.markRead);
        renderDashboardPreview();
        renderNotificationsView(containerId);
      });
    });

    mount.querySelectorAll('.cf-notif-card').forEach((card) => {
      card.addEventListener('click', async () => {
        const target = cachedNotifications.find((n) => String(n._id) === String(card.dataset.notifId));
        await openNotificationTarget(target);
        renderDashboardPreview();
        renderNotificationsView(containerId);
      });
    });
  };

  const refreshUnreadCount = async () => {
    if (!getToken()) {
      syncBadges(0);
      return 0;
    }
    try {
      const data = await apiCall('/api/notifications/unread-count');
      if (data?.success && typeof data.unreadCount === 'number') {
        syncBadges(data.unreadCount);
        return data.unreadCount;
      }
    } catch (_) {}
    return cachedUnreadCount;
  };

  const refresh = async ({ dashboardListId = 'dashboardNotifList' } = {}) => {
    if (!getToken()) {
      cachedNotifications = [];
      syncBadges(0);
      renderDashboardPreview(dashboardListId);
      return [];
    }

    try {
      const data = await apiCall('/api/notifications?limit=50');
      if (data?.success && Array.isArray(data.notifications)) {
        cachedNotifications = data.notifications;
        syncBadges(data.unreadCount ?? cachedNotifications.filter((n) => !n.isRead).length);
      }
      renderDashboardPreview(dashboardListId);
      return cachedNotifications;
    } catch (_) {
      syncBadges(cachedUnreadCount);
      return cachedNotifications;
    }
  };

  return {
    refresh,
    refreshUnreadCount,
    syncBadges,
    markRead,
    markAllRead,
    getUnreadCount: () => cachedUnreadCount,
    renderDashboardPreview,
    renderNotificationsView
  };
})();
