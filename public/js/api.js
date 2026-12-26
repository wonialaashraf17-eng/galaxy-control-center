
const GalaxyAdminAPI = (() => {
  const BASE_URL = "https://galaxy-i262.onrender.com";
  const TOKEN_KEY = "galaxy_admin_token";

  // Many phone browsers block the server's cross-site cookie, so the session
  // token is also kept for this tab and sent as a Bearer header.
  function getToken() {
    try { return sessionStorage.getItem(TOKEN_KEY) || ""; } catch { return ""; }
  }

  function setToken(token) {
    try {
      if (token) sessionStorage.setItem(TOKEN_KEY, token);
      else sessionStorage.removeItem(TOKEN_KEY);
    } catch {}
  }

  async function request(endpoint, options = {}) {
    const response = await fetch(`${BASE_URL}${endpoint}`, {
      ...options,
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
        ...options.headers
      }
    });

    const contentType = response.headers.get("content-type") || "";

    const data = contentType.includes("application/json")
      ? await response.json()
      : {};

    if (!response.ok) {
      const error = new Error(
        data.error || data.message || `Request failed (${response.status})`
      );

      error.status = response.status;
      throw error;
    }

    return data;
  }

  return {
    BASE_URL,
    request,
    getToken,
    setToken,

    login(email, password) {
      return request("/api/admin/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password })
      });
    },

    getSession() {
      return request("/api/admin/auth/me");
    },

    getOverview() {
      return request("/api/admin/overview");
    },

    async logout() {
      try {
        return await request("/api/admin/auth/logout", {
          method: "POST"
        });
      } finally {
        setToken("");
      }
    }
  };
})();
