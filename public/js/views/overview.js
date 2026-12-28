// Executive Overview: platform health at a glance, scoped to the role.
Console.register("overview", {
  title: "Overview",
  subtitle: "Platform health at a glance",
  permission: "overview.read",
  async render(el, { query, can }) {
    const { esc, num, money, bars, ago, words } = UI;
    const days = [1, 7, 30, 90].includes(Number(query.days)) ? Number(query.days) : 7;
    const d = await GalaxyAdminAPI.get("/overview", { days });
    const card = (label, value, note, href) => `
      <${href ? `a href="${href}"` : "article"} class="stat-card">
        <span>${esc(label)}</span><h3>${value}</h3>${note ? `<small>${note}</small>` : ""}
      </${href ? "a" : "article"}>`;
    const periodLabel = days === 1 ? "today" : `last ${days} days`;

    const u = d.users || {};
    const v = d.videos || {};
    const m = d.moderation;
    const sections = [];

    sections.push(`<div class="stats-grid">
      ${card("Registered users", num(u.total), `+${num(u.new_in_period)} in ${periodLabel}`, can("users.read") ? "#users" : "")}
      ${card("Active users", num(u.activeInPeriod), `${num(u.dailyActive)} today · ${num(u.monthlyActive)} in 30 days`)}
      ${card("Videos", num(v.total), `+${num(v.uploaded_in_period)} in ${periodLabel}`, can("videos.read") ? "#videos" : "")}
      ${m ? card("Open reports", num(m.open), `${num(m.high_priority)} high priority · ${num(m.unassigned)} unassigned`, "#moderation") : ""}
    </div>`);

    const small = [];
    small.push(`<div class="mini"><span>Verified accounts</span><strong>${num(u.verified)}</strong></div>`);
    small.push(`<div class="mini"><span>Restricted accounts</span><strong>${num(u.restricted)}</strong></div>`);
    small.push(`<div class="mini"><span>Suspended accounts</span><strong>${num(u.suspended)}</strong></div>`);
    small.push(`<div class="mini"><span>Removed videos</span><strong>${num(v.removed)}</strong></div>`);
    small.push(`<div class="mini"><span>Restricted videos</span><strong>${num(v.restricted)}</strong></div>`);
    small.push(`<div class="mini"><span>Videos awaiting review</span><strong>${num(v.awaiting_review)}</strong></div>`);
    if (m) small.push(`<div class="mini"><span>Escalated cases</span><strong>${num(m.escalated)}</strong></div>`);
    if (d.security) small.push(`<div class="mini"><span>Failed admin sign-ins (24h)</span><strong>${num(d.security.failed_24h)}</strong></div>`);
    sections.push(`<div class="mini-grid">${small.join("")}</div>`);

    const charts = [];
    if (d.userGrowth) charts.push(`<section class="panel"><h2>New users</h2>${bars(d.userGrowth, { label: "New users per day" })}</section>`);
    if (d.videoGrowth) charts.push(`<section class="panel"><h2>New videos</h2>${bars(d.videoGrowth, { label: "New videos per day" })}</section>`);
    if (d.reportTrend) charts.push(`<section class="panel"><h2>Reports received</h2>${bars(d.reportTrend, { label: "Reports per day" })}</section>`);
    if (charts.length) sections.push(`<div class="panel-grid">${charts.join("")}</div>`);

    const lower = [];
    if (d.finance) {
      const rev = d.finance.revenueByCurrency || [];
      lower.push(`<section class="panel"><h2>Revenue · ${periodLabel}</h2>
        ${rev.length ? rev.map((r) => `<div class="system-item"><span>${esc(r.currency)}</span><strong>${money(r.in_period || 0, r.currency)}
          <small class="muted"> · ${money(r.total || 0, r.currency)} all time</small></strong></div>`).join("") : UI.empty("No paid transactions yet")}
        <div class="system-item"><span>Pending payments</span><strong>${num(d.finance.pendingPayments)}</strong></div>
        <div class="system-item"><span>Failed payments</span><strong>${num(d.finance.failedInPeriod)}</strong></div>
        <p class="footnote">${esc(d.definitions?.revenue || "")}</p></section>`);
    }
    if (d.businesses) {
      const b = d.businesses;
      lower.push(`<section class="panel"><h2>Businesses</h2>
        <div class="system-item"><span>Registered</span><strong>${num(b.registered)}</strong></div>
        <div class="system-item"><span>Verified</span><strong>${num(b.verified)}</strong></div>
        <div class="system-item"><span>Listed in Discover</span><strong>${num(b.listed)}</strong></div>
        ${b.verification_open !== undefined ? `<div class="system-item"><span>Verification requests open</span><strong><a href="#verification">${num(b.verification_open)}</a></strong></div>` : ""}
        ${b.restricted_or_suspended ? `<div class="system-item"><span>Restricted or suspended</span><strong><a href="#businesses">${num(b.restricted_or_suspended)}</a></strong></div>` : ""}</section>`);
    }
    if (d.system) {
      const s = d.system;
      lower.push(`<section class="panel"><h2>System status</h2>
        <div class="system-item"><span>Galaxy API</span>${UI.pill(s.api, s.api === "up" ? "Up" : "Down")}</div>
        <div class="system-item"><span>Database</span>${UI.pill(s.database, s.database === "up" ? `Up · ${num(s.databaseLatencyMs)} ms` : "Down")}</div>
        <div class="system-item"><span>Server running for</span><strong>${formatUptime(s.uptimeSeconds)}</strong></div></section>`);
    }
    if (d.recentModeration) {
      lower.push(`<section class="panel"><h2>Recent moderation</h2>
        ${d.recentModeration.length ? `<ul class="feed">${d.recentModeration.map((r) => `<li><strong>${esc(words(r.action))}</strong>
          <span>${esc(r.target_type)} ${UI.short(r.target_id)}${r.reason ? ` · ${esc(r.reason)}` : ""}</span>
          <small>${esc(r.actor || "System")} · ${ago(r.created_at)}</small></li>`).join("")}</ul>` : UI.empty("No moderation actions yet")}</section>`);
    }
    if (d.recentAudit) {
      lower.push(`<section class="panel"><h2>Recent administrator activity</h2>
        <ul class="feed">${d.recentAudit.map((r) => `<li><strong>${esc(words(r.action))}</strong>
          <span>${r.target_type ? `${esc(r.target_type)} ${UI.short(r.target_id)}` : ""} ${r.outcome !== "success" ? UI.pill(r.outcome) : ""}</span>
          <small>${esc(r.actor || "System")} · ${ago(r.created_at)}</small></li>`).join("")}</ul>
        <a class="panel-link" href="#security?tab=audit">Open audit log →</a></section>`);
    }
    if (lower.length) sections.push(`<div class="panel-grid">${lower.join("")}</div>`);

    const notes = [d.definitions?.activeUsers, v.viewsNote, m?.appealsNote].filter(Boolean);

    el.innerHTML = `
      <div class="toolbar">
        <div class="segmented" role="group" aria-label="Period">
          ${[[1, "Today"], [7, "7 days"], [30, "30 days"], [90, "90 days"]].map(([n, l]) => `<button type="button" data-days="${n}" class="${n === days ? "active" : ""}" aria-pressed="${n === days}">${l}</button>`).join("")}
        </div>
        <span class="muted">Updated ${ago(d.generatedAt)} · <button type="button" class="link-button" id="refresh">Refresh</button></span>
      </div>
      ${sections.join("")}
      ${notes.length ? `<ul class="footnotes">${notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>` : ""}`;
    el.querySelectorAll("[data-days]").forEach((b) => b.addEventListener("click", () => { location.hash = `#overview?days=${b.dataset.days}`; }));
    el.querySelector("#refresh").addEventListener("click", () => { GalaxyAdminAPI.clearCache?.(); Console.reload(); });

    function formatUptime(seconds) {
      const s = Number(seconds) || 0;
      if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min`;
      if (s < 86400) return `${Math.round(s / 3600)} h`;
      return `${Math.round(s / 86400)} days`;
    }
  }
});
