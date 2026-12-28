// Technical Monitoring: live health, resource usage and recent server failures.
Console.register("monitoring", {
  title: "Technical monitoring",
  subtitle: "API, database, resource and error health",
  permission: "monitoring.read",
  async render(el) {
    const { esc, num, ago } = UI;
    el.innerHTML = `<div class="panel"><p class="muted">Loading system health…</p></div>`;
    const [health, log] = await Promise.all([
      GalaxyAdminAPI.get("/monitoring/health"),
      GalaxyAdminAPI.get("/monitoring/errors", { page: 1, limit: 30 })
    ]);
    const status = (value) => UI.pill(value, value === "up" || value === "ready" ? "Up" : "Down");
    const summary = log.summary || {};
    const errors = Array.isArray(log.errors) ? log.errors : [];
    const cards = [
      ["API", status(health.api)],
      ["Database", status(health.database)],
      ["Errors · 24 hours", num(summary.last_24h ?? health.errors?.errors24h)],
      ["Server errors · 24 hours", num(summary.server_errors_24h ?? health.errors?.serverErrors24h)],
      ["Memory · RSS", `${num(health.memoryMb?.rss)} MB`],
      ["Heap used", `${num(health.memoryMb?.heapUsed)} MB`],
      ["Database pool", `${num(health.pool?.idle)} idle / ${num(health.pool?.total)} total`],
      ["Waiting DB clients", num(health.pool?.waiting)]
    ];
    el.innerHTML = `
      <div class="stats-grid">${cards.map(([label, value]) => `<article class="stat-card"><span>${esc(label)}</span><h3>${value}</h3></article>`).join("")}</div>
      <section class="panel"><div class="panel-heading"><div><h2>Service health</h2><p class="muted">Process uptime: ${esc(String(health.uptimeSeconds || 0))} seconds · Node ${esc(health.node || "unknown")}</p></div><button class="btn btn-ghost" id="monitorRefresh" type="button">Refresh</button></div>
        <div class="system-item"><span>API service</span>${status(health.api)}</div>
        <div class="system-item"><span>PostgreSQL</span>${status(health.database)} ${health.databaseLatencyMs == null ? "" : `<small class="muted">${num(health.databaseLatencyMs)} ms</small>`}</div>
        <div class="system-item"><span>Connection pool</span><strong>${num(health.pool?.idle)} idle · ${num(health.pool?.waiting)} waiting</strong></div></section>
      <section class="panel"><div class="panel-heading"><div><h2>Recent server errors</h2><p class="muted">${num(summary.last_hour)} in the last hour · ${num(summary.last_24h)} in 24 hours</p></div></div>
        ${errors.length ? `<div class="table-wrap"><table><thead><tr><th>Time</th><th>Status</th><th>Request</th><th>Message</th><th>Duration</th></tr></thead><tbody>${errors.map((item) => `<tr><td>${esc(ago(item.created_at))}</td><td>${UI.pill(String(item.status_code), item.status_code >= 500 ? "Down" : "Warning")}</td><td><code>${esc(item.method)} ${esc(item.route)}</code><small class="muted">${esc(item.request_id)}</small></td><td>${esc(item.message)}</td><td>${num(item.duration_ms)} ms</td></tr>`).join("")}</tbody></table></div>` : UI.empty("No server errors recorded.")}</section>`;
    el.querySelector("#monitorRefresh").addEventListener("click", () => { GalaxyAdminAPI.clearCache?.(); Console.reload(); });
  }
});