// Administrators & roles, Security & audit, Platform settings, My account.
(() => {
  const { esc, num, date, dateTime, ago, pill, words } = UI;
  const api = GalaxyAdminAPI;
  const roleName = (r) => Console.roleName(r);
  const tabs = (current, list, base) => `<nav class="tabs" aria-label="Sections">${list.map(([key, label]) =>
    `<a href="#${base}${key ? `?tab=${key}` : ""}" class="${key === current ? "active" : ""}" ${key === current ? 'aria-current="page"' : ""}>${label}</a>`).join("")}</nav>`;
  const device = (ua) => {
    const s = String(ua || "");
    const browser = /Edg\//.test(s) ? "Edge" : /Chrome\//.test(s) ? "Chrome" : /Firefox\//.test(s) ? "Firefox" : /Safari\//.test(s) ? "Safari" : s ? "Browser" : "Unknown";
    const os = /iPhone|iPad/.test(s) ? "iOS" : /Android/.test(s) ? "Android" : /Windows/.test(s) ? "Windows" : /Mac OS/.test(s) ? "macOS" : /Linux/.test(s) ? "Linux" : "";
    return os ? `${browser} on ${os}` : browser;
  };
  const roleOptions = (roles, chosen = []) => roles.map((r) => ({
    value: r.name, label: roleName(r.name), hint: r.description || "",
    disabled: r.name === "super_admin" && !Console.session.admin.roles.includes("super_admin")
      || (!Console.session.admin.roles.includes("super_admin") && r.permissions.some((p) => !Console.can(p)))
  })).map((o) => ({ ...o, checked: chosen.includes(o.value) }));
  let copyBound = false;
  const inviteUrl = (token) => new URL(`invite.html#token=${token}`, location.href).href;

  // ---------- Administrators ----------
  async function renderAdmins(el, ctx) {
    if (ctx.id) return renderAdmin(el, ctx);
    const tab = ctx.query.tab || "";
    const [adminsRes, invitesRes, rolesRes] = await Promise.all([api.get("/administrators"), api.get("/administrators/invitations"), api.get("/roles")]);
    const roles = rolesRes.roles;
    let body = "";
    if (tab === "roles") {
      body = `<div class="role-grid">${roles.map((r) => `<section class="panel">
        <div class="row-between"><h2>${esc(roleName(r.name))}</h2><span class="muted">${num(r.active_members)} active</span></div>
        <p class="muted">${esc(r.description || "")}</p>
        <details><summary>${r.permissions.length} permissions</summary><ul class="perm-list">${r.permissions.map((p) => `<li><code>${esc(p)}</code></li>`).join("")}</ul></details>
      </section>`).join("")}</div>`;
    } else if (tab === "invitations") {
      body = invitesRes.invitations.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Invited</th><th>Roles</th><th>Invited by</th><th>Expires</th><th></th></tr></thead>
        <tbody>${invitesRes.invitations.map((i) => `<tr><td><strong>${esc(i.display_name)}</strong><small>${esc(i.email)}</small></td>
          <td>${i.role_names.map((r) => `<span class="chip">${esc(roleName(r))}</span>`).join(" ")}</td>
          <td>${esc(i.invited_by_name || "—")}</td><td>${dateTime(i.expires_at)}</td>
          <td>${ctx.can("admins.invite") ? `<button class="btn btn-ghost btn-sm" data-revoke-invite="${i.id}" type="button">Cancel invitation</button>` : ""}</td></tr>`).join("")}</tbody></table></div>`
        : UI.empty("No pending invitations");
    } else {
      body = `<div class="table-wrap"><table class="table"><thead><tr><th>Administrator</th><th>Roles</th><th>Two-factor</th><th>Status</th><th>Last sign-in</th><th></th></tr></thead>
        <tbody>${adminsRes.administrators.map((a) => `<tr data-href="#admins/${a.id}" tabindex="0">
          <td><strong>${esc(a.display_name)}${a.id === Console.session.admin.id ? ' <span class="muted">(you)</span>' : ""}</strong><small>${esc(a.email)}</small></td>
          <td>${a.roles.map((r) => `<span class="chip">${esc(roleName(r))}</span>`).join(" ") || '<span class="muted">No roles</span>'}</td>
          <td>${a.two_factor_enabled ? pill("active", "On") : pill("closed", "Off")}</td>
          <td>${a.is_active ? pill("active", "Active") : pill("suspended", "Suspended")}</td>
          <td>${ago(a.last_login_at)}</td>
          <td>${ctx.can("admins.delete") && a.id !== ctx.session.admin.id ? `<button class="btn btn-danger btn-sm" data-delete-admin="${esc(a.id)}" type="button">Delete</button>` : ""}</td></tr>`).join("")}</tbody></table></div>`;
    }
    el.innerHTML = `<div class="toolbar">${tabs(tab, [["", `Administrators (${adminsRes.administrators.length})`], ["invitations", `Invitations (${invitesRes.invitations.length})`], ["roles", "Roles & permissions"]], "admins")}
        ${ctx.can("admins.invite") ? '<button class="btn btn-primary" id="invite" type="button">Invite administrator</button>' : ""}</div>${body}`;
    GalaxyUsersView.bindRows(el);
    el.querySelectorAll("[data-delete-admin]").forEach((b) => b.addEventListener("click", async (event) => {
      event.stopPropagation();
      const target = adminsRes.administrators.find((a) => a.id === b.dataset.deleteAdmin);
      if (!target) return;
      await deleteAdministrator(target);
    }));
    el.querySelectorAll("[data-revoke-invite]").forEach((b) => b.addEventListener("click", async () => {
      await UI.act(api.send("DELETE", `/administrators/invitations/${b.dataset.revokeInvite}`), "Invitation cancelled").catch(() => {});
      Console.reload();
    }));
    el.querySelector("#invite")?.addEventListener("click", async () => {
      const result = await UI.dialog({
        title: "Invite an administrator", wide: true,
        body: '<p class="muted">You get a one-time link to send them. It works for 72 hours. You can only give roles whose permissions you hold yourself.</p>',
        fields: [
          { name: "display_name", label: "Name", required: true, maxLength: 100 },
          { name: "email", label: "Email", type: "email", required: true, autocomplete: "off" },
          { name: "roles", label: "Roles", type: "checkboxes", options: roleOptions(roles), required: true }
        ],
        confirm: "Create invitation",
        onSubmit: (f) => api.send("POST", "/administrators/invitations", f)
      });
      if (!result) return;
      await showInviteLink(result);
      Console.setQuery({ tab: "invitations" });
      Console.reload();
    });
  }

  async function deleteAdministrator(a, onDeleted) {
    const result = await UI.dialog({
      title: `Permanently delete ${a.display_name}?`,
      body: `<p>This permanently removes <strong>${esc(a.email)}</strong> and revokes all of their active sessions. This cannot be undone.</p><p class="muted">Enter a reason for the audit log before confirming.</p>`,
      fields: [UI.reasonField()],
      confirm: "Delete administrator",
      tone: "danger",
      onSubmit: (f) => api.send("DELETE", `/administrators/${a.id}`, f)
    });
    if (!result) return;
    UI.toast("Administrator deleted");
    if (onDeleted) onDeleted();
    else Console.reload();
  }

  async function showInviteLink(result) {
    const url = inviteUrl(result.inviteToken);
    const p = UI.dialog({
      title: "Invitation ready", confirm: "",
      body: `<p>Send this link to <strong>${esc(result.invitation.email)}</strong> privately. It's shown only once and expires ${dateTime(result.invitation.expiresAt)}.</p>
        <div class="copy-row"><input id="inviteLink" readonly value="${esc(url)}" aria-label="Invitation link"><button class="btn btn-primary" type="button" id="copyInvite">Copy</button></div>`
    });
    document.getElementById("copyInvite").addEventListener("click", async () => {
      const input = document.getElementById("inviteLink");
      try { await navigator.clipboard.writeText(input.value); UI.toast("Link copied"); } catch { input.select(); document.execCommand("copy"); UI.toast("Link copied"); }
    });
    await p;
  }

  async function renderAdmin(el, { id, can, session }) {
    const [data, rolesRes] = await Promise.all([api.get(`/administrators/${id}`), api.get("/roles")]);
    const a = data.administrator;
    const isSuper = session.admin.roles.includes("super_admin");
    document.getElementById("viewTitle").textContent = a.display_name;
    const blocked = data.manageProblem;
    const btns = [];
    if (!blocked && can("admins.roles.manage")) btns.push('<button class="btn btn-ghost" data-a="roles" type="button">Change roles</button>');
    if (!blocked && can("admins.manage")) btns.push(a.is_active ? '<button class="btn btn-danger" data-a="suspend" type="button">Suspend</button>' : '<button class="btn btn-primary" data-a="activate" type="button">Reactivate</button>');
    if (a.id !== session.admin.id && can("security.investigate") && a.active_sessions && (isSuper || !a.roles.includes("super_admin"))) btns.push('<button class="btn btn-ghost" data-a="signout" type="button">Sign out everywhere</button>');
    if (isSuper && a.id !== session.admin.id && a.two_factor_enabled) btns.push('<button class="btn btn-ghost" data-a="reset2fa" type="button">Reset two-factor</button>');
    if (!blocked && a.id !== session.admin.id && can("admins.delete")) btns.push('<button class="btn btn-danger" data-a="delete" type="button">Delete administrator</button>');

    el.innerHTML = `<a class="back" href="#admins">← Administrators</a>
      <section class="panel profile-head">
        <div><h2>${esc(a.display_name)}</h2><p>${esc(a.email)}</p>
          <p class="muted">Added ${date(a.created_at)} · last sign-in ${ago(a.last_login_at)} · ${num(a.active_sessions)} active session${a.active_sessions === 1 ? "" : "s"}</p>
          <p>${a.roles.map((r) => `<span class="chip">${esc(roleName(r))}</span>`).join(" ")}</p></div>
        <div class="profile-status">${a.is_active ? pill("active", "Active") : pill("suspended", "Suspended")} ${a.two_factor_enabled ? pill("active", "Two-factor on") : pill("closed", "Two-factor off")}
          ${a.suspended_reason && !a.is_active ? `<small>${esc(a.suspended_reason)}</small>` : ""}</div>
        ${btns.length ? `<div class="actions">${btns.join("")}</div>` : ""}
        ${blocked && a.id !== session.admin.id ? `<p class="footnote">${esc(blocked)}</p>` : ""}
      </section>
      <div class="panel-grid">
        <section class="panel"><h2>Active sessions</h2>${data.sessions.length ? `<ul class="feed">${data.sessions.map((s) => `<li>
          <strong>${esc(device(s.user_agent))}</strong><span>${esc(s.ip_address || "Unknown IP")}</span>
          <small>Signed in ${dateTime(s.created_at)} · last seen ${ago(s.last_seen_at)}</small></li>`).join("")}</ul>` : UI.empty("Not signed in anywhere")}</section>
        <section class="panel"><h2>Recent activity</h2>${data.activity.length ? `<ul class="feed">${data.activity.map((l) => `<li>
          <strong>${esc(words(l.action))} ${l.outcome !== "success" ? pill(l.outcome === "denied" ? "suspended" : "escalated", words(l.outcome)) : ""}</strong>
          ${l.reason ? `<span>${esc(l.reason)}</span>` : ""}<small>${l.target_type ? `${esc(l.target_type)} ${UI.short(l.target_id)} · ` : ""}${dateTime(l.created_at)}</small></li>`).join("")}</ul>` : UI.empty("No activity yet")}</section>
        <section class="panel"><h2>Permissions (${a.permissions.length})</h2><ul class="perm-list">${a.permissions.map((p) => `<li><code>${esc(p)}</code></li>`).join("")}</ul></section>
      </div>`;

    const go = (msg) => { UI.toast(msg); Console.reload(); };
    const handlers = {
      async roles() {
        const r = await UI.dialog({
          title: `Roles for ${a.display_name}`, wide: true,
          body: '<p class="muted">Changing roles signs them out everywhere so the new access applies at once.</p>',
          fields: [{ name: "roles", label: "Roles", type: "checkboxes", options: roleOptions(rolesRes.roles), value: a.roles, required: true }, UI.reasonField()],
          confirm: "Save roles",
          onSubmit: (f) => api.send("PUT", `/administrators/${a.id}/roles`, f)
        });
        if (r) go("Roles updated");
      },
      async suspend() {
        const r = await UI.dialog({ title: `Suspend ${a.display_name}`, body: '<p class="muted">They are signed out at once and can\'t sign in until reactivated.</p>',
          fields: [UI.reasonField()], confirm: "Suspend", tone: "danger", onSubmit: (f) => api.send("POST", `/administrators/${a.id}/suspend`, f) });
        if (r) go("Administrator suspended");
      },
      async activate() {
        const r = await UI.dialog({ title: `Reactivate ${a.display_name}`, fields: [UI.reasonField()], confirm: "Reactivate",
          onSubmit: (f) => api.send("POST", `/administrators/${a.id}/activate`, f) });
        if (r) go("Administrator reactivated");
      },
      async signout() {
        const r = await UI.dialog({ title: `Sign ${a.display_name} out everywhere`, fields: [UI.reasonField()], confirm: "Sign out", tone: "warn",
          onSubmit: (f) => api.send("POST", `/administrators/${a.id}/sessions/revoke`, f) });
        if (r) go(`Signed out of ${r.revoked} session${r.revoked === 1 ? "" : "s"}`);
      },
      async delete() {
        await deleteAdministrator(a, () => { location.hash = "#admins"; });
      },
      async reset2fa() {
        const r = await UI.dialog({ title: "Reset two-factor sign-in",
          body: `<p class="muted">Use this when ${esc(a.display_name)} lost their authenticator and recovery codes. They sign in with just their password until they set it up again.</p>`,
          fields: [UI.reasonField()], confirm: "Reset two-factor", tone: "danger",
          onSubmit: (f) => api.send("POST", `/administrators/${a.id}/2fa/reset`, f) });
        if (r) go("Two-factor sign-in reset");
      }
    };
    el.querySelectorAll("[data-a]").forEach((b) => b.addEventListener("click", () => handlers[b.dataset.a]()));
  }

  // ---------- Security & audit ----------
  const LOGIN_OUTCOME = { success: "Signed in", bad_password: "Wrong password", locked: "Locked out", two_factor_failed: "Wrong two-factor code", password_ok_2fa_pending: "Password OK, awaiting code", suspended: "Suspended account", unknown_email: "Unknown email" };


  async function renderAdminActivity(el, ctx, head) {
    const days = [7, 30, 90].includes(Number(ctx.query.days)) ? Number(ctx.query.days) : 30;
    const data = await api.get("/security/activity-monitoring", { days });
    const summary = data.summary || {};
    const daily = data.daily || [];
    const administrators = data.administrators || [];
    const actions = data.actions || [];
    const peak = Math.max(1, ...daily.map((item) => Number(item.total) || 0));
    el.innerHTML = `${head}
      <div class="toolbar filters">
        <label class="inline">Reporting period
          <select id="adminActivityDays" aria-label="Activity reporting period">
            ${[7, 30, 90].map((n) => `<option value="${n}" ${n === days ? "selected" : ""}>${n} days</option>`).join("")}
          </select>
        </label>
        <span class="muted">Based on recorded administrator audit events</span>
      </div>
      <div class="stats-grid">
        <article class="stat-card"><span>Total administrative actions</span><h3>${num(summary.total_actions)}</h3><small>Last ${days} days</small></article>
        <article class="stat-card"><span>Active administrators</span><h3>${num(summary.active_administrators)}</h3><small>With recorded activity</small></article>
        <article class="stat-card"><span>Denied actions</span><h3>${num(summary.denied_actions)}</h3><small>Permission or policy denials</small></article>
        <article class="stat-card"><span>Failed actions</span><h3>${num(summary.failed_actions)}</h3><small>Recorded unsuccessful operations</small></article>
      </div>
      <section class="panel">
        <h2>Daily administrator activity</h2>
        <div class="table-wrap"><table class="table"><thead><tr><th>Date</th><th>Activity</th><th>Actions</th><th>Denied</th><th>Failed</th></tr></thead>
          <tbody>${daily.slice().reverse().map((item) => {
            const count = Number(item.total) || 0;
            const width = Math.max(count ? 2 : 0, Math.round(count / peak * 100));
            return `<tr><td>${date(item.date)}</td><td><div style="height:8px;min-width:100px;background:var(--border, #343445);border-radius:8px;overflow:hidden"><span style="display:block;height:100%;width:${width}%;background:var(--accent, #a78bfa);border-radius:8px"></span></div></td><td>${num(count)}</td><td>${num(item.denied)}</td><td>${num(item.failed)}</td></tr>`;
          }).join("")}</tbody></table></div>
      </section>
      <section class="panel">
        <h2>Most active administrators</h2>
        ${administrators.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Administrator</th><th>Actions</th><th>Denied</th><th>Last activity</th></tr></thead><tbody>
          ${administrators.map((item) => `<tr><td><strong>${esc(item.display_name || "Former administrator")}</strong><small>${esc(item.email || "Account no longer active")}</small></td><td>${num(item.actions)}</td><td>${num(item.denied)}</td><td>${item.last_action ? ago(item.last_action) : "—"}</td></tr>`).join("")}
        </tbody></table></div>` : UI.empty("No administrator activity recorded in this period.")}
      </section>
      <section class="panel">
        <h2>Most common administrative actions</h2>
        ${actions.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Action</th><th>Occurrences</th><th>Unsuccessful</th><th>Last recorded</th></tr></thead><tbody>
          ${actions.map((item) => `<tr><td><code>${esc(item.action)}</code></td><td>${num(item.total)}</td><td>${num(item.unsuccessful)}</td><td>${item.last_seen ? ago(item.last_seen) : "—"}</td></tr>`).join("")}
        </tbody></table></div>` : UI.empty("No action types recorded in this period.")}
      </section>
      <p class="footnote">This report summarizes events already written to Galaxy's administrator audit log. It does not infer activity that was never recorded, and it does not expose administrator IP addresses.</p>`;
    el.querySelector("#adminActivityDays").addEventListener("change", (event) => {
      Console.setQuery({ tab: "activity", days: event.target.value, page: "" });
      Console.reload();
    });
  }

  async function renderSecurity(el, ctx) {
    const tab = ctx.query.tab || "";
    const head = tabs(tab, [["", "Overview"], ["activity", "Activity monitoring"], ["sessions", "Sessions"], ["logins", "Sign-in history"], ["audit", "Audit log"]], "security");
    if (tab === "activity") return renderAdminActivity(el, ctx, head);
    if (tab === "sessions") {
      const data = await api.get("/security/sessions");
      el.innerHTML = `${head}${data.sessions.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Administrator</th><th>Device</th><th>IP address</th><th>Signed in</th><th>Last seen</th><th></th></tr></thead>
        <tbody>${data.sessions.map((s) => `<tr><td><strong>${esc(s.display_name)}</strong><small>${esc(s.email)}</small></td><td>${esc(device(s.user_agent))}</td>
          <td><code>${esc(s.ip_address || "—")}</code></td><td>${dateTime(s.created_at)}</td><td>${ago(s.last_seen_at)}</td>
          <td>${s.is_current ? '<span class="muted">This session</span>' : ctx.can("security.investigate") ? `<button class="btn btn-ghost btn-sm" data-end="${s.id}" type="button">End session</button>` : ""}</td></tr>`).join("")}</tbody></table></div>` : UI.empty("No active sessions")}`;
      el.querySelectorAll("[data-end]").forEach((b) => b.addEventListener("click", async () => {
        const r = await UI.dialog({ title: "End this session", fields: [UI.reasonField()], confirm: "End session", tone: "warn",
          onSubmit: (f) => api.send("POST", `/security/sessions/${b.dataset.end}/revoke`, f) });
        if (r) { UI.toast("Session ended"); Console.reload(); }
      }));
      return;
    }
    if (tab === "logins") {
      const page = Number(ctx.query.page) || 1;
      const outcome = ctx.query.outcome || "";
      const data = await api.get("/security/login-events", { page, outcome, limit: 50 });
      el.innerHTML = `${head}<div class="toolbar filters"><select id="outcome" aria-label="Outcome"><option value="">All sign-in attempts</option>
        ${Object.entries(LOGIN_OUTCOME).map(([k, l]) => `<option value="${k}" ${k === outcome ? "selected" : ""}>${l}</option>`).join("")}</select></div>
        ${data.events.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>When</th><th>Email</th><th>Result</th><th>IP address</th><th>Device</th></tr></thead>
        <tbody>${data.events.map((e) => `<tr><td>${dateTime(e.created_at)}</td><td>${esc(e.email || "—")}</td>
          <td>${pill(e.outcome === "success" ? "active" : e.outcome === "locked" ? "suspended" : "escalated", LOGIN_OUTCOME[e.outcome] || words(e.outcome))}</td>
          <td><code>${esc(e.ip_address || "—")}</code></td><td>${esc(device(e.user_agent))}</td></tr>`).join("")}</tbody></table></div>
          ${UI.pagination(data.pagination, (p) => { Console.setQuery({ tab: "logins", outcome, page: p }); Console.reload(); })}` : UI.empty("No sign-in attempts recorded")}`;
      el.querySelector("#outcome").addEventListener("change", (e) => { Console.setQuery({ tab: "logins", outcome: e.target.value }); Console.reload(); });
      return;
    }
    if (tab === "audit") return renderAudit(el, ctx, head);

    const d = await api.get("/security/overview");
    el.innerHTML = `${head}
      <div class="stats-grid">
        <article class="stat-card"><span>Failed sign-ins · 24h</span><h3>${num(d.logins.failed_24h)}</h3><small>${num(d.logins.lockouts_24h)} lockouts · ${num(d.logins.failing_ips_24h)} IP addresses</small></article>
        <article class="stat-card"><span>Successful sign-ins · 24h</span><h3>${num(d.logins.successful_24h)}</h3></article>
        <a class="stat-card" href="#security?tab=sessions"><span>Active admin sessions</span><h3>${num(d.sessions.active)}</h3><small>${num(d.sessions.multi_ip)} from admins on several IPs</small></a>
        <article class="stat-card"><span>Two-factor adoption</span><h3>${num(d.twoFactor.on)} / ${num(d.twoFactor.total)}</h3><small>active administrators with it on</small></article>
      </div>
      <div class="mini-grid">
        <a class="mini" href="#security?tab=audit"><span>Privileged changes · 7 days</span><strong>${num(d.privilegedChanges7d)}</strong></a>
        <a class="mini" href="#security?tab=audit&outcome=denied"><span>Denied actions · 7 days</span><strong>${num(d.deniedActions7d)}</strong></a>
      </div>
      <section class="panel"><h2>Recent failed or blocked sign-ins</h2>${d.recentFailures.length ? `<ul class="feed">${d.recentFailures.map((e) => `<li>
        <strong>${esc(LOGIN_OUTCOME[e.outcome] || words(e.outcome))}</strong><span>${esc(e.email || "—")} · <code>${esc(e.ip_address || "—")}</code> · ${esc(device(e.user_agent))}</span>
        <small>${dateTime(e.created_at)}</small></li>`).join("")}</ul>` : UI.empty("No failed sign-ins")}</section>`;
  }

  async function renderAudit(el, ctx, head) {
    const q = { action: ctx.query.action || "", outcome: ctx.query.outcome || "", from: ctx.query.from || "", to: ctx.query.to || "", target: ctx.query.target || "", page: Number(ctx.query.page) || 1 };
    const data = await api.get("/security/audit-logs", { ...q, limit: 50 });
    el.innerHTML = `${head}
      <form class="toolbar filters" id="auditFilters">
        <input type="search" name="action" value="${esc(q.action)}" placeholder="Action starts with… e.g. user." aria-label="Action">
        <input type="search" name="target" value="${esc(q.target)}" placeholder="Target ID" aria-label="Target ID">
        <select name="outcome" aria-label="Outcome">${[["", "Any outcome"], ["success", "Success"], ["denied", "Denied"], ["failed", "Failed"]].map(([v, l]) => `<option value="${v}" ${v === q.outcome ? "selected" : ""}>${l}</option>`).join("")}</select>
        <label class="inline">From <input type="date" name="from" value="${esc(q.from)}"></label>
        <label class="inline">To <input type="date" name="to" value="${esc(q.to)}"></label>
        <button class="btn btn-ghost" type="submit">Filter</button>
        <button class="btn btn-ghost" type="button" id="exportAudit">Export CSV</button>
        ${ctx.can("security.investigate") ? '<button class="btn btn-ghost" type="button" id="verifyAudit">Check integrity</button>' : ""}
      </form>
      <p id="verifyResult" role="status"></p>
      ${data.logs.length ? `<div class="table-wrap"><table class="table table-audit"><thead><tr><th>When</th><th>Administrator</th><th>Action</th><th>Target</th><th>Outcome</th><th>Reason</th><th></th></tr></thead>
        <tbody>${data.logs.map((l, i) => `<tr><td>${dateTime(l.created_at)}</td><td>${esc(l.admin_name || "System")}<small>${esc(l.admin_email || "")}</small></td>
          <td><code>${esc(l.action)}</code></td><td>${l.target_type ? `${esc(l.target_type)} <code>${UI.short(l.target_id)}</code>` : "—"}</td>
          <td>${pill(l.outcome === "success" ? "active" : l.outcome === "denied" ? "suspended" : "escalated", words(l.outcome))}</td>
          <td>${esc(l.reason || "")}</td><td><button class="btn btn-ghost btn-sm" data-row="${i}" type="button">Details</button></td></tr>`).join("")}</tbody></table></div>
        ${UI.pagination(data.pagination, (p) => { Console.setQuery({ ...q, tab: "audit", page: p }); Console.reload(); })}` : UI.empty("No audit entries match")}`;
    const form = el.querySelector("#auditFilters");
    form.addEventListener("submit", (e) => { e.preventDefault(); Console.setQuery({ tab: "audit", ...Object.fromEntries(new FormData(form)) }); Console.reload(); });
    el.querySelector("#exportAudit").addEventListener("click", () => UI.act(api.download("/security/audit-logs/export.csv", q, "galaxy-audit-log.csv"), "CSV downloaded").catch(() => {}));
    el.querySelectorAll("[data-row]").forEach((b) => b.addEventListener("click", () => {
      const l = data.logs[Number(b.dataset.row)];
      UI.dialog({ title: l.action, confirm: "", wide: true, body: `<dl class="kv">
        <dt>When</dt><dd>${dateTime(l.created_at)}</dd><dt>Administrator</dt><dd>${esc(l.admin_name || "System")} ${esc(l.admin_email || "")}</dd>
        <dt>Target</dt><dd>${esc(l.target_type || "—")} <code>${esc(l.target_id || "")}</code></dd><dt>Outcome</dt><dd>${esc(l.outcome)}</dd>
        <dt>Reason</dt><dd>${esc(l.reason || "—")}</dd><dt>IP address</dt><dd><code>${esc(l.ip_address || "—")}</code></dd>
        <dt>Chain #</dt><dd>${esc(l.chain_seq ?? "—")}</dd></dl>
        <pre class="code">${esc(JSON.stringify(l.details || {}, null, 2))}</pre>` });
    }));
    el.querySelector("#verifyAudit")?.addEventListener("click", async (e) => {
      e.target.disabled = true;
      const out = el.querySelector("#verifyResult");
      try {
        const r = await api.get("/security/audit-logs/verify");
        out.className = r.ok ? "callout callout-ok" : "callout callout-bad";
        out.textContent = r.ok
          ? `Intact: all ${num(r.checked)} chained entries match.${r.olderUnchained ? ` ${num(r.olderUnchained)} older entries from before chaining can't be checked.` : ""}`
          : `Problem at entry #${r.problem.seq}: ${r.problem.issue}`;
      } catch (error) {
        out.className = "callout callout-bad"; out.textContent = error.message;
      } finally { e.target.disabled = false; }
    });
  }

  // ---------- Platform settings ----------
  const LANGS = { en: "English", fr: "French", sw: "Swahili", ar: "Arabic", es: "Spanish", pt: "Portuguese" };

  async function renderSettings(el, { can }) {
    const [data, hist] = await Promise.all([api.get("/settings"), api.get("/settings/history")]);
    const editable = can("settings.update");
    const groups = {};
    data.settings.forEach((s) => (groups[s.group] = groups[s.group] || []).push(s));
    const input = (s) => {
      const dis = editable ? "" : "disabled";
      if (s.type === "boolean") return `<label class="switch"><input type="checkbox" name="value" ${s.value ? "checked" : ""} ${dis}><span>${s.value ? "On" : "Off"}</span></label>`;
      if (s.type === "enum") return `<select name="value" ${dis}>${s.options.map((o) => `<option value="${o}" ${o === s.value ? "selected" : ""}>${esc(LANGS[o] && s.key.includes("language") ? LANGS[o] : words(o))}</option>`).join("")}</select>`;
      if (s.type === "integer") return `<input type="number" name="value" value="${esc(s.value)}" min="${s.min}" max="${s.max}" step="1" ${dis}>`;
      if (s.key === "maintenance.announcement") return `<textarea name="value" maxlength="${s.max}" rows="2" ${dis}>${esc(s.value)}</textarea>`;
      return `<input type="${s.type === "email" ? "email" : "text"}" name="value" value="${esc(s.value)}" ${s.max ? `maxlength="${s.max}"` : ""} ${dis}>`;
    };
    el.innerHTML = `
      <p class="callout">Settings marked <span class="chip chip-live">Applied</span> change Galaxy right away. The others are saved here for later phases and don't affect the app yet.</p>
      ${Object.entries(groups).map(([g, list]) => `<section class="panel"><h2>${esc(g)}</h2>${list.map((s) => `
        <form class="setting" data-key="${esc(s.key)}" data-version="${s.version}">
          <div class="setting-label"><strong>${esc(s.label)}</strong> ${s.applied ? '<span class="chip chip-live">Applied</span>' : '<span class="chip">Saved only</span>'} ${s.sensitive ? '<span class="chip chip-warn">Needs a reason</span>' : ""}
            <small class="muted">${s.updatedAt ? `Changed ${ago(s.updatedAt)} by ${esc(s.updatedBy || "—")}` : "Default value"}${s.type === "integer" ? ` · ${s.min}–${s.max}` : ""}</small></div>
          <div class="setting-input">${input(s)}${editable ? '<button class="btn btn-primary btn-sm" type="submit" hidden>Save</button>' : ""}</div>
        </form>`).join("")}</section>`).join("")}
      <section class="panel"><h2>Change history</h2>${hist.history.length ? `<ul class="feed">${hist.history.map((h) => {
        const def = data.settings.find((s) => s.key === h.key);
        const fmt = (v) => (typeof v === "boolean" ? (v ? "On" : "Off") : v === "" || v === null || v === undefined ? "(empty)" : String(v));
        return `<li><strong>${esc(def?.label || h.key)}</strong><span>${esc(fmt(h.old_value))} → ${esc(fmt(h.new_value))}${h.reason ? ` · ${esc(h.reason)}` : ""}</span>
          <small>${esc(h.changed_by || "—")} · ${dateTime(h.changed_at)}</small></li>`;
      }).join("")}</ul>` : UI.empty("No changes yet")}</section>`;
    if (!editable) return;

    el.querySelectorAll("form.setting").forEach((form) => {
      const s = data.settings.find((x) => x.key === form.dataset.key);
      const field = form.elements.value;
      const save = form.querySelector("[type=submit]");
      const read = () => (s.type === "boolean" ? field.checked : s.type === "integer" ? Number(field.value) : field.value.trim());
      const changed = () => read() !== s.value;
      field.addEventListener("input", () => {
        if (s.type === "boolean") form.querySelector(".switch span").textContent = field.checked ? "On" : "Off";
        save.hidden = !changed();
        if (s.type === "boolean" && changed()) form.requestSubmit();
      });
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!changed()) return;
        const value = read();
        let reason;
        if (s.sensitive) {
          const r = await UI.dialog({
            title: `Change “${s.label}”`,
            body: `<p>${s.type === "boolean" ? `Turning this <strong>${value ? "on" : "off"}</strong>` : "This change"} affects every Galaxy user immediately.</p>`,
            fields: [UI.reasonField()], confirm: "Apply change", tone: "warn"
          });
          if (!r) { if (s.type === "boolean") { field.checked = s.value; form.querySelector(".switch span").textContent = s.value ? "On" : "Off"; } save.hidden = true; return; }
          reason = r.reason;
        }
        try {
          await UI.act(api.send("PATCH", `/settings/${encodeURIComponent(s.key)}`, { value, reason, version: Number(form.dataset.version) }), "Setting saved");
          Console.reload();
        } catch (error) {
          if (error.status === 409) Console.reload();
        }
      });
    });
  }

  // ---------- My account ----------
  async function renderAccount(el, { session }) {
    const me = (await api.getSession()).admin;
    el.innerHTML = `
      <section class="panel profile-head"><div><h2>${esc(me.displayName)}</h2><p>${esc(me.email)}</p>
        <p>${me.roles.map((r) => `<span class="chip">${esc(roleName(r))}</span>`).join(" ")}</p></div></section>
      <div class="panel-grid">
        <section class="panel"><h2>Two-factor sign-in</h2>
          ${me.twoFactorEnabled
            ? `<p>${pill("active", "On")} You enter a code from your authenticator app each time you sign in.</p>
               <p class="muted">${num(me.recoveryCodesLeft)} unused recovery code${me.recoveryCodesLeft === 1 ? "" : "s"} left.${me.recoveryCodesLeft <= 2 ? " Turn two-factor off and on again to get a fresh set." : ""}</p>
               <button class="btn btn-ghost" id="disable2fa" type="button">Turn off</button>`
            : `<p>${pill("closed", "Off")} Add a 6-digit code from an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password…) to every sign-in.</p>
               <button class="btn btn-primary" id="enable2fa" type="button">Set up two-factor</button>`}
        </section>
        <section class="panel"><h2>Password</h2><p class="muted">Changing it signs you out on every other device.</p>
          <button class="btn btn-ghost" id="changePw" type="button">Change password</button></section>
      </div>`;

    el.querySelector("#changePw").addEventListener("click", async () => {
      const r = await UI.dialog({
        title: "Change password",
        fields: [
          { name: "current_password", label: "Current password", type: "password", required: true, autocomplete: "current-password" },
          { name: "new_password", label: "New password", type: "password", required: true, minLength: 14, autocomplete: "new-password", hint: "At least 14 characters." },
          { name: "confirm", label: "New password again", type: "password", required: true, autocomplete: "new-password" }
        ],
        confirm: "Change password",
        onSubmit: (f) => {
          if (f.new_password !== f.confirm) throw new Error("The new passwords don't match.");
          return api.send("POST", "/auth/password", { current_password: f.current_password, new_password: f.new_password });
        }
      });
      if (r) UI.toast("Password changed");
    });

    el.querySelector("#disable2fa")?.addEventListener("click", async () => {
      const r = await UI.dialog({
        title: "Turn off two-factor sign-in", body: '<p class="muted">Your account is then protected by your password only.</p>',
        fields: [
          { name: "password", label: "Password", type: "password", required: true, autocomplete: "current-password" },
          { name: "code", label: "Current 6-digit code", required: true, autocomplete: "one-time-code" }
        ],
        confirm: "Turn off", tone: "danger",
        onSubmit: (f) => api.send("POST", "/auth/2fa/disable", f)
      });
      if (r) { UI.toast("Two-factor sign-in is off"); Console.reload(); }
    });

    el.querySelector("#enable2fa")?.addEventListener("click", async () => {
      let setup;
      try { setup = await UI.act(api.send("POST", "/auth/2fa/setup", {})); } catch { return; }
      let qr = "";
      try {
        if (typeof qrcode !== "function") {
          await new Promise((resolve, reject) => {
            const s = document.createElement("script");
            s.src = "public/vendor/qrcode.js";
            s.onload = resolve;
            s.onerror = reject;
            document.head.appendChild(s);
          });
        }
        const q = qrcode(0, "M");
        q.addData(setup.otpauthUrl);
        q.make();
        qr = q.createSvgTag({ cellSize: 5, margin: 3, scalable: true });
      } catch {}
      const r = await UI.dialog({
        title: "Set up two-factor sign-in",
        body: `<ol class="steps"><li>Scan this code with your authenticator app.</li></ol>
          ${qr ? `<div class="qr" role="img" aria-label="QR code for your authenticator app">${qr}</div>` : ""}
          <p class="muted">Can't scan? Enter this key in the app instead:</p><p><code class="secret">${esc(setup.secret.replace(/(.{4})/g, "$1 ").trim())}</code></p>
          <ol class="steps" start="2"><li>Enter the 6-digit code the app shows.</li></ol>`,
        fields: [{ name: "code", label: "6-digit code", required: true, autocomplete: "one-time-code", maxLength: 6 }],
        confirm: "Turn on",
        onSubmit: (f) => api.send("POST", "/auth/2fa/enable", { code: f.code.replace(/\s/g, "") })
      });
      if (!r) return;
      await UI.dialog({
        title: "Save your recovery codes", confirm: "",
        body: `<p>Each code signs you in once if you lose your phone. Store them somewhere safe — they won't be shown again.</p>
          <ul class="codes">${r.recoveryCodes.map((c) => `<li><code>${esc(c)}</code></li>`).join("")}</ul>
          <button class="btn btn-ghost" type="button" id="copyCodes">Copy codes</button>`
      });
      Console.reload();
    });
    if (!copyBound) copyBound = true, document.addEventListener("click", (e) => {
      if (e.target.id !== "copyCodes") return;
      const codes = [...document.querySelectorAll(".codes code")].map((c) => c.textContent).join("\n");
      navigator.clipboard.writeText(codes).then(() => UI.toast("Codes copied")).catch(() => {});
    });
    void session;
  }

  Console.register("admins", { title: "Administrators", subtitle: "Who can use the Control Center, and what they can do", permission: "admins.read", render: renderAdmins });
  Console.register("security", { title: "Security & audit", subtitle: "Sign-ins, sessions and the tamper-evident audit log", permission: "security.read", render: renderSecurity });
  Console.register("settings", { title: "Platform settings", subtitle: "Galaxy-wide options", permission: "settings.read", render: renderSettings });
  Console.register("account", { title: "My account", subtitle: "Your password and two-factor sign-in", render: renderAccount });
})();
