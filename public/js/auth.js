// Sign-in page: password, then (if switched on) a two-factor code.
document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("adminLoginForm");
  const twoFactorForm = document.getElementById("twoFactorForm");
  const message = document.getElementById("loginMessage");
  const button = document.getElementById("loginButton");
  if (!form) return;

  let challenge = "";
  let useRecovery = false;

  // Already signed in in this tab? Go straight in.
  if (GalaxyAdminAPI.getToken()) {
    GalaxyAdminAPI.getSession().then((session) => {
      if (session.authenticated) window.location.replace("dashboard.html");
    }).catch(() => {});
  }

  const say = (text, tone = "") => {
    message.textContent = text;
    message.dataset.tone = tone;
  };

  function finish(result) {
    if (!result.token) throw new Error("Administrator access was not confirmed.");
    GalaxyAdminAPI.setToken(result.token);
    const next = sessionStorage.getItem("galaxy_admin_next") || "";
    sessionStorage.removeItem("galaxy_admin_next");
    window.location.href = `dashboard.html${next.startsWith("#") ? next : ""}`;
  }

  function showError(error) {
    if (error.status === 429) say("Too many attempts. Wait 15 minutes, then try again.", "error");
    else say(error.message || "Sign-in failed.", "error");
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;
    say("Connecting securely…");
    button.disabled = true;
    button.textContent = "Signing in…";
    try {
      const result = await GalaxyAdminAPI.login(email, password);
      if (result.requiresTwoFactor) {
        challenge = result.challenge;
        form.hidden = true;
        twoFactorForm.hidden = false;
        say("");
        document.getElementById("twoFactorCode").focus();
        return;
      }
      finish(result);
    } catch (error) {
      showError(error);
    } finally {
      button.disabled = false;
      button.textContent = "Sign In →";
    }
  });

  const codeInput = document.getElementById("twoFactorCode");
  const codeLabel = document.getElementById("twoFactorLabel");
  const toggle = document.getElementById("useRecoveryCode");
  toggle.addEventListener("click", () => {
    useRecovery = !useRecovery;
    codeInput.value = "";
    codeLabel.textContent = useRecovery ? "Recovery code" : "6-digit code from your authenticator app";
    codeInput.placeholder = useRecovery ? "XXXXX-XXXXX" : "123456";
    codeInput.inputMode = useRecovery ? "text" : "numeric";
    codeInput.autocomplete = useRecovery ? "off" : "one-time-code";
    codeInput.maxLength = useRecovery ? 11 : 6;
    toggle.textContent = useRecovery ? "Use authenticator code instead" : "Use a recovery code instead";
    codeInput.focus();
  });
  document.getElementById("twoFactorBack").addEventListener("click", () => {
    twoFactorForm.hidden = true;
    form.hidden = false;
    challenge = "";
    say("");
  });

  twoFactorForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const verifyButton = document.getElementById("twoFactorButton");
    verifyButton.disabled = true;
    say("Checking code…");
    try {
      const value = codeInput.value.trim();
      finish(await GalaxyAdminAPI.verifyTwoFactor(challenge, useRecovery ? { recoveryCode: value } : { code: value }));
    } catch (error) {
      if (error.data?.restart) {
        twoFactorForm.hidden = true;
        form.hidden = false;
        say("That sign-in step expired. Enter your password again.", "error");
      } else {
        showError(error);
        codeInput.select();
      }
    } finally {
      verifyButton.disabled = false;
    }
  });
});
