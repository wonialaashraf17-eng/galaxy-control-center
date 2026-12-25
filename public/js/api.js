
const GalaxyAdminAPI = (() => {
  const BASE_URL = "https://galaxy-i262.onrender.com";

  async function request(endpoint, options = {}) {
    const response = await fetch(`${BASE_URL}${endpoint}`, {
      ...options,
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...options.headers
      }
    });

    const contentType = response.headers.get("content-type") || "";

    const data = contentType.includes("application/json")
      ? await response.json()
      : {};

    if (!response.ok) {
      const error = new Error(
        data.message || `Request failed (${response.status})`
      );

      error.status = response.status;
      throw error;
    }

    return data;
  }

  return {
    request,

    getSession() {
      return request("/api/admin/auth/me");
    },

    getOverview() {
      return request("/api/admin/overview");
    },

    logout() {
      return request("/api/admin/auth/logout", {
        method: "POST"
      });
    }
  };
})();
