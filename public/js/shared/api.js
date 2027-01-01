window.CampusFindApi = (() => {
  const request = async (url, { method = 'GET', body, auth = false, headers = {} } = {}) => {
    const reqHeaders = { ...headers };
    if (auth) {
      const token = window.CampusFindSession?.getToken() || '';
      if (token) {
        reqHeaders.Authorization = `Bearer ${token}`;
      }
    }

    let payload = body;
    if (body !== undefined && body !== null && !(body instanceof FormData)) {
      reqHeaders['Content-Type'] = reqHeaders['Content-Type'] || 'application/json';
      payload = typeof body === 'string' ? body : JSON.stringify(body);
    }

    const res = await fetch(url, {
      method,
      headers: reqHeaders,
      body: method === 'GET' || method === 'HEAD' ? undefined : payload
    });

    try {
      return await res.json();
    } catch (_) {
      return { success: false, message: 'Invalid server response' };
    }
  };

  return {
    request,
    get: (url, opts = {}) => request(url, { ...opts, method: 'GET' }),
    post: (url, body, opts = {}) => request(url, { ...opts, method: 'POST', body }),
    patch: (url, body, opts = {}) => request(url, { ...opts, method: 'PATCH', body }),
    put: (url, body, opts = {}) => request(url, { ...opts, method: 'PUT', body }),
    del: (url, opts = {}) => request(url, { ...opts, method: 'DELETE' })
  };
})();
