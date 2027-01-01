window.CampusFindNotifications = (() => {
  let cachedNotifications = [];
  let cachedClaims = [];
  let activeFilter = 'all';

  const getMe = () => window.CampusFindSession?.getSavedUser() || window.CampusFindAuth?.getSavedUser() || null;
  const getToken = () => window.CampusFindSession?.getToken() || window.CampusFindAuth?.getToken() || '';

  const getReadStorageKey = () => {
    const me = getMe();
    const uid = me?._id || me?.id || 'anon';
    return `cf_read_notifs_${uid}`;
  };

  const getReadSet = () => {
    try {
      const arr = JSON.parse(localStorage.getItem(getReadStorageKey()) || '[]');
      return new Set(Array.isArray(arr) ? arr : []);
    } catch (_) {
      return new Set();
    }
  };

  const saveReadSet = (set) => {
    try {
      localStorage.setItem(getReadStorageKey(), JSON.stringify(Array.from(set).slice(-200)));
    } catch (_) {}
  };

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

  const syncBadges = (count) => {
    const num = Math.max(0, Number(count) || 0);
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

  const buildNotifications = (claims = [], items = []) => {
    const me = getMe();
    const meId = String(me?._id || me?.id || '');
    if (!meId) return [];

    const readSet = getReadSet();
    const list = [];

    for (const claim of claims) {
      const claimId = String(claim._id);
      const itemTitle = claim.item?.title || 'Reported Item';
      const founderId = String(claim.founder?._id || claim.founder || '');
      const claimantId = String(claim.claimant?._id || claim.claimant || '');
      const isFounder = founderId === meId;
      const isClaimant = claimantId === meId;

      const unreadMsgs = (claim.messages || []).filter(
        (m) => String(m.sender?._id || m.sender || '') !== meId && m.deliveryStatus !== 'seen'
      );

      if (unreadMsgs.length > 0) {
        const latest = unreadMsgs[unreadMsgs.length - 1];
        const preview =
          latest.text ||
          (latest.imageUrl ? 'Sent a photo' : latest.location ? 'Shared a location' : 'New message');
        list.push({
          id: `msg:${claimId}:${latest._id || latest.createdAt || unreadMsgs.length}`,
          kind: 'message',
          tone: 'blue',
          icon: 'fa-regular fa-comments',
          title: `${unreadMsgs.length} Unread Message${unreadMsgs.length === 1 ? '' : 's'} — ${itemTitle}`,
          body: `${latest.senderName || 'Participant'}: ${preview}`,
          createdAt: latest.createdAt || claim.updatedAt,
          unread: true,
          claimId,
          claim
        });
      }

      if (isFounder && claim.status === 'pending') {
        const id = `claim-pending:${claimId}`;
        list.push({
          id,
          kind: 'claim_request',
          tone: 'orange',
          icon: 'fa-solid fa-hand-holding',
          title: `New Claim Request — ${itemTitle}`,
          body: `${claim.claimant?.name || 'A student'} submitted proof answers (${claim.answerMatchScore ?? 0}% match).`,
          createdAt: claim.createdAt || claim.updatedAt,
          unread: !readSet.has(id),
          claimId,
          claim
        });
      }

      if (isClaimant && ['approved', 'rejected', 'resolved'].includes(claim.status)) {
        const id = `claim-status:${claimId}:${claim.status}`;
        const tone = claim.status === 'rejected' ? 'red' : 'green';
        const icon =
          claim.status === 'rejected'
            ? 'fa-solid fa-circle-xmark'
            : 'fa-solid fa-circle-check';
        const statusTitle =
          claim.status === 'approved'
            ? 'Claim Approved'
            : claim.status === 'resolved'
            ? 'Handover Completed'
            : 'Claim Rejected';
        const statusBody =
          claim.status === 'approved'
            ? `Your claim for "${itemTitle}" was approved. Set a meetup time to collect it.`
            : claim.status === 'resolved'
            ? `Handover for "${itemTitle}" is complete and archived.`
            : `Your claim for "${itemTitle}" was rejected${claim.rejectionReason ? `: ${claim.rejectionReason}` : '.'}`;

        list.push({
          id,
          kind: 'claim_status',
          tone,
          icon,
          title: `${statusTitle} — ${itemTitle}`,
          body: statusBody,
          createdAt: claim.updatedAt || claim.createdAt,
          unread: !readSet.has(id),
          claimId,
          claim
        });
      }
    }

    for (const item of items) {
      const repId = String(item.reporter?._id || item.reporter || '');
      if (repId !== meId) continue;
      if (Array.isArray(item.matchedItems) && item.matchedItems.length > 0) {
        const id = `match:${item._id}:${item.matchedItems.length}`;
        list.push({
          id,
          kind: 'match',
          tone: 'blue',
          icon: 'fa-solid fa-wand-magic-sparkles',
          title: `Potential Match Found — ${item.title || 'Item'}`,
          body: `${item.matchedItems.length} possible match${item.matchedItems.length === 1 ? '' : 'es'} found near ${item.locationName || 'SEU Campus'}.`,
          createdAt: item.updatedAt || item.createdAt,
          unread: !readSet.has(id),
          href: '/?view=feed'
        });
      }
    }

    list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    return list;
  };

  const getUnreadCount = () => cachedNotifications.filter((n) => n.unread).length;

  const markRead = (notifId) => {
    const readSet = getReadSet();
    readSet.add(notifId);
    saveReadSet(readSet);
    cachedNotifications = cachedNotifications.map((n) =>
      n.id === notifId && n.kind !== 'message' ? { ...n, unread: false } : n
    );
    syncBadges(getUnreadCount());
  };

  const markAllRead = () => {
    const readSet = getReadSet();
    cachedNotifications.forEach((n) => {
      if (n.kind !== 'message') {
        readSet.add(n.id);
      }
    });
    saveReadSet(readSet);
    cachedNotifications = cachedNotifications.map((n) =>
      n.kind !== 'message' ? { ...n, unread: false } : n
    );
    syncBadges(getUnreadCount());
  };

  const openNotificationTarget = (notif) => {
    if (!notif) return;
    if (notif.kind !== 'message') {
      markRead(notif.id);
    }

    if (notif.claim && window.CampusFindClaims?.openReviewModal) {
      window.CampusFindClaims.openReviewModal(notif.claim);
      return;
    }
    if (notif.claimId) {
      window.location.href = `/chat.html?claimId=${encodeURIComponent(notif.claimId)}`;
      return;
    }
    if (notif.href) {
      window.location.href = notif.href;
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
          <span>You're all caught up! New matches, claims, and messages will appear here.</span>
        </div>
      `;
      return;
    }

    listEl.innerHTML = topItems
      .map(
        (n) => `
        <button type="button" class="notif-feed-item cf-notif-preview-btn ${n.unread ? 'is-unread' : ''}" data-notif-id="${escapeHtml(n.id)}">
          <span class="nf-icon nf-${n.tone === 'red' ? 'orange' : n.tone}"><i class="${n.icon}"></i></span>
          <div class="nf-body">
            <strong>${escapeHtml(n.title)}</strong>
            <span>${escapeHtml(n.body)}</span>
          </div>
          <span class="nf-time">${formatTimeAgo(n.createdAt)}</span>
        </button>
      `
      )
      .join('');

    listEl.querySelectorAll('.cf-notif-preview-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = cachedNotifications.find((n) => n.id === btn.dataset.notifId);
        openNotificationTarget(target);
      });
    });
  };

  const renderNotificationsView = async (containerId = 'cfNotificationsMount') => {
    const mount = document.getElementById(containerId);
    if (!mount) return;

    if (!cachedNotifications.length && getToken()) {
      mount.innerHTML = '<div class="cf-notif-shell"><p class="item-meta">Loading notifications...</p></div>';
      await refresh();
    }

    const unreadCount = getUnreadCount();
    const visible =
      activeFilter === 'unread'
        ? cachedNotifications.filter((n) => n.unread)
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
                  ? `${unreadCount} unread update${unreadCount === 1 ? '' : 's'} across your claims, messages, and matches`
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
                      : 'No notifications yet. Activity on your reported items and claims will show up here.'
                  }
                </div>
              `
              : visible
                  .map(
                    (n) => `
                  <article class="cf-notif-card ${n.unread ? 'unread' : ''}" data-notif-id="${escapeHtml(n.id)}">
                    <span class="nf-icon nf-${n.tone === 'red' ? 'red' : n.tone}">
                      <i class="${n.icon}"></i>
                    </span>
                    <div class="cf-notif-card-body">
                      <div class="cf-notif-card-top">
                        <strong>${escapeHtml(n.title)}</strong>
                        <span class="cf-notif-time">${formatTimeAgo(n.createdAt)}</span>
                      </div>
                      <p>${escapeHtml(n.body)}</p>
                    </div>
                    ${n.unread ? '<span class="cf-notif-dot" aria-label="Unread"></span>' : ''}
                  </article>
                `
                  )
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

    document.getElementById('cfNotifMarkAllBtn')?.addEventListener('click', () => {
      markAllRead();
      renderDashboardPreview();
      renderNotificationsView(containerId);
      window.CfToast?.show('Notifications marked as read', 'success');
    });

    mount.querySelectorAll('.cf-notif-card').forEach((card) => {
      card.addEventListener('click', () => {
        const target = cachedNotifications.find((n) => n.id === card.dataset.notifId);
        openNotificationTarget(target);
        renderDashboardPreview();
        renderNotificationsView(containerId);
      });
    });
  };

  const refresh = async ({ items = null, dashboardListId = 'dashboardNotifList' } = {}) => {
    const token = getToken();
    if (!token) {
      cachedNotifications = [];
      syncBadges(0);
      renderDashboardPreview(dashboardListId);
      return [];
    }

    try {
      const api = window.CampusFindApi;
      const claimsPromise = api
        ? api.get('/api/claims/my?markSeen=false', { auth: true })
        : fetch('/api/claims/my?markSeen=false', {
            headers: { Authorization: `Bearer ${token}` }
          }).then((r) => r.json());

      const itemsPromise = Array.isArray(items)
        ? Promise.resolve({ success: true, items })
        : api
        ? api.get('/api/items')
        : fetch('/api/items').then((r) => r.json());

      const [claimsData, itemsData] = await Promise.all([claimsPromise, itemsPromise]);
      cachedClaims = claimsData?.success && Array.isArray(claimsData.claims) ? claimsData.claims : [];
      const resolvedItems = itemsData?.success && Array.isArray(itemsData.items) ? itemsData.items : [];

      cachedNotifications = buildNotifications(cachedClaims, resolvedItems);
      syncBadges(getUnreadCount());
      renderDashboardPreview(dashboardListId);
      return cachedNotifications;
    } catch (_) {
      syncBadges(getUnreadCount());
      return cachedNotifications;
    }
  };

  return {
    refresh,
    syncBadges,
    getUnreadCount,
    renderDashboardPreview,
    renderNotificationsView
  };
})();
