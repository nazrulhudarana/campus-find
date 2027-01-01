(() => {
  const session = window.CampusFindSession;
  const api = window.CampusFindApi;
  const SESSION_KEY = 'cf_pending_otp';

  const params = new URLSearchParams(window.location.search);
  let sessionData = null;
  try {
    sessionData = JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null');
  } catch (_) {}

  const email = (sessionData && sessionData.email) || params.get('email') || '';
  const purpose = (sessionData && sessionData.purpose) || params.get('purpose') || 'signup';
  let expiresAtMs =
    sessionData && sessionData.expiresAt
      ? new Date(sessionData.expiresAt).getTime()
      : Date.now() + 5 * 60 * 1000;

  if (!email) {
    window.location.href = '/auth.html';
    return;
  }

  document.getElementById('otpTargetEmail').innerHTML =
    `Enter the 6-digit code sent to <strong>${email}</strong>`;

  const showDevOtp = (code) => {
    const box = document.getElementById('devOtpBanner');
    if (code) {
      box.style.display = 'block';
      box.textContent = `SMTP not configured — Dev OTP: ${code}`;
    }
  };
  if (sessionData && sessionData.devOtp) showDevOtp(sessionData.devOtp);

  const timerEl = document.getElementById('otpCountdown');
  const verifyBtn = document.getElementById('verifyOtpBtn');

  const tickTimer = () => {
    const diff = Math.max(0, Math.floor((expiresAtMs - Date.now()) / 1000));
    const mins = String(Math.floor(diff / 60)).padStart(2, '0');
    const secs = String(diff % 60).padStart(2, '0');
    timerEl.textContent = `${mins}:${secs}`;

    if (diff <= 0) {
      timerEl.textContent = '00:00 (Expired)';
      verifyBtn.disabled = true;
    } else {
      verifyBtn.disabled = false;
    }
  };
  tickTimer();
  setInterval(tickTimer, 1000);

  document.getElementById('verifyOtpForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const otp = document.getElementById('otpCodeInput').value.trim();
    const endpoint =
      purpose === 'login' ? '/api/auth/verify-login-otp' : '/api/auth/verify-signup-otp';

    verifyBtn.disabled = true;
    verifyBtn.textContent = 'Verifying...';

    try {
      const data = await api.post(endpoint, { email, otp });
      if (!data.success) {
        window.CfToast.show(data.message || 'OTP verification failed', 'error');
        verifyBtn.disabled = false;
        verifyBtn.textContent = 'Verify & Continue →';
        return;
      }

      sessionStorage.removeItem(SESSION_KEY);
      session.saveSession({ token: data.token, user: data.user, rememberMe: true });
      window.CfToast.show('OTP verified! Redirecting to dashboard...', 'success');
      setTimeout(() => {
        window.location.href = '/';
      }, 450);
    } catch (_) {
      window.CfToast.show('Network error verifying OTP', 'error');
      verifyBtn.disabled = false;
      verifyBtn.textContent = 'Verify & Continue →';
    }
  });

  document.getElementById('resendOtpBtn').addEventListener('click', async () => {
    const resendBtn = document.getElementById('resendOtpBtn');
    resendBtn.disabled = true;
    try {
      const data = await api.post('/api/auth/resend-otp', { email, purpose });
      if (!data.success) {
        window.CfToast.show(data.message || 'Could not resend OTP', 'error');
        resendBtn.disabled = false;
        return;
      }
      expiresAtMs = new Date(data.expiresAt).getTime();
      showDevOtp(data.devOtp);
      window.CfToast.show(data.message || 'New OTP sent!', 'success');
      setTimeout(() => {
        resendBtn.disabled = false;
      }, 15000);
    } catch (_) {
      window.CfToast.show('Failed to resend OTP', 'error');
      resendBtn.disabled = false;
    }
  });
})();
