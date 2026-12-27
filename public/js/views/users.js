// User Management: directory, account detail and enforcement actions.
(() => {
  const { esc, num, date, dateTime, ago, pill, words } = UI;
  const STATUS_LABEL = { active: "Active", restricted: "Restricted", suspended: "Suspended" };
  const ENFORCEMENT_LABEL = { restriction: "Restriction", temporary_suspension: "Temporary suspension", permanent_suspension: "Permanent suspension" };

  const avatar = (u, size = 36) => u.avatar_url
    ? `<img class="avatar" src="${esc(u.avatar_url)}" alt="" width="${size}" height="${size}" loading="lazy">`
    : `<span class="avatar avatar-fallback" style="--s:${size}px" aria-hidden="true">${esc((u.display_name || u.username || "?").slice(0, 1).toUpperCase())}</span>`;

  async function renderList(el, { query }) {
    const filters = { q: query.q || "", status: query.status || "all", sort: query.sort || "newest", page: Number(query.page) || 1 };
    el.innerHTML = `
      <form class="toolbar filters" id="userFilters">
        <input type="search" name="q" value="${esc(filters.q)}" placeholder="Username, name, email or user ID" aria-label="Search users">
        <select name="status" aria-label="Status">
          ${[["all", "All statuses"], ["active", "Active"], ["restricted", "Restricted"], ["suspended", "Suspended"], ["verified", "Verified"]]
            .map(([v, l]) => `<option value="${v}" ${v === filters.status ? "selected" : ""}>${l}</option>`).join("")}
        </select>
        <select name="sort" aria-label="Sort">
          ${[["newest", "Newest first"], ["oldest", "Oldest first"], ["last_active", "Recently active"], ["username", "Username A–Z"]]
            .map(([v, l]) => `<option value="${v}" ${v === filters.sort ? "selected" : ""}>${l}</option>`).join("")}
        </select>
        <button class="btn btn-ghost" type="button" id="exportUsers">Export CSV</button>
      </form>
      <div id="userTable">${UI.loading()}</div>`;

    const form = el.querySelector("#userFilters");
    const apply = (page = 1) => {
      const values = Object.fromEntries(new FormData(form));
      Object.assign(filters, values, { page });
      Console.setQuery({ ...values, status: values.status === "all" ? "" : values.status, sort: values.sort === "newest" ? "" : values.sort, page: page > 1 ? page : "" });
      load();
    };
    form.addEventListener("submit", (e) => { e.preventDefault(); apply(); });
    form.q.addEventListener("input", UI.debounce(() => apply(), 350));
    form.status.addEventListener("change", () => apply());
    form.sort.addEventListener("change", () => apply());
    el.querySelector("#exportUsers").addEventListener("click", () =>
      UI.act(GalaxyAdminAPI.download("/users/export.csv", { q: filters.q, status: filters.status }, "galaxy-users.csv"), "CSV downloaded").catch(() => {}));

    async function load() {
      const box = el.querySelector("#userTable");
      box.innerHTML = UI.loading();
      try {
        const data = await GalaxyAdminAPI.get("/users", { ...filters, limit: 25 });
        if (!data.users.length) {
          box.innerHTML = UI.empty(filters.q ? `No users match “${filters.q}”` : "No users here yet", filters.q ? "Try a username, display name or user ID." : "");
          return;
        }
        box.innerHTML = `<div class="table-wrap"><table class="table">
          <thead><tr><th>User</th><th>Status</th><th class="hide-sm">Videos</th><th class="hide-sm">Registered</th><th>Last active</th></tr></thead>
          <tbody>${data.users.map((u) => `<tr data-href="#users/${u.id}" tabindex="0">
            <td><div class="who">${avatar(u)}<div><strong>${esc(u.display_name)} ${u.is_verified ? '<span class="verified" title="Verified">✔</span>' : ""}</strong>
              <small>@${esc(u.username)} · ${esc(u.email)}</small></div></div></td>
            <td>${pill(u.status, STATUS_LABEL[u.status])}</td>
            <td class="hide-sm">${num(u.video_count)}</td>
            <td class="hide-sm">${date(u.created_at)}</td>
            <td>${ago(u.last_active)}</td></tr>`).join("")}</tbody></table></div>
          ${UI.pagination(data.pagination, apply)}`;
        bindRows(box);
      } catch (error) {
        box.innerHTML = UI.failure(error, load);
      }
    }
    load();
  }

  function bindRows(root) {
    root.querySelectorAll("tr[data-href]").forEach((row) => {
      row.addEventListener("click", (e) => { if (!e.target.closest("a, button")) location.hash = row.dataset.href; });
      row.addEventListener("keydown", (e) => { if (e.key === "Enter") location.hash = row.dataset.href; });
    });
  }

  async function renderDetail(el, { id, can }) {
    const data = await GalaxyAdminAPI.get(`/users/${id}`);
    const u = data.user;
    const s = data.stats || {};
    const active = data.enforcements.find((e) => e.is_active);
    document.getElementById("viewTitle").textContent = u.display_name;

    const actions = [];
    if (can("users.suspend") && u.status !== "suspended") {
      actions.push(`<button class="btn btn-warn" data-act="restriction" type="button">${u.status === "restricted" ? "Change restriction" : "Restrict"}</button>`);
      actions.push(`<button class="btn btn-danger" data-act="suspend" type="button">Suspend</button>`);
    }
    if (can("users.reinstate") && u.status !== "active") actions.push(`<button class="btn btn-primary" data-act="reinstate" type="button">Reinstate</button>`);
    if (can("users.verify")) actions.push(`<button class="btn btn-ghost" data-act="${u.is_verified ? "unverify" : "verify"}" type="button">${u.is_verified ? "Remove verification" : "Verify account"}</button>`);

    el.innerHTML = `
      <a class="back" href="#users">← All users</a>
      <section class="panel profile-head">
        <div class="who who-lg">${avatar(u, 64)}<div>
          <h2>${esc(u.display_name)} ${u.is_verified ? '<span class="verified" title="Verified">✔</span>' : ""}</h2>
          <p>@${esc(u.username)} · ${esc(u.email)} ${u.email_masked ? '<span class="muted">(hidden for your role)</span>' : ""}</p>
          <p class="muted">Joined ${date(u.created_at)} · last active ${ago(u.last_active)} · ID <code>${esc(u.id)}</code></p>
        </div></div>
        <div class="profile-status">${pill(u.status, STATUS_LABEL[u.status])}
          ${active ? `<small>${esc(ENFORCEMENT_LABEL[active.action_type])}${active.ends_at ? ` until ${dateTime(active.ends_at)}` : ""} · ${esc(active.reason)}</small>` : ""}</div>
        ${actions.length ? `<div class="actions">${actions.join("")}</div>` : ""}
      </section>
      ${u.bio ? `<p class="bio">${esc(u.bio)}</p>` : ""}
      <div class="mini-grid">
        ${[["Videos", s.videos], ["Likes received", s.likes_received], ["Comments written", s.comments_written], ["Followers", s.followers], ["Following", s.following], ["Reports filed", s.reports_filed]]
          .map(([l, v]) => `<div class="mini"><span>${l}</span><strong>${num(v)}</strong></div>`).join("")}
      </div>
      ${can("videos.read") ? `<section class="panel"><h2>Videos</h2>${data.videos.length ? `<div class="thumbs">${data.videos.map((v) => `
        <a class="thumb" href="#videos/${v.id}">${v.cover_url ? `<img src="${esc(v.cover_url)}" alt="" loading="lazy">` : `<video src="${esc(v.video_url)}#t=0.5" preload="metadata" muted playsinline></video>`}
        ${v.moderation_status !== "active" ? `<span class="thumb-flag">${pill(v.moderation_status)}</span>` : ""}
        <span class="thumb-cap">${esc(v.caption || "No caption")}</span></a>`).join("")}</div>` : UI.empty("No videos yet")}</section>` : ""}
      <div class="panel-grid">
        <section class="panel"><h2>Restrictions & suspensions</h2>${data.enforcements.length ? `<ul class="feed">${data.enforcements.map((e) => `<li>
          <strong>${esc(ENFORCEMENT_LABEL[e.action_type] || words(e.action_type))} ${e.is_active ? pill("active", "In force") : pill("closed", "Ended")}</strong>
          <span>${esc(e.reason)}</span>
          <small>${esc(e.created_by_name || "System")} · ${dateTime(e.created_at)}${e.ends_at ? ` · ends ${dateTime(e.ends_at)}` : ""}${e.lifted_at ? ` · lifted ${dateTime(e.lifted_at)}${e.lift_reason ? ` (${esc(e.lift_reason)})` : ""}` : ""}</small></li>`).join("")}</ul>` : UI.empty("No actions on this account")}</section>
        <section class="panel"><h2>Verification history</h2>${data.verifications.length ? `<ul class="feed">${data.verifications.map((v) => `<li>
          <strong>${esc(words(v.status))}</strong>${v.reason ? `<span>${esc(v.reason)}</span>` : ""}<small>${esc(v.reviewer || "—")} · ${dateTime(v.created_at)}</small></li>`).join("")}</ul>` : UI.empty("Never verified")}</section>
        ${can("moderation.read") ? `<section class="panel"><h2>Reports about this account</h2>${data.reports.length ? `<ul class="feed">${data.reports.map((r) => `<li>
          <a href="#moderation/${r.id}"><strong>${esc(words(r.reason))}</strong></a> <span>${esc(r.target_type)} · ${pill(r.status)}</span><small>${dateTime(r.created_at)}</small></li>`).join("")}</ul>` : UI.empty("No reports")}</section>
        <section class="panel"><h2>Moderation history</h2>${data.moderationHistory.length ? `<ul class="feed">${data.moderationHistory.map((m) => `<li>
          <strong>${esc(words(m.action))}</strong><span>${esc(m.target_type)} ${UI.short(m.target_id)}${m.reason ? ` · ${esc(m.reason)}` : ""}</span>
          <small>${esc(m.actor || "System")} · ${dateTime(m.created_at)}</small></li>`).join("")}</ul>` : UI.empty("Nothing yet")}</section>` : ""}
      </div>`;

    const done = () => Console.reload();
    const handlers = {
      async restriction() {
        const v = await UI.dialog({
          title: `Restrict @${u.username}`,
          body: `<p class="muted">They can still sign in, watch and chat, but can't post videos, comments or business posts. They're notified with your reason.</p>`,
          fields: [
            { name: "duration_days", label: "Duration", type: "select", value: "7", options: [["1", "1 day"], ["3", "3 days"], ["7", "7 days"], ["30", "30 days"], ["", "Until reinstated"]].map(([value, label]) => ({ value, label })) },
            UI.reasonField("Reason (shown to the user)")
          ],
          confirm: "Restrict account", tone: "warn",
          onSubmit: (f) => GalaxyAdminAPI.send("POST", `/users/${u.id}/enforcements`, { type: "restriction", reason: f.reason, duration_days: f.duration_days ? Number(f.duration_days) : undefined })
        });
        if (v) { UI.toast("Account restricted"); done(); }
      },
      async suspend() {
        const v = await UI.dialog({
          title: `Suspend @${u.username}`,
          body: `<p class="muted">They're signed out everywhere and can't sign in until the suspension ends or someone reinstates them.</p>`,
          fields: [
            { name: "length", label: "Length", type: "select", value: "7", options: [["1", "1 day"], ["7", "7 days"], ["30", "30 days"], ["90", "90 days"], ["permanent", "Permanent"]].map(([value, label]) => ({ value, label })) },
            UI.reasonField("Reason (shown to the user)"),
            { name: "appeal", label: "They may appeal this decision", type: "checkbox", value: true }
          ],
          confirm: "Suspend account", tone: "danger",
          onSubmit: (f) => GalaxyAdminAPI.send("POST", `/users/${u.id}/enforcements`, f.length === "permanent"
            ? { type: "permanent_suspension", reason: f.reason, appeal_eligible: f.appeal }
            : { type: "temporary_suspension", reason: f.reason, duration_days: Number(f.length), appeal_eligible: f.appeal })
        });
        if (v) { UI.toast("Account suspended"); done(); }
      },
      async reinstate() {
        const v = await UI.dialog({
          title: `Reinstate @${u.username}`, body: `<p class="muted">Lifts every restriction and suspension on this account.</p>`,
          fields: [UI.reasonField()], confirm: "Reinstate",
          onSubmit: (f) => GalaxyAdminAPI.send("POST", `/users/${u.id}/reinstate`, { reason: f.reason })
        });
        if (v) { UI.toast("Account reinstated"); done(); }
      },
      async verify() {
        const v = await UI.dialog({
          title: `Verify @${u.username}`, body: `<p class="muted">Adds the verified badge to their profile.</p>`,
          fields: [{ name: "reason", label: "Note (optional)", type: "textarea" }], confirm: "Verify",
          onSubmit: (f) => GalaxyAdminAPI.send("POST", `/users/${u.id}/verification`, { decision: "approve", reason: f.reason || undefined })
        });
        if (v) { UI.toast("Account verified"); done(); }
      },
      async unverify() {
        const v = await UI.dialog({
          title: `Remove verification from @${u.username}`, fields: [UI.reasonField("Reason (shown to the user)")], confirm: "Remove verification", tone: "danger",
          onSubmit: (f) => GalaxyAdminAPI.send("POST", `/users/${u.id}/verification`, { decision: "revoke", reason: f.reason })
        });
        if (v) { UI.toast("Verification removed"); done(); }
      }
    };
    el.querySelectorAll("[data-act]").forEach((b) => b.addEventListener("click", () => handlers[b.dataset.act]()));
  }

  Console.register("users", {
    title: "Users",
    subtitle: "Accounts, restrictions and verification",
    permission: "users.read",
    render: (el, ctx) => (ctx.id ? renderDetail(el, ctx) : renderList(el, ctx))
  });
  window.GalaxyUsersView = { avatar, bindRows };
})();
