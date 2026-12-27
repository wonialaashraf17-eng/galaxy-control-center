// Accepting an administrator invitation from its one-time link.
document.addEventListener("DOMContentLoaded", async () => {
  const token = new URLSearchParams(location.hash.slice(1)).get("token") || "";
  // Keep the token out of history and screenshots once we've read it.
  history.replaceState(null, "", location.pathname);
  const title = document.getElementById("inviteTitle");
  const intro = document.getElementById("inviteIntro");
  const form = document.getElementById("inviteForm");
  const message = document.getElementById("loginMessage");
  const button = document.getElementById("inviteButton");
  const say = (text, tone = "") => { message.textContent = text; message.dataset.tone = tone; };
  const ROLE = (r) => r.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

  if (!token) {
    title.textContent = "This link is incomplete";
    intro.textContent = "Open the full invitation link you were sent, or ask the administrator for a new one.";
    return;
  }
  try {
    const invite = await GalaxyAdminAPI.getInvitation(token);
    title.textContent = `Welcome, ${invite.displayName}`;
    intro.textContent = `You've been invited as ${invite.roles.map(ROLE).join(", ")}. The link expires ${new Date(invite.expiresAt).toLocaleString()}.`;
    document.getElementById("inviteEmail").value = invite.email;
    form.hidden = false;
    document.getElementById("invitePassword").focus();
  } catch (error) {
    title.textContent = "This invitation can't be used";
    intro.textContent = error.message || "It may have expired or already been used.";
    return;
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const p1 = document.getElementById("invitePassword").value;
    const p2 = document.getElementById("invitePassword2").value;
    if (p1.length < 14) return say("Use at least 14 characters.", "error");
    if (p1 !== p2) return say("The two passwords don't match.", "error");
    button.disabled = true;
    say("Creating your account…");
    try {
      await GalaxyAdminAPI.acceptInvitation(token, p1);
      form.hidden = true;
      title.textContent = "You're all set";
      intro.textContent = "Your administrator account is ready. Sign in with your email and new password. You can turn on two-factor sign-in from My account.";
      say("");
    } catch (error) {
      button.disabled = false;
      say(error.message || "Couldn't create your account.", "error");
    }
  });
});
