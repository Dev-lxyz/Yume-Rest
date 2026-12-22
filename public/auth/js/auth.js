
/* =====================================
   NEXU'S LIGHT — AUTH CORE
===================================== */

const Auth = (() => {
  const API_BASE = '/api/auth';
  const TOKEN_KEY = 'nexu_session';

  function getToken() {
    return localStorage.getItem(TOKEN_KEY);
  }

  function setToken(token) {
    if (typeof token !== 'string' || !token) {
      throw new Error('Token de sesión no válido');
    }

    localStorage.setItem(TOKEN_KEY, token);
  }

  function clearToken() {
    localStorage.removeItem(TOKEN_KEY);
  }

  async function request(endpoint, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      ...options.headers
    };

    const token = getToken();

    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers
    });

    let data;

    try {
      data = await response.json();
    } catch {
      throw new Error('El servidor devolvió una respuesta inválida');
    }

    if (!response.ok) {
      throw new Error(
        data.message || data.error || 'Error en la solicitud'
      );
    }

    return data;
  }

  function showAlert(element, message, type = 'error') {
    if (!element) return;

    element.textContent = message;
    element.className = `auth-alert show ${type}`;
  }

  function hideAlert(element) {
    if (!element) return;

    element.textContent = '';
    element.className = 'auth-alert';
  }

  function setLoading(button, loading, text = 'Procesando...') {
    if (!button) return;

    if (loading) {
      button.dataset.originalText = button.textContent;
      button.disabled = true;

      const span = document.createElement('span');
      span.className = 'auth-loading';

      const spinner = document.createElement('span');
      spinner.className = 'auth-spinner';

      const label = document.createElement('span');
      label.textContent = text;

      span.append(spinner, label);
      button.replaceChildren(span);
    } else {
      button.disabled = false;

      if (button.dataset.originalText) {
        button.textContent = button.dataset.originalText;
        delete button.dataset.originalText;
      }
    }
  }

  async function login(username, password) {
    const data = await request('/login', {
      method: 'POST',
      body: JSON.stringify({ username, password })
    });

    if (!data.session?.token) {
      throw new Error('El servidor no devolvió un token de sesión');
    }

    setToken(data.session.token);

    return data;
  }

  async function register(username, password) {
  const data = await request('/register', {
    method: 'POST',
    body: JSON.stringify({ username, password })
  });

  const token = data.data?.session?.token;

  if (!token) {
    throw new Error('El servidor no devolvió un token de sesión');
  }

  setToken(token);

  return data;
}

  async function getMe() {
    return request('/me');
  }

  async function logout() {
    try {
      await request('/logout', {
        method: 'POST'
      });
    } finally {
      clearToken();
    }
  }

  async function logoutAll() {
    try {
      return await request('/logout-all', {
        method: 'POST'
      });
    } finally {
      clearToken();
    }
  }

  function requireAuth() {
    if (!getToken()) {
      window.location.replace('/auth/login.html');
      return false;
    }

    return true;
  }

  function redirectIfAuthenticated() {
    if (getToken()) {
      window.location.replace('/auth/profile.html');
      return true;
    }

    return false;
  }

  function togglePassword(input, button) {
    if (!input || !button) return;

    const visible = input.type === 'text';

    input.type = visible ? 'password' : 'text';
    button.textContent = visible ? 'Mostrar' : 'Ocultar';
    button.setAttribute(
      'aria-label',
      visible ? 'Mostrar contraseña' : 'Ocultar contraseña'
    );
  }

  return {
    API_BASE,
    getToken,
    setToken,
    clearToken,
    request,
    showAlert,
    hideAlert,
    setLoading,
    login,
    register,
    getMe,
    logout,
    logoutAll,
    requireAuth,
    redirectIfAuthenticated,
    togglePassword
  };
})();

window.Auth = Auth;
