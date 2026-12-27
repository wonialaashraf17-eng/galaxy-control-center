
/* =========================================
   GALAXY ACTIVE USERS MANAGEMENT
   Desktop table + mobile cards
========================================= */

document.addEventListener("DOMContentLoaded", async () => {
  "use strict";

  const API = window.GalaxyAdminAPI;

  const $ = id => document.getElementById(id);

  const table = $("activeUsersTable");
  const cards = $("activeUsersCards");
  const message = $("usersMessage");
  const searchInput = $("userSearch");

  const countElement = $("activeUsersCount");
  const currentPageElement = $("currentPage");
  const pageInformation = $("pageInformation");

  const previousButton = $("previousPage");
  const nextButton = $("nextPage");
  const paginationLabel = $("paginationLabel");

  const refreshButton = $("refreshUsers");
  const menuButton = $("menuButton");
  const sidebar = $("sidebar");
  const logoutButton = $("logoutButton");

  const required = [
    table, cards, message, searchInput,
    countElement, currentPageElement, pageInformation,
    previousButton, nextButton, paginationLabel, refreshButton
  ];

  const missingElements = [
  ["activeUsersTable", table],
  ["activeUsersCards", cards],
  ["usersMessage", message],
  ["userSearch", searchInput],
  ["activeUsersCount", countElement],
  ["currentPage", currentPageElement],
  ["pageInformation", pageInformation],
  ["previousPage", previousButton],
  ["nextPage", nextButton],
  ["paginationLabel", paginationLabel],
  ["refreshUsers", refreshButton]
].filter(([, element]) => !element).map(([id]) => id);

if (!API || missingElements.length) {
  const errors = [];

  if (!API) errors.push("GalaxyAdminAPI script is missing.");
  if (missingElements.length) {
    errors.push("Missing HTML IDs: " + missingElements.join(", "));
  }

  console.error(errors.join(" "));
  if (message) message.textContent = errors.join(" ");
  return;
}
    console.error("Active Users: Missing API or required HTML elements.");
    if (message) message.textContent = "Page setup error. Check the HTML element IDs and API script.";
    return;
  }

  const state = {
    page: 1,
    limit: 20,
    totalPages: 1,
    search: "",
    loading: false
  };

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);
  }

  function formatDate(value) {
    if (!value) return "Unknown";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "Unknown";

    return date.toLocaleDateString("en-UG", {
      day: "numeric",
      month: "short",
      year: "numeric"
    });
  }

  function showMessage(text, isError = false) {
    message.textContent = text;
    message.style.color = isError ? "#ff8585" : "";
  }

  function showLoading() {
    table.innerHTML = '<tr><td colspan="6">Loading records...</td></tr>';
    cards.innerHTML = '<div class="users-empty">Loading active accounts...</div>';
  }

  function renderUsers(users) {
    if (!users.length) {
      table.innerHTML = '<tr><td colspan="6">No active users found.</td></tr>';
      cards.innerHTML = '<div class="users-empty">No active users found.</div>';
      return;
    }

    table.innerHTML = users.map(user => `
      <tr>
        <td><span class="user-name">${escapeHTML(user.display_name)}</span></td>
        <td>${escapeHTML(user.email)}</td>
        <td>@${escapeHTML(user.username)}</td>
        <td>${escapeHTML(formatDate(user.created_at))}</td>
        <td><span class="user-status">Active</span></td>
        <td>
          <button class="view-user-button" data-user-id="${escapeHTML(user.id)}">
            View
          </button>
        </td>
      </tr>
    `).join("");

    cards.innerHTML = users.map(user => `
      <article class="user-mobile-card">
        <div class="user-card-header">
          <div class="user-card-avatar">
            ${escapeHTML(
              String(user.display_name || user.username || "U")
                .trim().charAt(0).toUpperCase()
            )}
          </div>

          <div class="user-card-identity">
            <strong>${escapeHTML(user.display_name || "Unknown User")}</strong>
            <span>@${escapeHTML(user.username || "unknown")}</span>
          </div>

          <span class="user-status">Active</span>
        </div>

        <div class="user-card-details">
          <div>
            <small>Email</small>
            <span>${escapeHTML(user.email || "Not provided")}</span>
          </div>

          <div>
            <small>Registered</small>
            <span>${escapeHTML(formatDate(user.created_at))}</span>
          </div>
        </div>

        <button class="view-user-button user-card-view"
                data-user-id="${escapeHTML(user.id)}">
          View Account Details →
        </button>
      </article>
    `).join("");
  }

  async function loadUsers() {
    if (state.loading) return;

    state.loading = true;
    refreshButton.disabled = true;

    showMessage("Loading active users...");
    showLoading();

    try {
      const params = new URLSearchParams({
        status: "active",
        page: String(state.page),
        limit: String(state.limit),
        q: state.search
      });

      const data = await Promise.race([
        API.request(`/api/admin/users?${params.toString()}`),
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error("Request timed out after 15 seconds.")), 15000)
        )
      ]);

      console.log("ACTIVE USERS RESPONSE:", data);

      if (!data || !Array.isArray(data.users)) {
        throw new Error("Invalid users response from Galaxy API.");
      }

      const users = data.users;
      const pagination = data.pagination || {};

      state.totalPages = Math.max(1, Number(pagination.totalPages) || 1);

      countElement.textContent = Number(pagination.total ?? users.length).toLocaleString();
      currentPageElement.textContent = state.page;
      pageInformation.textContent = `${users.length} records on this page`;
      paginationLabel.textContent = `Page ${state.page} of ${state.totalPages}`;

      previousButton.disabled = state.page <= 1;
      nextButton.disabled = state.page >= state.totalPages;

      renderUsers(users);

      showMessage(`Successfully loaded ${pagination.total ?? users.length} matching active accounts.`);

    } catch (error) {
      console.error("Active users loading failed:", error);

      if (error.status === 401) {
        window.location.replace("login.html");
        return;
      }

      showMessage(error.message || "Unable to load active users.", true);

      table.innerHTML = '<tr><td colspan="6">Unable to retrieve user records.</td></tr>';
      cards.innerHTML = '<div class="users-empty">Unable to retrieve user records.</div>';

    } finally {
      state.loading = false;
      refreshButton.disabled = false;
    }
  }

  async function viewUser(userId) {
    try {
      const data = await API.request(
        `/api/admin/users/${encodeURIComponent(userId)}`
      );

      if (!data.success || !data.user) {
        throw new Error("User details unavailable.");
      }

      const user = data.user;

      alert(
        `GALAXY USER DETAILS\n\n` +
        `Name: ${user.display_name}\n` +
        `Username: @${user.username}\n` +
        `Email: ${user.email}\n` +
        `Status: ${user.is_active ? "Active" : "Suspended"}\n` +
        `Registered: ${formatDate(user.created_at)}\n` +
        `Total Videos: ${user.total_videos ?? 0}\n` +
        `Likes Received: ${user.total_likes_received ?? 0}\n\n` +
        `User ID: ${user.id}`
      );

    } catch (error) {
      console.error("User details error:", error);
      alert(error.message || "Could not load user details.");
    }
  }

  // Verify administrator session.
  try {
    const session = await API.getSession();

    if (!session.authenticated || !session.isAdmin || session.role !== "super_admin") {
      window.location.replace("login.html");
      return;
    }
  } catch (error) {
    console.error("Admin session verification failed:", error);
    window.location.replace("login.html");
    return;
  }

  let searchTimer;

  searchInput.addEventListener("input", () => {
    clearTimeout(searchTimer);

    searchTimer = setTimeout(() => {
      state.search = searchInput.value.trim();
      state.page = 1;
      loadUsers();
    }, 350);
  });

  refreshButton.addEventListener("click", loadUsers);

  previousButton.addEventListener("click", () => {
    if (state.page > 1) {
      state.page--;
      loadUsers();
    }
  });

  nextButton.addEventListener("click", () => {
    if (state.page < state.totalPages) {
      state.page++;
      loadUsers();
    }
  });

  function handleUserView(event) {
    const button = event.target.closest(".view-user-button");
    if (button) viewUser(button.dataset.userId);
  }

  table.addEventListener("click", handleUserView);
  cards.addEventListener("click", handleUserView);

  if (menuButton && sidebar) {
    menuButton.addEventListener("click", () => {
      sidebar.classList.toggle("open");
    });
  }

  if (logoutButton) {
    logoutButton.addEventListener("click", async () => {
      logoutButton.disabled = true;
      logoutButton.textContent = "Signing out...";

      try {
        await API.logout();
        window.location.replace("login.html");
      } catch (error) {
        logoutButton.disabled = false;
        logoutButton.textContent = "↪ Sign Out";
        alert("Unable to sign out. Please try again.");
      }
    });
  }

  await loadUsers();
});
