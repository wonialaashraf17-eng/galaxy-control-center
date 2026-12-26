
document.addEventListener("DOMContentLoaded", async () => {
  const sidebar = document.getElementById("sidebar");
  const menuButton = document.getElementById("menuButton");
  const logoutButton = document.getElementById("logoutButton");

  // Keep protected dashboard content hidden until verified.
  document.body.style.visibility = "hidden";

  function showError(message) {
    document.body.style.visibility = "visible";
window.dispatchEvent(new Event("galaxy:admin-ready"));

    const content = document.querySelector(".dashboard-content");

    if (content) {
      content.innerHTML = `
        <section class="panel">
          <h2>Dashboard unavailable</h2>
          <p class="empty-state">${message}</p>
          <button onclick="location.reload()">Try again</button>
        </section>
      `;
    }
  }

  // Verify administrator session with Galaxy backend.
  try {
    const session = await GalaxyAdminAPI.getSession();

    if (
      !session.authenticated ||
      !session.isAdmin ||
      session.role !== "super_admin"
    ) {
      window.location.replace("login.html");
      return;
    }

    document.body.style.visibility = "visible";

  } catch (error) {
    if (error.status === 401 || error.status === 403) {
      window.location.replace("login.html");
      return;
    }

    showError("Unable to verify your administrator session. Please try again.");
    return;
  }

  // Load platform statistics.
  async function loadOverview() {
    try {
      const data = await GalaxyAdminAPI.getOverview();

      document.getElementById("totalUsers").textContent =
        Number(data.totalUsers ?? 0).toLocaleString();

      document.getElementById("totalVideos").textContent =
        Number(data.totalVideos ?? 0).toLocaleString();

      document.getElementById("activeUsers").textContent =
        Number(data.activeUsers ?? 0).toLocaleString();

      document.getElementById("totalRevenue").textContent =
        new Intl.NumberFormat("en-UG", {
          style: "currency",
          currency: "UGX",
          maximumFractionDigits: 0
        }).format(Number(data.totalRevenue ?? 0));

    } catch (error) {
      console.error("Overview loading failed:", error);
    }
  }

  await loadOverview();

  // Mobile sidebar.
  if (menuButton && sidebar) {
    menuButton.addEventListener("click", () => {
      sidebar.classList.toggle("open");
    });
  }

  // Close sidebar after selecting a section.
  document.querySelectorAll(".nav-link").forEach(link => {
    link.addEventListener("click", () => {
      sidebar?.classList.remove("open");
    });
  });

  // Secure logout.
  if (logoutButton) {
    logoutButton.addEventListener("click", async () => {
      logoutButton.disabled = true;
      logoutButton.textContent = "Signing out...";

      try {
        await GalaxyAdminAPI.logout();
        window.location.replace("login.html");
      } catch (error) {
        logoutButton.disabled = false;
        logoutButton.textContent = "↪ Sign Out";
        alert("Unable to sign out. Please try again.");
      }
    });
  }

});
