(() => {
  window.CampusFindShell?.mount('claims');

  (async () => {
    const token = window.CampusFindSession?.requireAuth();
    if (!token) return;

    const params = new URLSearchParams(window.location.search);
    const claimId = params.get('claimId');
    if (!claimId) {
      window.location.href = '/claims.html';
      return;
    }

    try {
      const data = await window.CampusFindApi.get(
        `/api/claims/${encodeURIComponent(claimId)}`,
        { auth: true }
      );
      const found = data?.success ? data.claim : null;
      if (!found) {
        document.getElementById('waChatMount').innerHTML =
          '<p class="item-meta">Claim conversation not found.</p>';
        return;
      }

      document.getElementById('waClaimTitle').textContent = found.item?.title || 'Claim Chat';
      document.getElementById('waClaimSub').textContent = `${
        found.claimant?.name || 'Student'
      } • Match: ${found.answerMatchScore ?? 0}%`;
      const tag = document.getElementById('waClaimStatusTag');
      tag.textContent = (found.status || 'pending').toUpperCase();
      tag.className = `cf-status-tag status-${found.status || 'pending'}`;

      window.CampusFindClaims?.openReviewModal(found);
    } catch (_) {
      document.getElementById('waChatMount').innerHTML =
        '<p class="item-meta">Could not load conversation.</p>';
    }
  })();
})();
