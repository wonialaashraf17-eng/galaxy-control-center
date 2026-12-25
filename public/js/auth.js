
const GALAXY_ADMIN_API = "https://galaxy-i262.onrender.com";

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
      const response = await fetch(
        `${GALAXY_ADMIN_API}/api/admin/auth/login`,
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ email, password })
        }
      );

      const result = await response.json();

      if (!response.ok) {
  throw new Error(
    result.error || result.message || "Authentication failed."
  );
}

      if (result.requiresTwoFactor) {
        message.textContent = "Two-factor verification required.";
        return;
      }

      if (!result.authenticated || !result.isAdmin) {
        throw new Error("Administrator access was not confirmed.");
      }

      window.location.href = "dashboard.html";

    } catch (error) {
      message.textContent = error.message;
    } finally {
      button.disabled = false;
      button.textContent = "Sign In →";
    }
  });
});
