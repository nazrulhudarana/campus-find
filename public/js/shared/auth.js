window.CampusFindSession = (() => {
  const TOKEN_KEY = 'campusfind_token';
  const USER_KEY = 'campusfind_user';

  const getToken = () =>
    localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || '';

  const getSavedUser = () => {
    try {
      const raw =
        localStorage.getItem(USER_KEY) ||
        sessionStorage.getItem(USER_KEY) ||
        localStorage.getItem('user') ||
        sessionStorage.getItem('user') ||
        'null';
      return JSON.parse(raw);
    } catch (_) {
      return null;
    }
  };

  const clearSession = () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
  };

  const saveSession = ({ token, user, rememberMe = true } = {}) => {
    clearSession();
    const targetStorage = rememberMe ? localStorage : sessionStorage;
    if (token) targetStorage.setItem(TOKEN_KEY, token);
    if (user) targetStorage.setItem(USER_KEY, JSON.stringify(user));
  };

  const updateSavedUser = (user) => {
    if (!user) return;
    const raw = JSON.stringify(user);
    if (localStorage.getItem(TOKEN_KEY)) localStorage.setItem(USER_KEY, raw);
    if (sessionStorage.getItem(TOKEN_KEY)) sessionStorage.setItem(USER_KEY, raw);
  };

  const requireAuth = (redirectUrl = '/auth.html?mode=login') => {
    const token = getToken();
    if (!token) {
      window.location.href = redirectUrl;
      return '';
    }
    return token;
  };

  const redirectIfAuthenticated = (targetUrl = '/') => {
    if (getToken()) {
      window.location.href = targetUrl;
      return true;
    }
    return false;
  };

  const escapeHtml = (value = '') =>
    String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  return {
    TOKEN_KEY,
    USER_KEY,
    getToken,
    getSavedUser,
    saveSession,
    updateSavedUser,
    clearSession,
    requireAuth,
    redirectIfAuthenticated,
    escapeHtml
  };
})();
