(() => {
  window.CampusFindShell?.mount('claims');

  const token = window.CampusFindSession?.requireAuth();
  if (!token) return;

  let activeRole = 'all';

  const loadPageClaims = () => {
    window.CampusFindClaims?.renderClaimsPanel('cfDedicatedClaimsMount', activeRole);
  };

  document.getElementById('clmRefreshBtn')?.addEventListener('click', loadPageClaims);

  document.querySelectorAll('#clmRoleTabs .clm-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#clmRoleTabs .clm-tab-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      activeRole = btn.dataset.role || 'all';
      loadPageClaims();
    });
  });

  loadPageClaims();
})();
