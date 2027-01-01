(() => {
  const session = window.CampusFindSession;
  const api = window.CampusFindApi;

  if (session?.redirectIfAuthenticated('/')) {
    return;
  }

  document.querySelectorAll('.eye-toggle-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.dataset.target);
      const icon = btn.querySelector('i');
      if (!input) return;
      const isPass = input.type === 'password';
      input.type = isPass ? 'text' : 'password';
      icon.className = isPass ? 'fa-regular fa-eye-slash' : 'fa-regular fa-eye';
    });
  });

  const loginForm = document.getElementById('pageLoginForm');
  const signupForm = document.getElementById('pageSignupForm');
  const forgotForm = document.getElementById('pageForgotForm');
  const switchBar = document.getElementById('authSwitchBar');

  const setMode = (mode) => {
    forgotForm.style.display = 'none';
    switchBar.style.display = 'grid';
    const isLogin = mode !== 'signup';
    loginForm.style.display = isLogin ? 'block' : 'none';
    signupForm.style.display = isLogin ? 'none' : 'block';
    document.getElementById('authTabLogin').classList.toggle('active', isLogin);
    document.getElementById('authTabSignup').classList.toggle('active', !isLogin);
  };

  const params = new URLSearchParams(window.location.search);
  setMode(params.get('mode') || 'login');
  document.getElementById('authTabLogin').addEventListener('click', () => setMode('login'));
  document.getElementById('authTabSignup').addEventListener('click', () => setMode('signup'));

  document.getElementById('openForgotBtn').addEventListener('click', () => {
    loginForm.style.display = 'none';
    signupForm.style.display = 'none';
    switchBar.style.display = 'none';
    forgotForm.style.display = 'block';
  });

  document.getElementById('backToLoginBtn').addEventListener('click', () => setMode('login'));

  const goOtpPage = ({ email, purpose, expiresAt, devOtp }) => {
    sessionStorage.setItem(
      'cf_pending_otp',
      JSON.stringify({ email, purpose, expiresAt, devOtp: devOtp || '' })
    );
    window.location.href = `/otp.html?purpose=${encodeURIComponent(purpose)}&email=${encodeURIComponent(email)}`;
  };

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('loginSubmitBtn');
    btn.disabled = true;
    btn.textContent = 'Logging in...';

    try {
      const identifier = document.getElementById('loginEmailOrId').value.trim();
      const password = document.getElementById('loginPass').value;
      const rememberMe = document.getElementById('rememberMeCheck').checked;

      const data = await api.post('/api/auth/login', { identifier, password, rememberMe });
      if (!data.success) {
        window.CfToast.show(data.message || 'Login failed', 'error');
        return;
      }

      session.saveSession({ token: data.token, user: data.user, rememberMe });
      window.CfToast.show('Login successful!', 'success');
      setTimeout(() => {
        window.location.href = '/';
      }, 300);
    } catch (_) {
      window.CfToast.show('Network error during login', 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Login →';
    }
  });

  signupForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('signupEmail').value.trim();
    const department = document.getElementById('signupDept').value.trim();
    const batch = document.getElementById('signupBatch').value.trim();
    const dateOfBirth = document.getElementById('signupDob').value.trim();
    const cleanPhone = document.getElementById('signupPhone').value.trim().replace(/[\s()-]/g, '');

    if (!/@seu\.edu\.bd$/i.test(email)) {
      return window.CfToast.show('Please use your valid @seu.edu.bd email address.', 'error');
    }
    if (!department) {
      return window.CfToast.show('Please select your department.', 'error');
    }
    if (!batch) {
      return window.CfToast.show('Please enter your batch.', 'error');
    }
    if (!dateOfBirth) {
      return window.CfToast.show('Please enter your date of birth.', 'error');
    }
    if (!/^\+?[0-9]{10,15}$/.test(cleanPhone)) {
      return window.CfToast.show('Please enter a valid WhatsApp phone number.', 'error');
    }

    const btn = document.getElementById('signupSubmitBtn');
    btn.disabled = true;
    btn.textContent = 'Sending OTP...';

    try {
      const payload = {
        name: document.getElementById('signupName').value.trim(),
        studentId: document.getElementById('signupStudentId').value.trim(),
        email,
        department,
        batch,
        dateOfBirth,
        phone: cleanPhone,
        telegramChatId: document.getElementById('signupTgId').value.trim(),
        password: document.getElementById('signupPass').value
      };

      const data = await api.post('/api/auth/signup-otp', payload);
      if (!data.success) {
        window.CfToast.show(data.message || 'Could not send OTP', 'error');
        return;
      }

      goOtpPage({
        email: data.email,
        purpose: 'signup',
        expiresAt: data.expiresAt,
        devOtp: data.devOtp
      });
    } catch (_) {
      window.CfToast.show('Network error while sending OTP', 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Sign Up & Send OTP →';
    }
  });

  document.getElementById('sendForgotOtpBtn').addEventListener('click', async () => {
    const email = document.getElementById('forgotEmail').value.trim();
    if (!/@seu\.edu\.bd$/i.test(email)) {
      return window.CfToast.show('Please enter your @seu.edu.bd email address.', 'error');
    }

    const btn = document.getElementById('sendForgotOtpBtn');
    btn.disabled = true;
    btn.textContent = 'Sending...';

    try {
      const data = await api.post('/api/auth/forgot-password-otp', { email });
      if (!data.success) {
        window.CfToast.show(data.message || 'Could not send reset OTP', 'error');
        return;
      }

      document.getElementById('forgotVerifyStep').style.display = 'block';
      document.getElementById('confirmResetBtn').style.display = 'inline-block';
      const devBox = document.getElementById('forgotDevOtp');
      if (data.devOtp) {
        devBox.style.display = 'block';
        devBox.textContent = `Dev Reset OTP: ${data.devOtp}`;
      }
      window.CfToast.show(data.message || 'Reset OTP sent!', 'success');
    } catch (_) {
      window.CfToast.show('Network error sending reset OTP', 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Send Reset OTP';
    }
  });

  forgotForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('forgotEmail').value.trim();
    const otp = document.getElementById('forgotOtpInput').value.trim();
    const newPassword = document.getElementById('forgotNewPass').value;

    const btn = document.getElementById('confirmResetBtn');
    btn.disabled = true;
    btn.textContent = 'Updating...';

    try {
      const data = await api.post('/api/auth/reset-password', { email, otp, newPassword });
      if (!data.success) {
        window.CfToast.show(data.message || 'Password reset failed', 'error');
        return;
      }
      window.CfToast.show(data.message || 'Password reset complete!', 'success');
      setMode('login');
    } catch (_) {
      window.CfToast.show('Network error resetting password', 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Update Password';
    }
  });
})();
