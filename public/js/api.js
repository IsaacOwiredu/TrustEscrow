// public/js/api.js
// One place for talking to the backend and remembering the login.

const API = {
  getToken() {
    return sessionStorage.getItem('te_token');
  },

  saveSession(token, user) {
    sessionStorage.setItem('te_token', token);
    sessionStorage.setItem('te_user', JSON.stringify(user));
  },

  clearSession() {
    sessionStorage.removeItem('te_token');
    sessionStorage.removeItem('te_user');
  },

  // Sends a request and returns the JSON. Throws an Error with a friendly message.
  async request(path, options = {}) {
    const headers = { 'Content-Type': 'application/json' };
    const token = this.getToken();
    if (token) headers.Authorization = 'Bearer ' + token;

    let response;
    try {
      response = await fetch(path, { ...options, headers });
    } catch {
      throw new Error('Cannot reach the server. Is it running?');
    }

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const details = Array.isArray(data.details) ? ' ' + data.details.join('. ') : '';
      throw new Error((data.error || 'Request failed') + details);
    }
    return data;
  },
};