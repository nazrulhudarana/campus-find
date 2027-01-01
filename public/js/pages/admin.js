(() => {
  window.CampusFindShell?.mount('admin');

  const session = window.CampusFindSession;
  const api = window.CampusFindApi;
  const esc = session.escapeHtml;

  const token = session.requireAuth();
  if (!token) return;

  let currentUser = null;
  let adminItems = [];
  let adminClaims = [];
  let idRequests = [];
  let activeTab = 'security';

  const formatField = (field) => {
    if (field === 'dateOfBirth') return 'Date of Birth';
    if (field === 'department') return 'Department';
    return 'Full Name';
  };

  const updateSummaryCounts = () => {
    const deskCount = adminItems.filter(
      (i) => (i.dropAtSecurity || i.status === 'at_security_desk') && i.status !== 'returned'
    ).length;
    const pendingIdCount = idRequests.filter((r) => r.status === 'pending').length;

    document.getElementById('admCountPin').textContent = String(deskCount);
    document.getElementById('admCountItems').textContent = String(adminItems.length);
    document.getElementById('admCountClaims').textContent = String(adminClaims.length);
    document.getElementById('admCountIdReqs').textContent = String(pendingIdCount);
  };

  const renderSecurityTab = () => {
    const listEl = document.getElementById('admSecurityList');
    if (!listEl) return;
    const q = (document.getElementById('admPinSearch')?.value || '').trim().toLowerCase();

    const deskItems = adminItems.filter((it) => {
      if (!it.dropAtSecurity && it.status !== 'at_security_desk') return false;
      if (!q) return true;
      return `${it.title || ''} ${it.locationName || ''} ${it.reporter?.name || ''}`
        .toLowerCase()
        .includes(q);
    });

    if (deskItems.length === 0) {
      listEl.innerHTML =
        '<div class="cf-empty-feed">No items currently registered for Security Desk proxy handover.</div>';
      return;
    }

    listEl.innerHTML = deskItems
      .map((it) => {
        const isReturned = it.status === 'returned';
        const droppedAt = it.securityDroppedAt
          ? new Date(it.securityDroppedAt).toLocaleString()
          : new Date(it.createdAt).toLocaleString();

        return `
          <article class="adm-row-card">
            <div class="adm-row-main">
              <div class="adm-row-top">
                <strong>${esc(it.title)}</strong>
                <span class="cf-type-badge ${it.type === 'found' ? 'found' : 'lost'}">${esc(
          (it.type || 'found').toUpperCase()
        )}</span>
                <span class="cf-status-tag status-${esc(it.status)}">${esc(
          String(it.status || '').replace(/_/g, ' ').toUpperCase()
        )}</span>
              </div>
              <div class="adm-meta-line">
                Location: <strong>${esc(it.locationName || 'SEU Campus')}</strong> • Dropped by:
                <strong>${esc(it.reporter?.name || 'Student')}</strong> (${esc(
          it.reporter?.studentId || 'SEU'
        )}) • ${esc(droppedAt)}
              </div>
            </div>
            <div class="adm-row-actions">
              ${
                isReturned
                  ? '<span class="cf-status-tag status-resolved"><i class="fa-solid fa-check"></i> Returned</span>'
                  : `
                <form class="adm-pin-form" data-item-id="${esc(it._id)}">
                  <input
                    type="text"
                    class="cf-input adm-pin-input"
                    maxlength="4"
                    inputmode="numeric"
                    pattern="[0-9]{4}"
                    required
                    placeholder="4-digit PIN"
                  />
                  <button type="submit" class="adm-btn-approve">
                    <i class="fa-solid fa-check"></i> Verify &amp; Return
                  </button>
                </form>
              `
              }
            </div>
          </article>
        `;
      })
      .join('');

    listEl.querySelectorAll('.adm-pin-form').forEach((form) => {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const itemId = form.dataset.itemId;
        const pin = form.querySelector('.adm-pin-input')?.value.trim() || '';
        const btn = form.querySelector('button[type="submit"]');
        if (!/^[0-9]{4}$/.test(pin)) {
          return window.CfToast?.show('Enter a valid 4-digit PIN', 'error');
        }
        btn.disabled = true;
        try {
          const data = await api.post(`/api/items/${encodeURIComponent(itemId)}/verify-pin`, { pin }, { auth: true });
          if (!data.success) {
            return window.CfToast?.show(data.message || 'PIN verification failed', 'error');
          }
          window.CfToast?.show('PIN verified! Item marked returned (+25 Hero Points).', 'success');
          await loadAllData();
        } catch (_) {
          window.CfToast?.show('Network error verifying PIN', 'error');
        } finally {
          btn.disabled = false;
        }
      });
    });
  };

  const renderModerationTab = () => {
    const listEl = document.getElementById('admModerationList');
    if (!listEl) return;

    const filterMode = document.getElementById('admModFilter')?.value || 'all';
    const q = (document.getElementById('admModSearch')?.value || '').trim().toLowerCase();

    const filtered = adminItems.filter((it) => {
      if (filterMode === 'visible' && it.isModerated) return false;
      if (filterMode === 'moderated' && !it.isModerated) return false;
      if (!q) return true;
      return `${it.title || ''} ${it.category || ''} ${it.locationName || ''} ${it.reporter?.name || ''}`
        .toLowerCase()
        .includes(q);
    });

    if (filtered.length === 0) {
      listEl.innerHTML = '<div class="cf-empty-feed">No items match this moderation filter.</div>';
      return;
    }

    const isAdmin = currentUser?.role === 'admin';

    listEl.innerHTML = filtered
      .map(
        (it) => `
        <article class="adm-row-card ${it.isModerated ? 'is-moderated' : ''}">
          <div class="adm-row-main">
            <div class="adm-row-top">
              <strong>${esc(it.title)}</strong>
              <span class="cf-type-badge ${it.type === 'found' ? 'found' : 'lost'}">${esc(
          (it.type || 'lost').toUpperCase()
        )}</span>
              <span class="cf-status-tag status-${esc(it.status)}">${esc(it.status)}</span>
              ${
                it.isModerated
                  ? '<span class="cf-status-tag status-rejected">HIDDEN</span>'
                  : ''
              }
            </div>
            <div class="adm-meta-line">
              ${esc(it.category || 'General')} • ${esc(it.locationName || 'SEU Campus')} •
              Reporter: <strong>${esc(it.reporter?.name || 'Student')}</strong> (${esc(
          it.reporter?.studentId || 'SEU'
        )})
            </div>
            <div class="adm-meta-line">${esc(it.description || '')}</div>
          </div>
          <div class="adm-row-actions">
            <button
              type="button"
              class="cf-btn-secondary cf-btn-sm"
              data-mod-id="${esc(it._id)}"
              data-mod-next="${it.isModerated ? 'false' : 'true'}"
            >
              <i class="fa-solid ${it.isModerated ? 'fa-eye' : 'fa-eye-slash'}"></i>
              ${it.isModerated ? 'Restore' : 'Hide'}
            </button>
            ${
              isAdmin
                ? `<button type="button" class="adm-btn-danger" data-del-id="${esc(it._id)}">
                    <i class="fa-solid fa-trash"></i> Delete
                  </button>`
                : ''
            }
          </div>
        </article>
      `
      )
      .join('');

    listEl.querySelectorAll('[data-mod-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const nextVal = btn.dataset.modNext === 'true';
        const data = await api.put(
          `/api/admin/items/${encodeURIComponent(btn.dataset.modId)}/moderate`,
          { isModerated: nextVal },
          { auth: true }
        );
        if (!data.success) {
          return window.CfToast?.show(data.message || 'Moderation update failed', 'error');
        }
        window.CfToast?.show(nextVal ? 'Item hidden from public feed' : 'Item restored', 'success');
        await loadAllData();
      });
    });

    listEl.querySelectorAll('[data-del-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!window.confirm('Permanently delete this item report?')) return;
        const data = await api.del(`/api/items/${encodeURIComponent(btn.dataset.delId)}`, {
          auth: true
        });
        if (!data.success) {
          return window.CfToast?.show(data.message || 'Delete failed', 'error');
        }
        window.CfToast?.show('Item deleted', 'success');
        await loadAllData();
      });
    });
  };

  const renderClaimsTab = () => {
    const listEl = document.getElementById('admClaimsList');
    if (!listEl) return;

    const statusFilter = document.getElementById('admClaimFilter')?.value || 'all';
    const filtered = adminClaims.filter((c) =>
      statusFilter === 'all' ? true : c.status === statusFilter
    );

    if (filtered.length === 0) {
      listEl.innerHTML = '<div class="cf-empty-feed">No claims found for this status.</div>';
      return;
    }

    listEl.innerHTML = filtered
      .map((c) => {
        const score = Number(c.answerMatchScore ?? 0);
        const qaSummary = (c.proofAnswers || [])
          .slice(0, 2)
          .map((qa) => `Q: ${esc(qa.question)} → A: ${esc(qa.answer)}`)
          .join(' | ');

        return `
          <article class="adm-row-card">
            <div class="adm-row-main">
              <div class="adm-row-top">
                <strong>${esc(c.item?.title || 'Reported Item')}</strong>
                <span class="cf-status-tag status-${esc(c.status || 'pending')}">${esc(
          (c.status || 'pending').toUpperCase()
        )}</span>
                <span class="cf-match-inline ${score >= 70 ? 'high' : score < 40 ? 'low' : ''}">Match ${score}%</span>
              </div>
              <div class="adm-meta-line">
                Founder: <strong>${esc(c.founder?.name || 'Founder')}</strong> (${esc(
          c.founder?.studentId || 'SEU'
        )}) • Claimant: <strong>${esc(c.claimant?.name || 'Claimant')}</strong> (${esc(
          c.claimant?.studentId || 'SEU'
        )})
              </div>
              ${qaSummary ? `<div class="adm-meta-line">${qaSummary}</div>` : ''}
              ${
                c.rejectionReason
                  ? `<div class="adm-meta-line" style="color:#b91c1c;">Rejection Reason: ${esc(c.rejectionReason)}</div>`
                  : ''
              }
            </div>
            <div class="adm-row-actions">
              <a href="/chat.html?claimId=${encodeURIComponent(c._id)}" class="cf-btn-secondary cf-btn-sm" style="text-decoration:none;">
                <i class="fa-regular fa-comments"></i> Inspect Chat
              </a>
            </div>
          </article>
        `;
      })
      .join('');
  };

  const renderIdRequestsTab = () => {
    const listEl = document.getElementById('admIdRequestsList');
    if (!listEl) return;

    const filterStatus = document.getElementById('admIdReqFilter')?.value || 'pending';
    const filtered = idRequests.filter((r) =>
      filterStatus === 'all' ? true : r.status === filterStatus
    );

    if (filtered.length === 0) {
      listEl.innerHTML =
        '<div class="cf-empty-feed">No identity change requests in this category.</div>';
      return;
    }

    listEl.innerHTML = filtered
      .map(
        (r) => `
        <article class="adm-row-card">
          <div class="adm-row-main">
            <div class="adm-row-top">
              <strong>${esc(r.userName)}</strong>
              <span class="cf-role-pill">${esc(formatField(r.field))}</span>
              <span class="cf-status-tag status-${esc(r.status)}">${esc(r.status.toUpperCase())}</span>
            </div>
            <div class="adm-meta-line">
              ${esc(r.studentId)} • ${esc(r.email)} • ${esc(r.department)}
            </div>
            <div class="adm-meta-line">
              Change: <strong>${esc(r.currentValue || '—')}</strong> &rarr; <strong>${esc(
          r.requestedValue
        )}</strong>
              ${r.reason ? ` • Reason: ${esc(r.reason)}` : ''}
            </div>
            ${
              r.adminNote
                ? `<div class="adm-meta-line">Admin Note: ${esc(r.adminNote)}</div>`
                : ''
            }
          </div>

          ${
            r.idCardPhotoUrl
              ? `<a href="${esc(r.idCardPhotoUrl)}" target="_blank" rel="noopener noreferrer" title="View full Student ID card">
                  <img src="${esc(r.idCardPhotoUrl)}" alt="Student ID Card" class="adm-id-proof-thumb" />
                </a>`
              : ''
          }

          ${
            r.status === 'pending'
              ? `
            <div class="adm-review-controls" data-user-id="${esc(r.userId)}" data-req-id="${esc(r.requestId)}">
              <input type="text" class="cf-input adm-note-input" placeholder="Admin note (optional)" />
              <div class="adm-review-btns">
                <button type="button" class="adm-btn-approve" data-review-action="approve">
                  <i class="fa-solid fa-check"></i> Approve
                </button>
                <button type="button" class="adm-btn-danger" data-review-action="reject">
                  <i class="fa-solid fa-xmark"></i> Reject
                </button>
              </div>
            </div>
          `
              : ''
          }
        </article>
      `
      )
      .join('');

    listEl.querySelectorAll('[data-review-action]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const box = btn.closest('.adm-review-controls');
        if (!box) return;
        const userId = box.dataset.userId;
        const requestId = box.dataset.reqId;
        const action = btn.dataset.reviewAction;
        const adminNote = box.querySelector('.adm-note-input')?.value.trim() || '';

        btn.disabled = true;
        try {
          const data = await api.patch(
            `/api/profile/${encodeURIComponent(userId)}/change-request/${encodeURIComponent(requestId)}`,
            { action, adminNote },
            { auth: true }
          );
          if (!data.success) {
            return window.CfToast?.show(data.message || 'Review failed', 'error');
          }
          window.CfToast?.show(
            action === 'approve' ? 'Application approved & student notified' : 'Application rejected & student notified',
            'success'
          );
          await loadAllData();
        } catch (_) {
          window.CfToast?.show('Network error reviewing application', 'error');
        } finally {
          btn.disabled = false;
        }
      });
    });
  };

  const switchTab = (tab) => {
    activeTab = tab;
    document.querySelectorAll('#admTabs .adm-tab-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.admTab === tab);
    });
    document.getElementById('admTabSecurity').style.display = tab === 'security' ? 'block' : 'none';
    document.getElementById('admTabModeration').style.display =
      tab === 'moderation' ? 'block' : 'none';
    document.getElementById('admTabClaims').style.display = tab === 'claims' ? 'block' : 'none';
    document.getElementById('admTabIdRequests').style.display =
      tab === 'id-requests' ? 'block' : 'none';
  };

  const loadAllData = async () => {
    const requests = [
      api.get('/api/admin/items', { auth: true }),
      api.get('/api/admin/claims', { auth: true })
    ];
    if (currentUser?.role === 'admin') {
      requests.push(api.get('/api/admin/profile-change-requests', { auth: true }));
    }

    const [itemsRes, claimsRes, idReqRes] = await Promise.all(requests);
    adminItems = itemsRes?.success && Array.isArray(itemsRes.items) ? itemsRes.items : [];
    adminClaims = claimsRes?.success && Array.isArray(claimsRes.claims) ? claimsRes.claims : [];
    idRequests = idReqRes?.success && Array.isArray(idReqRes.requests) ? idReqRes.requests : [];

    updateSummaryCounts();
    renderSecurityTab();
    renderModerationTab();
    renderClaimsTab();
    if (currentUser?.role === 'admin') {
      renderIdRequestsTab();
    }
  };

  const init = async () => {
    const meRes = await api.get('/api/auth/me', { auth: true });
    const user = meRes?.success ? meRes.user : null;
    if (!user || !['admin', 'security'].includes(user.role)) {
      document.getElementById('admAccessDenied').style.display = 'flex';
      return;
    }

    currentUser = user;
    session.updateSavedUser(user);

    document.getElementById('admRoleBadge').innerHTML =
      user.role === 'admin'
        ? '<i class="fa-solid fa-crown"></i> Administrator'
        : '<i class="fa-solid fa-building-shield"></i> Security Desk';

    if (user.role !== 'admin') {
      const idTabBtn = document.getElementById('admIdReqTabBtn');
      if (idTabBtn) idTabBtn.style.display = 'none';
    }

    document.getElementById('admWorkspace').style.display = 'block';

    document.querySelectorAll('#admTabs .adm-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.admTab));
    });

    document.getElementById('admRefreshAllBtn')?.addEventListener('click', loadAllData);
    document.getElementById('admPinSearch')?.addEventListener('input', renderSecurityTab);
    document.getElementById('admModFilter')?.addEventListener('change', renderModerationTab);
    document.getElementById('admModSearch')?.addEventListener('input', renderModerationTab);
    document.getElementById('admClaimFilter')?.addEventListener('change', renderClaimsTab);
    document.getElementById('admIdReqFilter')?.addEventListener('change', renderIdRequestsTab);

    switchTab(activeTab);
    await loadAllData();
  };

  init();
})();
