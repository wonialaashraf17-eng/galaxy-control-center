// Talks to the Galaxy server. The session token lives in this tab only and
// is sent as a Bearer header, because many browsers block cross-site cookies.
const GalaxyAdminAPI = (() => {
  const BASE_URL = window.GALAXY_API_URL || "https://galaxy-i262.onrender.com";
  const PREFIX = "/api/admin";
  const TOKEN_KEY = "galaxy_admin_token";
  const GET_CACHE_TTL_MS = 20000;
  const getCache = new Map();
  const inFlightGets = new Map();

  function clearCache() {
    getCache.clear();
  }

  function getToken() {
    try { return sessionStorage.getItem(TOKEN_KEY) || ""; } catch { return ""; }
  }
  function setToken(token) {
    try {
      if (token) sessionStorage.setItem(TOKEN_KEY, token);
      else sessionStorage.removeItem(TOKEN_KEY);
    } catch {}
  }

  async function raw(endpoint, options = {}) {
    let response;
    try {
      response = await fetch(`${BASE_URL}${endpoint}`, {
        ...options,
        credentials: "include",
        headers: {
          ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
          ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
          ...options.headers
        }
      });
    } catch {
      const error = new Error("Can't reach Galaxy. Check your connection — the server may be waking up, so try again in 30 seconds.");
      error.status = 0;
      error.network = true;
      throw error;
    }
    if (!response.ok) {
      let data = {};
      try { data = await response.json(); } catch {}
      const error = new Error(data.error || data.message || `Request failed (${response.status})`);
      error.status = response.status;
      error.data = data;
      if (response.status === 401 && !endpoint.includes("/auth/")) {
        setToken("");
        window.dispatchEvent(new CustomEvent("galaxy:signed-out"));
      }
      throw error;
    }
    return response;
  }

  async function request(endpoint, options = {}) {
    const response = await raw(endpoint, options);
    const type = response.headers.get("content-type") || "";
    return type.includes("application/json") ? response.json() : {};
  }

  const qs = (params = {}) => {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== "") search.set(key, value);
    }
    const text = search.toString();
    return text ? `?${text}` : "";
  };
  const get = (path, params) => request(`${PREFIX}${path}${qs(params)}`);
  const send = (method, path, body) => request(`${PREFIX}${path}`, { method, body: JSON.stringify(body || {}) });

  // Downloads a CSV through the authenticated API.
  async function download(path, params, fallbackName) {
    const response = await raw(`${PREFIX}${path}${qs(params)}`);
    const blob = await response.blob();
    const disposition = response.headers.get("content-disposition") || "";
    const name = (disposition.match(/filename="?([^";]+)"?/) || [])[1] || fallbackName;
    const url = URL.createObjectURL(blob);
    const link = Object.assign(document.createElement("a"), { href: url, download: name });
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  // Fetches a private file (for example a verification document) as a Blob.
  async function blob(path) {
    const response = await raw(`${PREFIX}${path}`);
    return response.blob();
  }

  return {
    BASE_URL, request, getToken, setToken, clearCache, get, send, download, blob,
    // Sign-in
    login: (email, password) => send("POST", "/auth/login", { email, password }),
    verifyTwoFactor: (challenge, { code, recoveryCode }) => send("POST", "/auth/2fa/verify", { challenge, code, recovery_code: recoveryCode }),
    getSession: () => get("/auth/me"),
    async logout() {
      try { return await send("POST", "/auth/logout"); } finally { setToken(""); clearCache(); }
    },
    getInvitation: (token) => send("POST", "/auth/invitation", { token }),
    acceptInvitation: (token, password) => send("POST", "/auth/invitation/accept", { token, password }),
    // Back-compat for older pages
    getOverview: (params) => get("/overview", params)
  };
})();
window.GalaxyAdminAPI = GalaxyAdminAPI;
