window.CampusFindProfile = (() => {
  const TOKEN_KEY = 'campusfind_token';
  const USER_KEY = 'campusfind_user';

  const getToken = () =>
    localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || '';

  const saveUserLocally = (user) => {
    if (!user) return;
    const raw = JSON.stringify(user);
    if (localStorage.getItem(TOKEN_KEY)) localStorage.setItem(USER_KEY, raw);
    if (sessionStorage.getItem(TOKEN_KEY)) sessionStorage.setItem(USER_KEY, raw);
  };

  const resolveAvatarUrl = (user) => {
    if (user?.avatarUrl) return user.avatarUrl;
    return `https://ui-avatars.com/api/?name=${encodeURIComponent(
      user?.name || 'Student'
    )}&background=1261D6&color=ffffff&size=256`;
  };

  const syncHeaderAvatars = (user) => {
    const src = resolveAvatarUrl(user);
    ['pcTopAvatar', 'mobTopAvatar', 'dashProfileAvatar'].forEach((id) => {
      const img = document.getElementById(id);
      if (img) img.src = src;
    });
    const nameEl = document.getElementById('dashUserName');
    if (nameEl && user?.name) nameEl.textContent = `${user.name}!`;
    const pcNameEl = document.getElementById('pcTopUserName');
    if (pcNameEl && user?.name) pcNameEl.textContent = user.name;
  };

  const formatFieldLabel = (field) => {
    if (field === 'dateOfBirth') return 'Date of Birth';
    if (field === 'department') return 'Department';
    return 'Full Name';
  };

  const esc = (value = '') =>
    window.CampusFindSession?.escapeHtml
      ? window.CampusFindSession.escapeHtml(value)
      : String(value ?? '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');

  const renderProfileView = async (containerId = 'cfProfileMount') => {
    const mount = document.getElementById(containerId);
    if (!mount) return;

    const token = getToken();
    if (!token) {
      mount.innerHTML = '<p class="item-meta">Please log in to view your profile.</p>';
      return;
    }

    mount.innerHTML = '<p class="item-meta">Loading profile...</p>';

    try {
      const res = await fetch('/api/profile/me', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!data.success || !data.user) {
        mount.innerHTML = '<p class="item-meta">Could not load profile data.</p>';
        return;
      }

      const user = data.user;
      const stats = data.stats || {};
      saveUserLocally(user);
      syncHeaderAvatars(user);

      const avatarSrc = resolveAvatarUrl(user);
      const coverStyle = user.coverUrl
        ? `background-image:url('${user.coverUrl}');background-size:cover;background-position:center;`
        : '';
      const requests = Array.isArray(user.profileChangeRequests)
        ? user.profileChangeRequests
        : [];

      mount.innerHTML = `
        <div class="cf-fb-profile">
          <div class="cf-fb-cover" style="${coverStyle}">
            <label class="cf-fb-cover-btn" title="Change Cover Photo">
              <i class="fa-solid fa-camera"></i> <span>Change Cover Photo</span>
              <input type="file" id="cfCoverFileInput" accept="image/*" hidden />
            </label>
          </div>

          <div class="cf-fb-head-card">
            <div class="cf-fb-avatar-wrap">
              <img src="${avatarSrc}" alt="${user.name}" class="cf-fb-avatar" id="cfProfileMainAvatar" />
              <label class="cf-fb-cam-btn" title="Change Profile Picture">
                <i class="fa-solid fa-camera"></i>
                <input type="file" id="cfAvatarFileInput" accept="image/*" hidden />
              </label>
            </div>

            <div class="cf-fb-identity">
              <h2>${esc(user.name)}</h2>
              <p>${esc(user.studentId || 'SEU ID')} • ${esc(user.department || 'Department not set')}</p>
              <div class="cf-fb-meta-pills">
                <span><i class="fa-solid fa-layer-group"></i> Batch: ${esc(user.batch || 'Not set')}</span>
                <span><i class="fa-solid fa-cake-candles"></i> DOB: ${esc(user.dateOfBirth || 'Not set')}</span>
                <span><i class="fa-solid fa-star"></i> ${Number(stats.heroPoints ?? 0)} Hero Pts</span>
              </div>
            </div>
          </div>

          <div class="cf-fb-stats-grid">
            <div class="cf-fb-stat-card">
              <strong>${stats.totalPosts ?? 0}</strong>
              <span>Total Posts</span>
            </div>
            <div class="cf-fb-stat-card">
              <strong>${stats.totalClaims ?? 0}</strong>
              <span>My Claims</span>
            </div>
            <div class="cf-fb-stat-card ok">
              <strong>${stats.approvedCount ?? 0}</strong>
              <span>Approved</span>
            </div>
            <div class="cf-fb-stat-card bad">
              <strong>${stats.rejectedCount ?? 0}</strong>
              <span>Rejected</span>
            </div>
          </div>

          <div class="cf-fb-two-col">
            <div class="cf-fb-panel">
              <h3><i class="fa-solid fa-id-card"></i> Contact &amp; Batch Info</h3>
              <form id="cfBasicInfoForm">
                <div class="cf-form-group">
                  <label>SEU Email</label>
                  <input type="text" class="cf-input" value="${user.email || ''}" disabled />
                </div>
                <div class="cf-form-group">
                  <label>Student ID</label>
                  <input type="text" class="cf-input" value="${user.studentId || ''}" disabled />
                </div>
                <div class="cf-form-group">
                  <label>Batch</label>
                  <input type="text" id="cfProfBatch" class="cf-input" value="${user.batch || ''}" placeholder="e.g. 58th" />
                </div>
                <div class="cf-form-group">
                  <label>WhatsApp / Phone</label>
                  <input type="text" id="cfProfPhone" class="cf-input" value="${user.phone || ''}" />
                </div>
                <button type="submit" class="cf-btn-primary">
                  <i class="fa-solid fa-floppy-disk"></i> Save Contact &amp; Batch
                </button>
              </form>
            </div>

            <div class="cf-fb-panel">
              <h3><i class="fa-solid fa-key"></i> Change Password</h3>
              <form id="cfChangePassForm">
                <div class="cf-form-group">
                  <label>Current Password *</label>
                  <input type="password" id="cfCurPass" class="cf-input" required placeholder="Enter current password" />
                </div>
                <div class="cf-form-group">
                  <label>New Password (min 6 chars) *</label>
                  <input type="password" id="cfNewPass" class="cf-input" required minlength="6" placeholder="Enter new password" />
                </div>
                <div class="cf-form-group">
                  <label>Confirm New Password *</label>
                  <input type="password" id="cfConfirmPass" class="cf-input" required minlength="6" placeholder="Re-enter new password" />
                </div>
                <button type="submit" class="cf-btn-primary cf-btn-navy">
                  <i class="fa-solid fa-shield-halved"></i> Update Password
                </button>
              </form>
            </div>
          </div>

          <div class="cf-fb-panel">
            <h3><i class="fa-solid fa-file-shield"></i> Identity Change Applications (Requires Student ID Card &amp; Admin Approval)</h3>
            <p class="item-meta" style="margin-bottom:14px;">
              Use the separate boxes below to apply for changing your <strong>Name</strong>, <strong>Date of Birth</strong>, or <strong>Department</strong>. Upload a clear photo of your <strong>Student ID Card</strong> for admin verification.
            </p>

            <div class="cf-app-boxes-grid">
              <!-- Box 1: Name Change Application -->
              <form class="cf-app-box cf-single-app-form" data-field="name">
                <div class="cf-app-box-fields">
                  <div class="cf-app-box-head">
                    <i class="fa-solid fa-user-pen"></i>
                    <strong>Name Change Application</strong>
                  </div>
                  <div class="cf-form-group">
                    <label>Current Name</label>
                    <input type="text" class="cf-input" value="${user.name || ''}" disabled />
                  </div>
                  <div class="cf-form-group">
                    <label>Change Name (New Name) *</label>
                    <input type="text" class="cf-input cf-app-new-val" required placeholder="Enter exact name on ID card" />
                  </div>
                  <div class="cf-form-group">
                    <label>Student ID Card Photo *</label>
                    <input type="file" class="cf-input cf-file-input cf-app-id-file" accept="image/*" required />
                  </div>
                  <div class="cf-form-group">
                    <label>Reason (Optional)</label>
                    <input type="text" class="cf-input cf-app-reason" placeholder="e.g. Spelling correction" />
                  </div>
                </div>
                <button type="submit" class="cf-btn-primary cf-app-submit-btn">
                  <i class="fa-solid fa-paper-plane"></i> Apply for Name Change
                </button>
              </form>

              <!-- Box 2: Date of Birth Change Application -->
              <form class="cf-app-box cf-single-app-form" data-field="dateOfBirth">
                <div class="cf-app-box-fields">
                  <div class="cf-app-box-head">
                    <i class="fa-solid fa-cake-candles"></i>
                    <strong>Date of Birth Application</strong>
                  </div>
                  <div class="cf-form-group">
                    <label>Current Date of Birth</label>
                    <input type="text" class="cf-input" value="${user.dateOfBirth || 'Not set'}" disabled />
                  </div>
                  <div class="cf-form-group">
                    <label>Change Date of Birth *</label>
                    <input type="date" class="cf-input cf-app-new-val" required />
                  </div>
                  <div class="cf-form-group">
                    <label>Student ID Card Photo *</label>
                    <input type="file" class="cf-input cf-file-input cf-app-id-file" accept="image/*" required />
                  </div>
                  <div class="cf-form-group">
                    <label>Reason (Optional)</label>
                    <input type="text" class="cf-input cf-app-reason" placeholder="e.g. Updating DOB per record" />
                  </div>
                </div>
                <button type="submit" class="cf-btn-primary cf-app-submit-btn">
                  <i class="fa-solid fa-paper-plane"></i> Apply for DOB Change
                </button>
              </form>

              <!-- Box 3: Department Change Application -->
              <form class="cf-app-box cf-single-app-form" data-field="department">
                <div class="cf-app-box-fields">
                  <div class="cf-app-box-head">
                    <i class="fa-solid fa-building-columns"></i>
                    <strong>Department Change Application</strong>
                  </div>
                  <div class="cf-form-group">
                    <label>Current Department</label>
                    <input type="text" class="cf-input" value="${user.department || 'Not set'}" disabled />
                  </div>
                  <div class="cf-form-group">
                    <label>Change Department *</label>
                    <select class="cf-input cf-app-new-val" required>
                      <option value="">Select New Department...</option>
                      <option value="Computer Science & Engineering (CSE)">Computer Science &amp; Engineering (CSE)</option>
                      <option value="Electrical & Electronic Engineering (EEE)">Electrical &amp; Electronic Engineering (EEE)</option>
                      <option value="Textile Engineering">Textile Engineering</option>
                      <option value="Architecture">Architecture</option>
                      <option value="Pharmacy">Pharmacy</option>
                      <option value="BBA">BBA</option>
                      <option value="English">English</option>
                      <option value="Law & Justice">Law &amp; Justice</option>
                      <option value="Economics">Economics</option>
                    </select>
                  </div>
                  <div class="cf-form-group">
                    <label>Student ID Card Photo *</label>
                    <input type="file" class="cf-input cf-file-input cf-app-id-file" accept="image/*" required />
                  </div>
                  <div class="cf-form-group">
                    <label>Reason (Optional)</label>
                    <input type="text" class="cf-input cf-app-reason" placeholder="e.g. Department transfer approved" />
                  </div>
                </div>
                <button type="submit" class="cf-btn-primary cf-app-submit-btn">
                  <i class="fa-solid fa-paper-plane"></i> Apply for Department Change
                </button>
              </form>
            </div>

            <div class="cf-req-history">
              <h4>Submitted Change Applications (${requests.length})</h4>
              ${
                requests.length === 0
                  ? '<p class="item-meta">No profile change applications submitted yet.</p>'
                  : requests
                      .map(
                        (r) => `
                    <div class="cf-req-item">
                      <div>
                        <strong>${formatFieldLabel(r.field)}:</strong> ${esc(r.currentValue || '—')} &rarr; <strong>${esc(
                          r.requestedValue
                        )}</strong>
                        <small>Submitted ${
                          r.createdAt ? new Date(r.createdAt).toLocaleDateString() : ''
                        }${r.adminNote ? ` • Note: ${esc(r.adminNote)}` : ''}</small>
                      </div>
                      <span class="cf-status-tag status-${esc(r.status || 'pending')}">${esc(
                          (r.status || 'pending').toUpperCase()
                        )}</span>
                    </div>
                  `
                      )
                      .join('')
              }
            </div>
          </div>
        </div>
      `;

      document.getElementById('cfCoverFileInput')?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const fd = new FormData();
        fd.append('cover', file);
        try {
          const r = await fetch('/api/profile/cover', {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
            body: fd
          });
          const d = await r.json();
          if (!d.success) {
            return window.CfToast?.show(d.message || 'Could not update cover photo', 'error');
          }
          window.CfToast?.show('Cover photo updated!', 'success');
          renderProfileView(containerId);
        } catch (_) {
          window.CfToast?.show('Error uploading cover photo', 'error');
        }
      });

      document.getElementById('cfAvatarFileInput')?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const fd = new FormData();
        fd.append('avatar', file);
        try {
          const r = await fetch('/api/profile/avatar', {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
            body: fd
          });
          const d = await r.json();
          if (!d.success) {
            return window.CfToast?.show(d.message || 'Could not update DP', 'error');
          }
          window.CfToast?.show('Profile picture updated!', 'success');
          renderProfileView(containerId);
        } catch (_) {
          window.CfToast?.show('Error uploading profile picture', 'error');
        }
      });

      document.getElementById('cfBasicInfoForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const r = await fetch('/api/profile/basic', {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({
              batch: document.getElementById('cfProfBatch')?.value.trim() || '',
              phone: document.getElementById('cfProfPhone')?.value.trim() || ''
            })
          });
          const d = await r.json();
          if (!d.success) {
            return window.CfToast?.show(d.message || 'Update failed', 'error');
          }
          window.CfToast?.show('Contact & batch info saved!', 'success');
          renderProfileView(containerId);
        } catch (_) {
          window.CfToast?.show('Network error saving profile', 'error');
        }
      });

      document.getElementById('cfChangePassForm')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const cur = document.getElementById('cfCurPass')?.value || '';
        const nw = document.getElementById('cfNewPass')?.value || '';
        const cf = document.getElementById('cfConfirmPass')?.value || '';
        if (nw !== cf) {
          return window.CfToast?.show('New passwords do not match', 'error');
        }

        try {
          const r = await fetch('/api/profile/password', {
            method: 'PATCH',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({ currentPassword: cur, newPassword: nw })
          });
          const d = await r.json();
          if (!d.success) {
            return window.CfToast?.show(d.message || 'Password change failed', 'error');
          }
          window.CfToast?.show('Password changed successfully!', 'success');
          e.target.reset();
        } catch (_) {
          window.CfToast?.show('Network error changing password', 'error');
        }
      });

      mount.querySelectorAll('.cf-single-app-form').forEach((form) => {
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const field = form.dataset.field || 'name';
          const newVal = form.querySelector('.cf-app-new-val')?.value.trim() || '';
          const reason = form.querySelector('.cf-app-reason')?.value.trim() || '';
          const idFile = form.querySelector('.cf-app-id-file')?.files?.[0];

          if (!newVal) {
            return window.CfToast?.show('Please enter the new requested value', 'error');
          }
          if (!idFile) {
            return window.CfToast?.show('Please upload your Student ID card photo', 'error');
          }

          const fd = new FormData();
          fd.append('field', field);
          fd.append('requestedValue', newVal);
          fd.append('reason', reason);
          fd.append('idCardPhoto', idFile);

          try {
            const r = await fetch('/api/profile/change-request', {
              method: 'POST',
              headers: { Authorization: `Bearer ${token}` },
              body: fd
            });
            const d = await r.json();
            if (!d.success) {
              return window.CfToast?.show(d.message || 'Application failed', 'error');
            }
            window.CfToast?.show(
              `${formatFieldLabel(field)} change application submitted for admin approval!`,
              'success'
            );
            renderProfileView(containerId);
          } catch (_) {
            window.CfToast?.show('Network error submitting application', 'error');
          }
        });
      });
    } catch (_) {
      mount.innerHTML = '<p class="item-meta">Error loading profile.</p>';
    }
  };

  return { renderProfileView };
})();