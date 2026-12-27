// Control Center shell: session, role-aware navigation, routing and search.
const Console = (() => {
  const views = {};
  let session = null;

  const NAV = [
    { group: "Operate", items: [
      { route: "overview", label: "Overview", icon: "◈", permission: "overview.read" },
      { route: "users", label: "Users", icon: "♙", permission: "users.read" },
      { route: "videos", label: "Videos", icon: "▶", permission: "videos.read" },
      { route: "moderation", label: "Moderation", icon: "⚑", permission: "moderation.read", badge: "moderation" }
    ] },
    { group: "Administer", items: [
      { route: "admins", label: "Administrators", icon: "♚", permission: "admins.read" },
      { route: "security", label: "Security & audit", icon: "⬡", permission: "security.read" },
      { route: "settings", label: "Platform settings", icon: "⚙", permission: "settings.read" },
      { route: "account", label: "My account", icon: "☺" }
    ] }
  ];
  const LATER = ["Businesses", "Advertising", "Finance", "Notifications", "Support", "Technical monitoring"];

  const can = (permission) => !permission || session?.admin.roles.includes("super_admin") || session?.admin.permissions.includes(permission);
  const ROLE_NAMES = {
    super_admin: "Super Administrator", platform_admin: "Platform Administrator", user_manager: "User Manager",
    content_moderator: "Content Moderator", moderator: "Moderator (legacy)", business_manager: "Business Manager",
    advertising_manager: "Advertising Manager", finance_manager: "Finance Manager", support_agent: "Support Agent",
    support: "Support (legacy)", technical_admin: "Technical Administrator", security_admin: "Security Administrator", analyst: "Analyst"
  };
{ route: "active-users", label: "Active Users", icon: "●", permission: "users.read", href: "active-users.html" },

  const roleName = (role) => ROLE_NAMES[role] || UI.words(role);

  function register(name, view) { views[name] = view; }

  function renderNav(active) {
    const nav = document.getElementById("nav");
    nav.innerHTML = NAV.map((section) => {
      const items = section.items.filter((i) => can(i.permission));
      if (!items.length) return "";
      return `<p class="nav-label">${section.group}</p>${items.map((i) => `
        <a href="${i.href || `#${i.route}`}" class="nav-link${i.route === active ? " active" : ""}" ${i.route === active ? 'aria-current="page"' : ""}>
          <span class="nav-icon" aria-hidden="true">${i.icon}</span>${i.label}
          ${i.badge ? `<span class="nav-badge" data-badge="${i.badge}" hidden></span>` : ""}</a>`).join("")}`;
    }).join("") + `<p class="nav-label">Later phases</p>
      <ul class="nav-later" aria-label="Modules planned for later phases">${LATER.map((l) => `<li>${l}</li>`).join("")}</ul>`;
  }

  async function refreshBadges() {
    if (!can("moderation.read")) return;
    try {
      const data = await GalaxyAdminAPI.get("/moderation/reports", { status: "open_all", limit: 1 });
      const badge = document.querySelector('[data-badge="moderation"]');
      if (badge) {
        badge.textContent = data.pagination.total > 99 ? "99+" : data.pagination.total;
        badge.hidden = !data.pagination.total;
      }
    } catch {}
  }

  function parseHash() {
    const [route, ...rest] = (location.hash.replace(/^#\/?/, "") || "").split("?")[0].split("/");
    const query = Object.fromEntries(new URLSearchParams(location.hash.split("?")[1] || ""));
    return { route: route || "", id: rest.join("/") || null, query };
  }

  function firstAllowedRoute() {
    for (const section of NAV) for (const item of section.items) if (can(item.permission)) return item.route;
    return "account";
  }

  // Updates the hash query without adding history noise.
  function setQuery(query) {
    const { route, id } = parseHash();
    const clean = Object.fromEntries(Object.entries(query).filter(([, v]) => v !== "" && v !== undefined && v !== null));
    const search = new URLSearchParams(clean).toString();
    history.replaceState(null, "", `#${route}${id ? `/${id}` : ""}${search ? `?${search}` : ""}`);
  }

  async function route() {
    let { route: name, id, query } = parseHash();
    if (!name || !views[name]) {
      location.replace(`#${firstAllowedRoute()}`);
      return;
    }
    const view = views[name];
    renderNav(name);
    document.getElementById("viewTitle").textContent = view.title;
    document.getElementById("viewSubtitle").textContent = view.subtitle || "";
    document.title = `${view.title} | Galaxy Control Center`;
    const el = document.getElementById("view");
    closeSidebar();
    if (!can(view.permission)) {
      el.innerHTML = UI.failure({ status: 403, message: "Your role doesn't include this area. Ask a Super Administrator if you need it." });
      return;
    }
    // Each visit renders into its own container, so a slow page that finishes
    // after the admin has moved on writes into a detached element, not over
    // the page they're now on.
    const host = document.createElement("div");
    host.className = "view-host";
    host.innerHTML = UI.loading();
    el.replaceChildren(host);
    try {
      await view.render(host, { id, query, session, can });
    } catch (error) {
      if (error.status === 401 || !host.isConnected) return;
      host.innerHTML = UI.failure(error, route);
    }
    if (!host.isConnected) return;
    el.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  function closeSidebar() {
    document.getElementById("sidebar").classList.remove("open");
    document.getElementById("sidebarScrim").hidden = true;
    document.getElementById("menuButton").setAttribute("aria-expanded", "false");
  }

  function setupChrome() {
    const sidebar = document.getElementById("sidebar");
    const scrim = document.getElementById("sidebarScrim");
    const menu = document.getElementById("menuButton");
    menu.addEventListener("click", () => {
      const open = !sidebar.classList.contains("open");
      sidebar.classList.toggle("open", open);
      scrim.hidden = !open;
      menu.setAttribute("aria-expanded", String(open));
    });
    scrim.addEventListener("click", closeSidebar);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeSidebar(); });

    const logout = document.getElementById("logoutButton");
    logout.addEventListener("click", async () => {
      logout.disabled = true;
      logout.textContent = "Signing out…";
      try { await GalaxyAdminAPI.logout(); } catch {}
      location.replace("login.html");
    });

    // Global search
    const form = document.getElementById("globalSearch");
    const input = document.getElementById("globalSearchInput");
    const box = document.getElementById("globalSearchResults");
    const LINKS = { user: "users", video: "videos", report: "moderation", admin: "admins" };
    const TYPE_LABEL = { user: "User", video: "Video", report: "Report", admin: "Administrator", business: "Business" };
    const run = UI.debounce(async () => {
      const q = input.value.trim();
      if (q.length < 2) { box.hidden = true; return; }
      try {
        const data = await GalaxyAdminAPI.get("/search", { q });
        box.innerHTML = data.results.length
          ? data.results.map((r) => {
            const href = LINKS[r.type] ? `#${LINKS[r.type]}/${r.id}` : "";
            return `<a class="search-hit" ${href ? `href="${href}"` : 'aria-disabled="true"'}><span class="pill pill-muted">${TYPE_LABEL[r.type] || r.type}</span>
              <span><strong>${UI.esc(r.title)}</strong><small>${UI.esc(r.subtitle || "")}</small></span></a>`;
          }).join("")
          : `<p class="search-none">Nothing matches “${UI.esc(q)}”.</p>`;
        box.hidden = false;
      } catch (error) {
        box.innerHTML = `<p class="search-none">${UI.esc(error.message)}</p>`;
        box.hidden = false;
      }
    }, 250);
    input.addEventListener("input", run);
    form.addEventListener("submit", (e) => { e.preventDefault(); run(); });
    box.addEventListener("click", (e) => { if (e.target.closest("a[href]")) { box.hidden = true; input.value = ""; } });
    document.addEventListener("click", (e) => { if (!form.contains(e.target)) box.hidden = true; });
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") { box.querySelector("a[href]")?.focus(); e.preventDefault(); }
    });
    box.addEventListener("keydown", (e) => {
      const hits = [...box.querySelectorAll("a[href]")];
      const i = hits.indexOf(document.activeElement);
      if (e.key === "ArrowDown") { hits[i + 1]?.focus(); e.preventDefault(); }
      if (e.key === "ArrowUp") { (hits[i - 1] || input).focus(); e.preventDefault(); }
      if (e.key === "Escape") { box.hidden = true; input.focus(); }
    });
  }

  async function start() {
    setupChrome();
    window.addEventListener("galaxy:signed-out", () => {
      sessionStorage.setItem("galaxy_admin_next", location.hash);
      location.replace("login.html");
    });
    if (!GalaxyAdminAPI.getToken()) {
      sessionStorage.setItem("galaxy_admin_next", location.hash);
      location.replace("login.html");
      return;
    }
    try {
      session = await GalaxyAdminAPI.getSession();
    } catch (error) {
      document.body.classList.remove("is-loading");
      document.getElementById("view").innerHTML = UI.failure(error, () => location.reload());
      return;
    }
    if (!session.authenticated) {
      GalaxyAdminAPI.setToken("");
      location.replace("login.html");
      return;
    }
    const admin = session.admin;
    document.getElementById("adminName").textContent = admin.displayName;
    document.getElementById("adminRole").textContent = admin.roles.map(roleName).join(", ");
    document.getElementById("adminInitials").textContent = admin.displayName.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
    document.body.classList.remove("is-loading");
    window.addEventListener("hashchange", route);
    await route();
    refreshBadges();
    setInterval(refreshBadges, 60000);
  }

  return { register, start, can: (p) => can(p), roleName, ROLE_NAMES, setQuery, refreshBadges, get session() { return session; }, reload: route };
})();

document.addEventListener("DOMContentLoaded", Console.start);
