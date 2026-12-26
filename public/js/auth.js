

document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("adminLoginForm");
  const message = document.getElementById("loginMessage");
  const button = document.getElementById("loginButton");

  if (!form) return;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;

    message.textContent = "Connecting securely...";
    button.disabled = true;
    button.textContent = "Signing in...";

    try {
      const result = await GalaxyAdminAPI.login(email, password);

      if (result.requiresTwoFactor) {
        message.textContent = "Two-factor verification required.";
        return;
      }

      if (!result.authenticated || !result.isAdmin) {
        throw new Error("Administrator access was not confirmed.");
      }

      GalaxyAdminAPI.setToken(result.token || "");
      window.location.href = "dashboard.html";

    } catch (error) {
      if (error.status === 429) {
        message.textContent = "Too many attempts. Wait 15 minutes, then try again.";
      } else if (error instanceof TypeError) {
        message.textContent = "Can't reach Galaxy. Check your connection — the server may be waking up, so try again in 30 seconds.";
      } else {
        message.textContent = error.message || "Authentication failed.";
      }
    } finally {
      button.disabled = false;
      button.textContent = "Sign In →";
    }
  });
});
