// Video Management and Moderation Centre.
(() => {
  const { esc, num, date, dateTime, ago, pill, priority, words } = UI;
  const VIDEO_STATUS = { active: "Live", restricted: "Restricted", removed: "Removed" };
  const RESTRICT_NOTE = "Restricted videos are hidden from feeds, search and Discover, but stay on the creator's profile and open from a direct link.";
  const REMOVE_NOTE = "Removed videos disappear everywhere on Galaxy. Nothing is deleted, so you can restore it later.";

  const media = (v, cls = "") => v.cover_url
    ? `<img class="${cls}" src="${esc(v.cover_url)}" alt="" loading="lazy">`
    : `<video class="${cls}" src="${esc(v.video_url)}#t=0.5" preload="metadata" muted playsinline></video>`;

  function videoActionDialog(video, action, { reportId } = {}) {
    const titles = { restrict: "Restrict video", remove: "Remove video", restore: "Restore video" };
    const notes = { restrict: RESTRICT_NOTE, remove: REMOVE_NOTE, restore: "The video goes back to normal everywhere on Galaxy." };
    return UI.dialog({
      title: titles[action],
      body: `<p class="muted">${esc(notes[action])} The creator is notified with your reason.</p>`,
      fields: [UI.reasonField(action === "restore" ? "Reason" : "Reason (shown to the creator)")],
      confirm: titles[action],
      tone: action === "remove" ? "danger" : action === "restrict" ? "warn" : "primary",
      onSubmit: (f) => GalaxyAdminAPI.send("POST", `/videos/${video.id}/moderation`, { action, reason: f.reason, report_id: reportId })
    });
  }

  function videoActionButtons(v, can) {
    const out = [];
    if (can("videos.remove") && v.moderation_status === "active") out.push(`<button class="btn btn-warn" data-vact="restrict" type="button">Restrict</button>`);
    if (can("videos.remove") && v.moderation_status !== "removed") out.push(`<button class="btn btn-danger" data-vact="remove" type="button">Remove</button>`);
    if (can("videos.restore") && v.moderation_status !== "active") out.push(`<button class="btn btn-primary" data-vact="restore" type="button">Restore</button>`);
    return out.join("");
  }

  // ---------- Videos ----------
  async function renderVideos(el, { query }) {
    const filters = { q: query.q || "", status: query.status || "all", sort: query.sort || "newest", page: Number(query.page) || 1 };
    el.innerHTML = `
      <section class="gallery-heading">
        <div><span class="gallery-eyebrow">GALAXY MEDIA LIBRARY</span><h2>Videos</h2><p>Browse, preview and moderate every video shared on Galaxy.</p></div>
        <button class="btn btn-ghost" type="button" id="exportVideos">Export CSV</button>
      </section>
      <form class="toolbar filters gallery-toolbar" id="videoFilters">
        <input type="search" name="q" value="${esc(filters.q)}" placeholder="Search captions, creators or IDs" aria-label="Search videos">
        <select name="status" aria-label="Status">
          ${[["all", "All videos"], ["active", "Live"], ["reported", "Has open reports"], ["restricted", "Restricted"], ["removed", "Removed"]]
            .map(([v, l]) => `<option value="${v}" ${v === filters.status ? "selected" : ""}>${l}</option>`).join("")}
        </select>
        <select name="sort" aria-label="Sort videos">
          ${[["newest", "Newest first"], ["oldest", "Oldest first"], ["likes", "Most liked"], ["comments", "Most comments"], ["reports", "Most reported"]]
            .map(([v, l]) => `<option value="${v}" ${v === filters.sort ? "selected" : ""}>${l}</option>`).join("")}
        </select>
      </form>
      <div id="videoGrid" class="gallery-content">${UI.loading()}</div>`;
    const form = el.querySelector("#videoFilters");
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
    el.querySelector("#exportVideos").addEventListener("click", () =>
      UI.act(GalaxyAdminAPI.download("/videos/export.csv", { q: filters.q, status: filters.status }, "galaxy-videos.csv"), "CSV downloaded").catch(() => {}));

    async function load() {
      const box = el.querySelector("#videoGrid");
      box.innerHTML = UI.loading();
      try {
        const data = await GalaxyAdminAPI.get("/videos", { ...filters, limit: 24 });
        if (!data.videos.length) {
          box.innerHTML = UI.empty(filters.q || filters.status !== "all" ? "No videos match these filters" : "No videos yet");
          return;
        }
        const grouped = data.videos.reduce((groups, video) => {
          const key = date(video.created_at);
          (groups[key] ||= []).push(video);
          return groups;
        }, {});
        box.innerHTML = Object.entries(grouped).map(([day, videos]) => `
          <section class="gallery-day">
            <h3>${esc(day)} <span>${videos.length} ${videos.length === 1 ? "video" : "videos"}</span></h3>
            <div class="gallery-grid">${videos.map((v) => `
              <a class="gallery-tile" href="#videos/${encodeURIComponent(v.id)}" aria-label="Open video: ${esc(v.caption || "No caption")}">
                <div class="gallery-thumb">
                  ${media(v, "gallery-thumb-media")}
                  <span class="gallery-play" aria-hidden="true">▶</span>
                  <span class="gallery-duration" aria-hidden="true">VIDEO</span>
                  ${v.moderation_status !== "active" ? `<span class="gallery-flag">${pill(v.moderation_status, VIDEO_STATUS[v.moderation_status])}</span>` : ""}
                  ${v.open_report_count ? `<span class="gallery-report">${num(v.open_report_count)} reports</span>` : ""}
                </div>
                <div class="gallery-tile-meta"><strong>${esc(v.caption || "No caption")}</strong><small>@${esc(v.username)} · ♥ ${num(v.like_count)} · 💬 ${num(v.comment_count)}</small></div>
              </a>`).join("")}</div>
          </section>`).join("") + UI.pagination(data.pagination, apply);
      } catch (error) {
        box.innerHTML = UI.failure(error, load);
      }
    }
    load();
  }

  async function renderVideo(el, { id, can }) {
    const data = await GalaxyAdminAPI.get(`/videos/${encodeURIComponent(id)}`);
    const v = data.video;
    document.getElementById("viewTitle").textContent = v.caption ? v.caption.slice(0, 60) : "Video";
    el.innerHTML = `
      <a class="back" href="#videos">← All videos</a>
      <div class="gallery-player-layout">
        <section class="gallery-player-column">
          <div class="gallery-player-shell">
            <video id="adminVideoPlayer" src="${esc(v.video_url)}" ${v.cover_url ? `poster="${esc(v.cover_url)}"` : ""} controls playsinline preload="metadata"></video>
          </div>
          <div class="gallery-player-tools">
            <label for="playbackSpeed">Playback speed</label>
            <select id="playbackSpeed" aria-label="Playback speed">
              <option value="0.5">0.5×</option><option value="0.75">0.75×</option><option value="1" selected>Normal</option><option value="1.25">1.25×</option><option value="1.5">1.5×</option><option value="2">2×</option>
            </select>
            <button class="btn btn-ghost" type="button" id="fullscreenVideo">⛶ Full screen</button>
          </div>
        </section>
        <div class="video-side">
          <section class="panel">
            <div class="row-between">${pill(v.moderation_status, VIDEO_STATUS[v.moderation_status])}<small class="muted">Uploaded ${dateTime(v.created_at)}</small></div>
            <h2 class="caption">${esc(v.caption || "No caption")}</h2>
            <p>by ${can("users.read") ? `<a href="#users/${encodeURIComponent(v.creator_id)}">@${esc(v.username)}</a>` : `@${esc(v.username)}`} (${esc(v.display_name)})</p>
            ${v.moderation_status !== "active" && v.moderation_reason ? `<p class="callout">Reason: ${esc(v.moderation_reason)} · ${dateTime(v.moderated_at)}</p>` : ""}
            <div class="mini-grid compact">
              <div class="mini"><span>Likes</span><strong>${num(v.like_count)}</strong></div>
              <div class="mini"><span>Comments</span><strong>${num(v.comment_count)}</strong></div>
              <div class="mini"><span>Reports</span><strong>${num(v.report_count)}</strong></div>
              <div class="mini"><span>Views</span><strong title="Video views aren't tracked yet">—</strong></div>
            </div>
            <div class="actions">${videoActionButtons(v, can)}</div>
            <p class="footnote">ID <code>${esc(v.id)}</code></p>
          </section>
          ${can("moderation.read") ? `<section class="panel"><h2>Reports</h2>${data.reports.length ? `<ul class="feed">${data.reports.map((r) => `<li>
            <a href="#moderation/${r.id}"><strong>${esc(words(r.reason))}</strong></a> <span>${pill(r.status)} ${priority(r.priority)}</span>
            ${r.details ? `<span>${esc(r.details)}</span>` : ""}<small>@${esc(r.reporter)} · ${ago(r.created_at)}</small></li>`).join("")}</ul>` : UI.empty("No reports")}</section>` : ""}
          <section class="panel"><h2>Moderation history</h2>${data.history.length ? `<ul class="feed">${data.history.map((h) => `<li>
            <strong>${esc(words(h.action))}</strong>${h.reason ? `<span>${esc(h.reason)}</span>` : ""}
            <small>${esc(h.actor || "System")} · ${dateTime(h.created_at)}</small></li>`).join("")}</ul>` : UI.empty("No actions yet")}</section>
        </div>
      </div>`;
    const player = el.querySelector("#adminVideoPlayer");
    el.querySelector("#playbackSpeed").addEventListener("change", (event) => { player.playbackRate = Number(event.target.value) || 1; });
    el.querySelector("#fullscreenVideo").addEventListener("click", async () => {
      try {
        if (player.requestFullscreen) await player.requestFullscreen();
        else if (player.webkitEnterFullscreen) player.webkitEnterFullscreen();
      } catch (_) { UI.toast("Full screen is not available in this browser", "error"); }
    });
    el.querySelectorAll("[data-vact]").forEach((b) => b.addEventListener("click", async () => {
      if (await videoActionDialog(v, b.dataset.vact)) { UI.toast("Video updated"); Console.reload(); }
    }));
  }

  // ---------- Moderation ----------
  const TARGET_LABEL = { video: "Video", comment: "Comment", user: "Account", message: "Message", business: "Business", business_post: "Business post" };

  async function renderQueue(el, { query, session }) {
    const filters = {
      status: query.status || "open_all", priority: query.priority || "", target_type: query.target_type || "",
      assigned: query.assigned || "", sort: query.sort || "priority", page: Number(query.page) || 1
    };
    const opt = (pairs, current) => pairs.map(([v, l]) => `<option value="${v}" ${v === current ? "selected" : ""}>${l}</option>`).join("");
    el.innerHTML = `
      <form class="toolbar filters" id="queueFilters">
        <select name="status" aria-label="Status">${opt([["open_all", "All open cases"], ["open", "New"], ["reviewing", "Under review"], ["awaiting_info", "Awaiting information"], ["escalated", "Escalated"], ["resolved", "Resolved"], ["closed", "Closed"], ["all", "Everything"]], filters.status)}</select>
        <select name="priority" aria-label="Priority">${opt([["", "Any priority"], ["urgent", "Urgent"], ["high", "High"], ["normal", "Normal"], ["low", "Low"]], filters.priority)}</select>
        <select name="target_type" aria-label="Reported">${opt([["", "Anything reported"], ...Object.entries(TARGET_LABEL)], filters.target_type)}</select>
        <select name="assigned" aria-label="Assigned">${opt([["", "Anyone"], ["me", "Assigned to me"], ["none", "Unassigned"]], filters.assigned)}</select>
        <select name="sort" aria-label="Sort">${opt([["priority", "Priority, oldest first"], ["oldest", "Oldest first"], ["newest", "Newest first"]], filters.sort)}</select>
        <button class="btn btn-ghost" type="button" id="exportReports">Export CSV</button>
      </form>
      <div id="queue">${UI.loading()}</div>`;
    const form = el.querySelector("#queueFilters");
    const apply = (page = 1) => {
      const values = Object.fromEntries(new FormData(form));
      Object.assign(filters, values, { page });
      Console.setQuery({ ...values, status: values.status === "open_all" ? "" : values.status, sort: values.sort === "priority" ? "" : values.sort, page: page > 1 ? page : "" });
      load();
    };
    form.querySelectorAll("select").forEach((s) => s.addEventListener("change", () => apply()));
    el.querySelector("#exportReports").addEventListener("click", () =>
      UI.act(GalaxyAdminAPI.download("/moderation/reports/export.csv", filters, "galaxy-reports.csv"), "CSV downloaded").catch(() => {}));

    async function load() {
      const box = el.querySelector("#queue");
      box.innerHTML = UI.loading();
      try {
        const data = await GalaxyAdminAPI.get("/moderation/reports", { ...filters, limit: 25 });
        if (!data.reports.length) {
          box.innerHTML = UI.empty(filters.status === "open_all" ? "The queue is clear" : "No cases match these filters", filters.status === "open_all" ? "New reports from Galaxy users appear here." : "");
          return;
        }
        box.innerHTML = `<div class="table-wrap"><table class="table">
          <thead><tr><th>Case</th><th class="hide-sm">Reported</th><th>Status</th><th>Priority</th><th class="hide-sm">Assigned</th><th class="hide-sm">Waiting</th></tr></thead>
          <tbody>${data.reports.map((r) => `<tr data-href="#moderation/${r.id}" tabindex="0">
            <td><strong>${esc(words(r.reason))}</strong><small>${r.details ? esc(r.details.slice(0, 80)) : `by @${esc(r.reporter_username)}`}</small></td>
            <td class="hide-sm">${esc(TARGET_LABEL[r.target_type] || r.target_type)}${r.target_report_count > 1 ? ` <span class="muted">· ${r.target_report_count} reports</span>` : ""}</td>
            <td>${pill(r.status, data.labels[r.status])}</td>
            <td>${priority(r.priority)}</td>
            <td class="hide-sm">${r.assigned_to === session.admin.id ? "You" : esc(r.assignee_name || "—")}</td>
            <td class="hide-sm">${ago(r.created_at)}</td></tr>`).join("")}</tbody></table></div>
          ${UI.pagination(data.pagination, apply)}`;
        GalaxyUsersView.bindRows(box);
      } catch (error) {
        box.innerHTML = UI.failure(error, load);
      }
    }
    load();
  }

  function targetHtml(type, t, can) {
    if (!t) return UI.empty("This content no longer exists", "It may have been deleted by its owner.");
    switch (type) {
      case "video":
        return `<div class="case-target"><a class="case-media" href="#videos/${t.id}">${media(t)}</a><div>
          <p><strong>${esc(t.caption || "No caption")}</strong></p><p>by @${esc(t.username)} · ${date(t.created_at)}</p>
          <p>${pill(t.status, VIDEO_STATUS[t.status])}</p><a href="#videos/${t.id}">Open video →</a></div></div>`;
      case "user":
        return `<div class="who who-lg">${GalaxyUsersView.avatar(t, 56)}<div><strong>${esc(t.display_name)}</strong><p>@${esc(t.username)} · joined ${date(t.created_at)}</p>
          ${can("users.read") ? `<a href="#users/${t.id}">Open account →</a>` : ""}</div></div>`;
      case "comment":
        return `<blockquote>${esc(t.content)}</blockquote><p class="muted">by @${esc(t.username)} · ${dateTime(t.created_at)} · <a href="#videos/${t.video_id}">on this video</a></p>`;
      case "message":
        return `<blockquote>${esc(t.content || `[${t.message_type}]`)}</blockquote>${t.media_url ? `<p><a href="${esc(t.media_url)}" target="_blank" rel="noopener">Open attachment</a></p>` : ""}
          <p class="muted">sent by @${esc(t.username)} · ${dateTime(t.created_at)}</p>`;
      case "business":
        return `<p><strong>${esc(t.name)}</strong> · ${esc(t.category || "")}</p><p class="muted">${esc([t.city, t.country].filter(Boolean).join(", "))} · owner @${esc(t.username)}</p>`;
      default:
        return `<pre class="code">${esc(JSON.stringify(t, null, 2))}</pre>`;
    }
  }

  async function renderCase(el, { id, can, session }) {
    const data = await GalaxyAdminAPI.get(`/moderation/reports/${id}`);
    const r = data.report;
    const isOpen = ["open", "reviewing", "awaiting_info", "escalated"].includes(r.status);
    const canAct = can("moderation.resolve");
    document.getElementById("viewTitle").textContent = `Case · ${words(r.reason)}`;
    const nextLabels = { reviewing: "Start review", awaiting_info: "Waiting for information", escalated: "Escalate", closed: "Close without action" };

    el.innerHTML = `
      <a class="back" href="#moderation">← Moderation queue</a>
      <div class="case-layout">
        <div>
          <section class="panel">
            <div class="row-between"><div>${pill(r.status, data.labels[r.status])} ${priority(r.priority)}</div><small class="muted">Opened ${dateTime(r.created_at)}</small></div>
            <h2>${esc(words(r.reason))}</h2>
            ${r.details ? `<p>${esc(r.details)}</p>` : '<p class="muted">The reporter added no description.</p>'}
            <p class="muted">Reported by @${esc(r.reporter_username)} · ${esc(TARGET_LABEL[r.target_type] || r.target_type)} <code>${esc(r.target_id)}</code></p>
            ${r.resolution_note ? `<p class="callout">${isOpen ? "Earlier outcome" : "Outcome"}: ${esc(r.resolution_note)}${r.resolution_action && r.resolution_action !== "none" ? ` (${esc(words(r.resolution_action))})` : ""}</p>` : ""}
          </section>
          <section class="panel"><h2>Reported ${esc((TARGET_LABEL[r.target_type] || r.target_type).toLowerCase())}</h2>${targetHtml(r.target_type, data.target, can)}</section>
          ${data.related.length ? `<section class="panel"><h2>Other reports about this (${data.related.length})</h2><ul class="feed">${data.related.map((o) => `<li>
            <a href="#moderation/${o.id}"><strong>${esc(words(o.reason))}</strong></a> <span>${pill(o.status, data.labels[o.status])}</span>
            ${o.details ? `<span>${esc(o.details)}</span>` : ""}<small>@${esc(o.reporter_username)} · ${ago(o.created_at)}</small></li>`).join("")}</ul></section>` : ""}
        </div>
        <aside>
          ${canAct ? `<section class="panel"><h2>Case handling</h2>
            ${isOpen ? `
              <label for="assignee">Assigned to</label>
              <select id="assignee"><option value="">Nobody</option></select>
              <label for="prio">Priority</label>
              <select id="prio">${["urgent", "high", "normal", "low"].map((p) => `<option value="${p}" ${p === r.priority ? "selected" : ""}>${words(p)}</option>`).join("")}</select>
              <div class="stack">
                <button class="btn btn-primary" id="resolve" type="button">Resolve…</button>
                ${data.transitions.filter((t) => t !== "closed").map((t) => `<button class="btn btn-ghost" data-move="${t}" type="button">${nextLabels[t] || words(t)}</button>`).join("")}
                ${data.transitions.includes("closed") ? `<button class="btn btn-ghost" data-move="closed" type="button">${nextLabels.closed}</button>` : ""}
              </div>`
              : `<p class="muted">This case is ${esc(data.labels[r.status].toLowerCase())}.</p>
                 <div class="stack">${data.transitions.includes("closed") ? '<button class="btn btn-ghost" data-move="closed" type="button">Close case</button>' : ""}
                 <button class="btn btn-ghost" id="reopen" type="button">Reopen case</button></div>`}
          </section>` : ""}
          <section class="panel"><h2>Case history</h2>${data.history.length ? `<ul class="feed">${data.history.map((h) => `<li>
            <strong>${esc(words(h.action))}</strong>${h.reason ? `<span>${esc(h.reason)}</span>` : ""}
            <small>${esc(h.actor || "System")} · ${dateTime(h.created_at)}</small></li>`).join("")}</ul>` : UI.empty("No actions yet")}</section>
        </aside>
      </div>`;
    if (!canAct) return;

    const reload = () => { Console.refreshBadges(); Console.reload(); };
    const patch = (body, message) => UI.act(GalaxyAdminAPI.send("PATCH", `/moderation/reports/${r.id}`, body), message).then(reload).catch(() => {});

    if (isOpen) {
      const assignee = el.querySelector("#assignee");
      GalaxyAdminAPI.get("/moderation/assignees").then((a) => {
        assignee.innerHTML = `<option value="">Nobody</option>${a.assignees.map((x) => `<option value="${x.id}" ${x.id === r.assigned_to ? "selected" : ""}>${esc(x.id === session.admin.id ? `${x.display_name} (you)` : x.display_name)}</option>`).join("")}`;
      }).catch(() => {});
      assignee.addEventListener("change", () => patch({ assigned_to: assignee.value || null }, "Assignment updated"));
      el.querySelector("#prio").addEventListener("change", (e) => patch({ priority: e.target.value }, "Priority updated"));
      el.querySelector("#resolve").addEventListener("click", async () => {
        const actions = [{ value: "none", label: "No action needed — the content is fine" }];
        if (r.target_type === "video" && data.target && can("videos.remove")) {
          if (data.target.status === "active") actions.push({ value: "video_restrict", label: "Restrict the video" });
          if (data.target.status !== "removed") actions.push({ value: "video_remove", label: "Remove the video" });
        }
        const fields = [
          { name: "action", label: "Outcome", type: "select", value: "none", options: actions },
          { name: "resolution_note", label: "Resolution note", type: "textarea", required: true, minLength: 3, hint: "Shown to the creator when content is restricted or removed, and recorded in the case." }
        ];
        if (data.related.some((o) => ["open", "reviewing", "awaiting_info", "escalated"].includes(o.status))) {
          fields.push({ name: "include_related", label: "Also resolve the other open reports about this", type: "checkbox", value: true });
        }
        const done = await UI.dialog({
          title: "Resolve case", fields, confirm: "Resolve",
          body: r.target_type === "video" ? `<p class="muted">${esc(RESTRICT_NOTE)}</p>` : `<p class="muted">Account actions (restrict, suspend) are on the user's page.</p>`,
          onSubmit: (f) => GalaxyAdminAPI.send("POST", `/moderation/reports/${r.id}/resolve`, f)
        });
        if (done) { UI.toast("Case resolved"); reload(); }
      });
    } else {
      el.querySelector("#reopen")?.addEventListener("click", async () => {
        const done = await UI.dialog({ title: "Reopen case", fields: [UI.reasonField()], confirm: "Reopen",
          onSubmit: (f) => GalaxyAdminAPI.send("POST", `/moderation/reports/${r.id}/reopen`, f) });
        if (done) { UI.toast("Case reopened and assigned to you"); reload(); }
      });
    }
    el.querySelectorAll("[data-move]").forEach((b) => b.addEventListener("click", async () => {
      const status = b.dataset.move;
      if (status === "closed") {
        const done = await UI.dialog({ title: "Close case", body: '<p class="muted">Closes the case without any action on the content.</p>',
          fields: [{ name: "note", label: "Why are you closing it?", type: "textarea", required: true, minLength: 3 }], confirm: "Close case",
          onSubmit: (f) => GalaxyAdminAPI.send("PATCH", `/moderation/reports/${r.id}`, { status, note: f.note }) });
        if (done) { UI.toast("Case closed"); reload(); }
        return;
      }
      patch({ status }, `Case moved to “${data.labels[status]}”`);
    }));
  }

  Console.register("videos", {
    title: "Videos",
    subtitle: "Browse, review and moderate videos",
    permission: "videos.read",
    render: (el, ctx) => (ctx.id ? renderVideo(el, ctx) : renderVideos(el, ctx))
  });
  Console.register("moderation", {
    title: "Moderation",
    subtitle: "Reports from Galaxy users",
    permission: "moderation.read",
    render: (el, ctx) => (ctx.id ? renderCase(el, ctx) : renderQueue(el, ctx))
  });
})();
