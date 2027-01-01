// Galaxy Control Center
// Session management, role-aware navigation, routing and search.

const Console = (() => {
  "use strict";

  const views = {};
  let session = null;

  // ==========================================
  // NAVIGATION CONFIGURATION
  // ==========================================

  const NAV = [
    {
      group: "Operate",
      items: [
        {
          route: "overview",
          label: "Overview",
          icon: "◈",
          permission: "overview.read"
        },
        {
          route: "users",
          label: "Users",
          icon: "♙",
          permission: "users.read"
        },
        {
          route: "social",
          label: "Social Ecosystem",
          icon: "◎",
          permission: "moderation.read"
        },
        {
          route: "global",
          label: "Global Platform",
          icon: "◎",
          permission: "settings.read"
        },
        {
          route: "analytics",
          label: "Analytics Centre",
          icon: "▥",
          permission: "analytics.read"
        },
        {
          route: "monetization",
          label: "Video Monetization",
          icon: "$",
          permission: "finance.read"
        },
        {
          route: "active-users",
          label: "Active Users",
          icon: "●",
          permission: "users.read",
          href: "active-users.html"
        },
        {
          route: "videos",
          label: "Videos",
          icon: "▶",
          permission: "videos.read"
        },
        {
          route: "moderation",
          label: "Moderation",
          icon: "⚑",
          permission: "moderation.read",
          badge: "moderation"
        },
        {
          route: "businesses",
          label: "Businesses",
          icon: "▣",
          permission: "businesses.read"
        },
        {
          route: "verification",
          label: "Verification",
          icon: "✓",
          permission: "businesses.read",
          badge: "verification"
        }
      ]
    },
    {
      group: "Administer",
      items: [
        {
          route: "admins",
          label: "Administrators",
          icon: "♚",
          permission: "admins.read"
        },
        {
          route: "security",
          label: "Security & audit",
          icon: "⬡",
          permission: "security.read"
        },
        {
          route: "monitoring",
          label: "Technical monitoring",
          icon: "⌁",
          permission: "monitoring.read"
        },
        {
          route: "infrastructure",
          label: "Infrastructure",
          icon: "▤",
          permission: "monitoring.read"
        },
        {
          route: "settings",
          label: "Platform settings",
          icon: "⚙",
          permission: "settings.read"
        },
        {
          route: "account",
          label: "My account",
          icon: "☺"
        }
      ]
    }
  ];

  const LATER = [
    "Advertising",
    "Finance",
    "Notifications",
    "Support",
    ];

  // ==========================================
  // ROLE CONFIGURATION
  // ==========================================

  const ROLE_NAMES = {
    super_admin: "Super Administrator",
    platform_admin: "Platform Administrator",
    user_manager: "User Manager",
    content_moderator: "Content Moderator",
    moderator: "Moderator (legacy)",
    business_manager: "Business Manager",
    advertising_manager: "Advertising Manager",
    finance_manager: "Finance Manager",
    support_agent: "Support Agent",
    support: "Support (legacy)",
    technical_admin: "Technical Administrator",
    security_admin: "Security Administrator",
    analyst: "Analyst"
  };

  function can(permission) {
    if (!permission) return true;

    if (!session?.authenticated || !session?.admin) {
      return false;
    }

    const roles = Array.isArray(session.admin.roles)
      ? session.admin.roles
      : [];

    const permissions = Array.isArray(session.admin.permissions)
      ? session.admin.permissions
      : [];

    return (
      roles.includes("super_admin") ||
      permissions.includes(permission)
    );
  }

  function roleName(role) {
    return ROLE_NAMES[role] || UI.words(role);
  }

  // ==========================================
  // VIEW REGISTRATION
  // ==========================================

  function register(name, view) {
    if (!name || !view) {
      console.error("Invalid view registration");
      return;
    }

    views[name] = view;
  }

  // ==========================================
  // NAVIGATION RENDERING
  // ==========================================

  function renderNav(active) {
    const nav = document.getElementById("nav");

    if (!nav) {
      console.error("Navigation element not found");
      return;
    }

    nav.innerHTML = NAV.map((section) => {
      const items = section.items.filter((item) =>
        can(item.permission)
      );

      if (!items.length) return "";

      return `
        <p class="nav-label">${section.group}</p>

        ${items.map((item) => `
          <a
            href="${item.href || `#${item.route}`}"
            class="nav-link${item.route === active ? " active" : ""}"
            ${item.route === active ? 'aria-current="page"' : ""}
          >
            <span class="nav-icon" aria-hidden="true">
              ${item.icon}
            </span>

            ${item.label}

            ${
              item.badge
                ? `<span
                    class="nav-badge"
                    data-badge="${item.badge}"
                    hidden
                  ></span>`
                : ""
            }
          </a>
        `).join("")}
      `;
    }).join("") + `
      <p class="nav-label">Later phases</p>

      <ul
        class="nav-later"
        aria-label="Modules planned for later phases"
      >
        ${LATER.map((label) => `
          <li>${label}</li>
        `).join("")}
      </ul>
    `;
  }

  // ==========================================
  // MODERATION BADGES
  // ==========================================

  async function refreshBadges() {
    if (can("businesses.read")) {
      GalaxyAdminAPI.get("/business-verification/requests", { status: "pending", limit: 1 })
        .then((data) => {
          const badge = document.querySelector('[data-badge="verification"]');
          if (!badge) return;
          const total = Number(data?.pagination?.total) || 0;
          badge.textContent = total > 99 ? "99+" : String(total);
          badge.hidden = total === 0;
        })
        .catch((error) => console.warn("Unable to refresh verification badge:", error.message));
    }
    if (!can("moderation.read")) return;

    try {
      const data = await GalaxyAdminAPI.get(
        "/moderation/reports",
        {
          status: "open_all",
          limit: 1
        }
      );

      const badge = document.querySelector(
        '[data-badge="moderation"]'
      );

      if (!badge) return;

      const total = Number(data?.pagination?.total) || 0;

      badge.textContent = total > 99 ? "99+" : String(total);
      badge.hidden = total === 0;

    } catch (error) {
      console.warn(
        "Unable to refresh moderation badge:",
        error.message
      );
    }
  }

  // ==========================================
  // ROUTING
  // ==========================================

  function parseHash() {
    const hash = location.hash.replace(/^#\/?/, "");

    const [path, search = ""] = hash.split("?");

    const [route, ...rest] = path.split("/");

    const query = Object.fromEntries(
      new URLSearchParams(search)
    );

    return {
      route: route || "",
      id: rest.join("/") || null,
      query
    };
  }

  function firstAllowedRoute() {
    for (const section of NAV) {
      for (const item of section.items) {
        if (item.href) continue;

        if (can(item.permission)) {
          return item.route;
        }
      }
    }

    return "account";
  }

  function setQuery(query = {}) {
    const { route, id } = parseHash();

    const clean = Object.fromEntries(
      Object.entries(query).filter(
        ([, value]) =>
          value !== "" &&
          value !== undefined &&
          value !== null
      )
    );

    const search = new URLSearchParams(clean).toString();

    const nextHash =
      `#${route}` +
      (id ? `/${id}` : "") +
      (search ? `?${search}` : "");

    history.replaceState(null, "", nextHash);
  }

  async function route() {
    let {
      route: name,
      id,
      query
    } = parseHash();

    if (!name || !views[name]) {
      location.replace(`#${firstAllowedRoute()}`);
      return;
    }

    const view = views[name];

    renderNav(name);

    const title = document.getElementById("viewTitle");
    const subtitle = document.getElementById("viewSubtitle");
    const el = document.getElementById("view");

    if (!el) {
      console.error("View container not found");
      return;
    }

    const monitoringTitles = {
      system: "System overview",
      performance: "Live performance",
      database: "Database monitoring",
      api: "API monitoring",
      errors: "Error monitoring",
      incidents: "Incident management",
      alerts: "Alerts & escalation",
      logs: "System logs",
      push: "Device notifications"
    };
    const routeTitle = name === "monitoring" && id
      ? (monitoringTitles[id] || "Technical monitoring")
      : (view.title || "Dashboard");

    if (title) {
      title.textContent = routeTitle;
    }

    if (subtitle) {
      subtitle.textContent = name === "monitoring" && id
        ? "Technical operations · " + routeTitle
        : (view.subtitle || "");
    }

    document.title =
      `${routeTitle} | Galaxy Control Center`;

    closeSidebar();

    if (!can(view.permission)) {
      el.innerHTML = UI.failure({
        status: 403,
        message:
          "Your role doesn't include this area. " +
          "Ask a Super Administrator if you need access."
      });

      return;
    }

    const host = document.createElement("div");

    host.className = "view-host";
    host.innerHTML = UI.loading();

    el.replaceChildren(host);

    try {
      await view.render(host, {
        id,
        query,
        session,
        can
      });

    } catch (error) {
      if (!host.isConnected) return;

      if (error.status === 401) {
        window.dispatchEvent(
          new Event("galaxy:signed-out")
        );
        return;
      }

      host.innerHTML = UI.failure(
        error,
        () => route()
      );
    }

    if (!host.isConnected) return;

    el.focus({ preventScroll: true });

    window.scrollTo(0, 0);
  }

  // ==========================================
  // SIDEBAR
  // ==========================================

  function closeSidebar() {
    const sidebar = document.getElementById("sidebar");
    const scrim = document.getElementById("sidebarScrim");
    const menu = document.getElementById("menuButton");

    if (sidebar) {
      sidebar.classList.remove("open");
    }

    if (scrim) {
      scrim.hidden = true;
    }

    if (menu) {
      menu.setAttribute("aria-expanded", "false");
    }
  }

  // ==========================================
  // DASHBOARD CONTROLS
  // ==========================================

  function setupChrome() {
    const sidebar = document.getElementById("sidebar");
    const scrim = document.getElementById("sidebarScrim");
    const menu = document.getElementById("menuButton");

    if (sidebar && scrim && menu) {
      menu.addEventListener("click", () => {
        const open = !sidebar.classList.contains("open");

        sidebar.classList.toggle("open", open);

        scrim.hidden = !open;

        menu.setAttribute(
          "aria-expanded",
          String(open)
        );
      });

      scrim.addEventListener("click", closeSidebar);
    }

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        closeSidebar();
      }
    });

    // ========================================
    // LOGOUT
    // ========================================

    const logout = document.getElementById("logoutButton");

    if (logout) {
      logout.addEventListener("click", async () => {
        logout.disabled = true;
        logout.textContent = "Signing out…";

        try {
          await GalaxyAdminAPI.logout();

        } catch (error) {
          console.warn(
            "Logout request failed:",
            error.message
          );

        } finally {
          GalaxyAdminAPI.setToken("");
          location.replace("login.html");
        }
      });
    }

    // ========================================
    // GLOBAL SEARCH
    // ========================================

    const form = document.getElementById("globalSearch");
    const input = document.getElementById("globalSearchInput");
    const box = document.getElementById("globalSearchResults");

    if (!form || !input || !box) return;

    const LINKS = {
      user: "users",
      video: "videos",
      report: "moderation",
      admin: "admins",
      business: "businesses"
    };

    const TYPE_LABEL = {
      user: "User",
      video: "Video",
      report: "Report",
      admin: "Administrator",
      business: "Business"
    };

    let searchVersion = 0;

    const run = UI.debounce(async () => {
      const q = input.value.trim();
      const version = ++searchVersion;

      if (q.length < 2) {
        box.hidden = true;
        box.replaceChildren();
        return;
      }

      try {
        const data = await GalaxyAdminAPI.get(
          "/search",
          { q }
        );

        if (version !== searchVersion) return;

        const results = Array.isArray(data?.results)
          ? data.results
          : [];

        box.replaceChildren();

        if (!results.length) {
          const message = document.createElement("p");
          message.className = "search-none";
          message.textContent = `Nothing matches “${q}”.`;
          box.appendChild(message);
        } else {
          results.forEach((result) => {
            const routeName = LINKS[result.type];

            const item = document.createElement("a");
            item.className = "search-hit";

            if (routeName) {
              item.href =
                `#${routeName}/${encodeURIComponent(result.id)}`;
            } else {
              item.setAttribute("aria-disabled", "true");
            }

            const pill = document.createElement("span");
            pill.className = "pill pill-muted";
            pill.textContent =
              TYPE_LABEL[result.type] ||
              result.type ||
              "Result";

            const details = document.createElement("span");

            const heading = document.createElement("strong");
            heading.textContent = result.title || "";

            const description = document.createElement("small");
            description.textContent = result.subtitle || "";

            details.append(heading, description);
            item.append(pill, details);
            box.appendChild(item);
          });
        }

        box.hidden = false;

      } catch (error) {
        if (version !== searchVersion) return;

        box.replaceChildren();

        const message = document.createElement("p");
        message.className = "search-none";
        message.textContent =
          error.message || "Search failed.";

        box.appendChild(message);
        box.hidden = false;
      }
    }, 250);

    input.addEventListener("input", run);

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      run();
    });

    box.addEventListener("click", (event) => {
      if (event.target.closest("a[href]")) {
        box.hidden = true;
        input.value = "";
      }
    });

    document.addEventListener("click", (event) => {
      if (!form.contains(event.target)) {
        box.hidden = true;
      }
    });

    input.addEventListener("keydown", (event) => {
      if (event.key === "ArrowDown") {
        const first = box.querySelector("a[href]");

        if (first) {
          first.focus();
          event.preventDefault();
        }
      }
    });

    box.addEventListener("keydown", (event) => {
      const hits = [
        ...box.querySelectorAll("a[href]")
      ];

      const index = hits.indexOf(document.activeElement);

      if (event.key === "ArrowDown") {
        hits[index + 1]?.focus();
        event.preventDefault();
      }

      if (event.key === "ArrowUp") {
        (hits[index - 1] || input).focus();
        event.preventDefault();
      }

      if (event.key === "Escape") {
        box.hidden = true;
        input.focus();
      }
    });
  }

  // ==========================================
  // SESSION INITIALISATION
  // ==========================================

  async function start() {
    setupChrome();

    window.addEventListener("galaxy:signed-out", () => {
      sessionStorage.setItem(
        "galaxy_admin_next",
        location.hash
      );

      GalaxyAdminAPI.setToken("");

      location.replace("login.html");
    });

    // Check authentication token.
    const token = GalaxyAdminAPI.getToken();

    if (!token) {
      sessionStorage.setItem(
        "galaxy_admin_next",
        location.hash
      );

      location.replace("login.html");
      return;
    }

    // Retrieve authenticated administrator.
    try {
      session = await GalaxyAdminAPI.getSession();

    } catch (error) {
      console.error(
        "Administrator session verification failed:",
        error.message
      );

      document.body.classList.remove("is-loading");

      if (error.status === 401) {
        GalaxyAdminAPI.setToken("");
        location.replace("login.html");
        return;
      }

      const view = document.getElementById("view");

      if (view) {
        view.innerHTML = UI.failure(
          error,
          () => location.reload()
        );
      }

      return;
    }

    // Validate session.
    if (!session?.authenticated || !session?.admin) {
      GalaxyAdminAPI.setToken("");

      location.replace("login.html");
      return;
    }

    const admin = session.admin;

    const displayName =
      admin.displayName ||
      admin.email ||
      "Administrator";

    const roles = Array.isArray(admin.roles)
      ? admin.roles
      : [];

    const adminName = document.getElementById("adminName");
    const adminRole = document.getElementById("adminRole");
    const adminInitials = document.getElementById("adminInitials");

    if (adminName) {
      adminName.textContent = displayName;
    }

    if (adminRole) {
      adminRole.textContent =
        roles.map(roleName).join(", ") || "Administrator";
    }

    if (adminInitials) {
      adminInitials.textContent = displayName
        .split(/\s+/)
        .filter(Boolean)
        .map((word) => word[0])
        .join("")
        .slice(0, 2)
        .toUpperCase();
    }

    document.body.classList.remove("is-loading");

    // Activate dashboard routing.
    window.addEventListener("hashchange", route);

    await route();

    // Load notification badges.
    refreshBadges();

    // Refresh badges every 60 seconds.
    setInterval(refreshBadges, 60000);

    console.info(
      "Galaxy Control Center initialised successfully."
    );
  }

  // ==========================================
  // PUBLIC INTERFACE
  // ==========================================

  return {
    register,
    start,
    can,
    roleName,
    ROLE_NAMES,
    setQuery,
    refreshBadges,

    get session() {
      return session;
    },

    reload: route
  };

})();

// ============================================
// START GALAXY CONTROL CENTER
// ============================================

document.addEventListener(
  "DOMContentLoaded",
  Console.start
);

