// Technical Monitoring: live health, resource usage and recent server failures.
Console.register("monitoring", {
  title: "Technical monitoring",
  subtitle: "Live API, database, resource and error health",
  permission: "monitoring.read",
  async render(el, context = {}) {
    const page = context.id || "";
    if (!page) {
      el.innerHTML = `
        <div class="monitor-home-intro">
          <p class="muted">Technical operations</p>
          <h2>Monitoring workspace</h2>
          <p class="muted">Choose a monitoring area to inspect its dedicated tools and operational data.</p>
        </div>
        <div class="monitor-module-grid">
          <a class="monitor-module-card" href="#monitoring/system"><span class="monitor-module-icon">◈</span><strong>System overview</strong><small>Live API, database and service health</small><span class="monitor-module-arrow">Open →</span></a>
          <a class="monitor-module-card" href="#monitoring/performance"><span class="monitor-module-icon">⌁</span><strong>Live performance</strong><small>Latency, memory and performance trends</small><span class="monitor-module-arrow">Open →</span></a>
          <a class="monitor-module-card" href="#monitoring/database"><span class="monitor-module-icon">▤</span><strong>Database monitoring</strong><small>PostgreSQL health and connection pool</small><span class="monitor-module-arrow">Open →</span></a>
          <a class="monitor-module-card" href="#monitoring/api"><span class="monitor-module-icon">⇄</span><strong>API monitoring</strong><small>Request tracing and endpoint diagnostics</small><span class="monitor-module-arrow">Open →</span></a>
          <a class="monitor-module-card" href="#monitoring/errors"><span class="monitor-module-icon">!</span><strong>Error monitoring</strong><small>Recent failures and error intelligence</small><span class="monitor-module-arrow">Open →</span></a>
          <a class="monitor-module-card" href="#monitoring/incidents"><span class="monitor-module-icon">◷</span><strong>Incident management</strong><small>Open incidents, response and recovery history</small><span class="monitor-module-arrow">Open →</span></a>
          <a class="monitor-module-card" href="#monitoring/alerts"><span class="monitor-module-icon">♧</span><strong>Alerts &amp; escalation</strong><small>Triggered rules and critical alerts</small><span class="monitor-module-arrow">Open →</span></a>
          <a class="monitor-module-card" href="#monitoring/logs"><span class="monitor-module-icon">≡</span><strong>System logs</strong><small>Recent server failures and diagnostic traces</small><span class="monitor-module-arrow">Open →</span></a>
          <a class="monitor-module-card" href="#monitoring/push"><span class="monitor-module-icon">♧</span><strong>Device notifications</strong><small>Push subscriptions and notification preferences</small><span class="monitor-module-arrow">Open →</span></a>
        </div>`;
      return;
    }
    const { esc, num, ago } = UI;
    const history = [];
    let timer = null;
    let busy = false;
    const maxPoints = 60;
    const sampleMs = 30000;
    const fmtTime = (value) => new Date(value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    const value = (input) => Number.isFinite(Number(input)) ? Number(input) : null;

    function decodePushKey(base64) {
      const padded = String(base64 || "").replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(String(base64 || "").length / 4) * 4, "=");
      const raw = atob(padded);
      return Uint8Array.from(raw, character => character.charCodeAt(0));
    }

    function lineChart(title, subtitle, series, unit, id, labels = null) {
      const width = 720, height = 190, left = 42, right = 12, top = 14, bottom = 30;
      const plotW = width - left - right, plotH = height - top - bottom;
      const pointCount = Math.max(1, ...series.map(s => s.values.length));
      const all = series.flatMap(s => s.values.map(value)).filter(v => v !== null);
      let min = all.length ? Math.min(...all) : 0;
      let max = all.length ? Math.max(...all) : 1;
      if (min === max) { min = Math.max(0, min - 1); max += 1; }
      const pad = (max - min) * .12;
      min = Math.max(0, min - pad); max += pad;
      const x = index => left + (pointCount <= 1 ? plotW : index * plotW / (pointCount - 1));
      const y = v => top + (max - v) * plotH / (max - min);
      const grid = [0, 1, 2, 3].map(i => {
        const yy = top + i * plotH / 3;
        const label = (max - i * (max - min) / 3).toFixed(unit === "ms" ? 0 : 1);
        return `<line x1="${left}" y1="${yy}" x2="${width-right}" y2="${yy}" class="monitor-gridline"/><text x="${left-8}" y="${yy+4}" text-anchor="end" class="monitor-axis">${label}</text>`;
      }).join("");
      const paths = series.map((s, index) => {
        const points = s.values.map((v, i) => v === null ? null : [x(i), y(v)]).filter(Boolean);
        const d = points.map((p, i) => `${i ? "L" : "M"} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");
        return d ? `<path d="${d}" class="monitor-line monitor-line-${index}"/>` : "";
      }).join("");
      const first = labels?.length ? fmtTime(labels[0]) : history.length ? fmtTime(history[0].at) : "—";
      const last = labels?.length ? fmtTime(labels[labels.length-1]) : history.length ? fmtTime(history[history.length-1].at) : "—";
      const sampleCount = labels?.length ?? history.length;
      const legend = series.map((s, i) => `<span><i class="monitor-dot monitor-dot-${i}"></i>${esc(s.name)}</span>`).join("");
      return `<section class="panel monitor-chart"><div class="monitor-chart-head"><div><h2>${esc(title)}</h2><p class="muted">${esc(subtitle)}</p></div><div class="monitor-legend">${legend}</div></div>
        <div class="monitor-svg-wrap"><svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title)} chart" preserveAspectRatio="none">${grid}${paths}
        <text x="${left}" y="${height-7}" class="monitor-axis">${esc(first)}</text><text x="${width-right}" y="${height-7}" text-anchor="end" class="monitor-axis">${esc(last)}</text></svg></div>
        <p class="footnote">${labels ? "Historical window" : "Latest sample"} · ${sampleCount} samples · ${unit === "ms" ? "milliseconds" : unit === "MB" ? "megabytes" : unit === "count" ? "errors recorded" : "status (1 = up, 0 = down)"}</p></section>`;
    }

    function draw(health, log, intelligence, performance, alertData, incidentsData, pushConfig, pushPreferences) {
      const summary = log.summary || {};
      const errors = Array.isArray(log.errors) ? log.errors : [];
      const intel = intelligence.summary || {};
      const hourly = Array.isArray(intelligence.hourly) ? intelligence.hourly : [];
      const endpoints = Array.isArray(intelligence.topEndpoints) ? intelligence.topEndpoints : [];
      const perf = performance.summary || {};
      const perfHourly = Array.isArray(performance.hourly) ? performance.hourly : [];
      const slowEndpoints = Array.isArray(performance.slowestEndpoints) ? performance.slowestEndpoints : [];
      const comparison = performance.comparison || {};
      const activeAlerts = Array.isArray(alertData.alerts) ? alertData.alerts : [];
      const alertMetrics = alertData.metrics || {};
      const incidents = Array.isArray(incidentsData.incidents) ? incidentsData.incidents : [];
      const incidentSummary = incidentsData.summary || {};
      const apiUp = health.api === "up" || health.api === "ready";
      const dbUp = health.database === "connected" || health.database === "up" || health.database === "ready";
      const cards = [
        ["API", UI.pill(apiUp ? "Up" : "Down", apiUp ? "Up" : "Down")],
        ["Database", UI.pill(dbUp ? "Up" : "Down", dbUp ? "Up" : "Down")],
        ["API processing", `${num(health.apiLatencyMs)} ms`],
        ["Errors · 24 hours", num(summary.last_24h ?? health.errors?.errors24h)],
        ["Server errors · 24 hours", num(summary.server_errors_24h ?? health.errors?.serverErrors24h)],
        ["Memory · RSS", `${num(health.memoryMb?.rss)} MB`],
        ["Heap used", `${num(health.memoryMb?.heapUsed)} MB`],
        ["Database pool", `${num(health.pool?.idle)} idle / ${num(health.pool?.total)} total`],
        ["Waiting DB clients", num(health.pool?.waiting)],
        ["Open incidents", num(incidentSummary.open)],
        ["Active alerts", num(activeAlerts.length)]
      ];
      const overallHealthy = apiUp && dbUp && !activeAlerts.some(item => item.severity === "critical");
      const overallLabel = overallHealthy ? "All core services operational" : "Attention required";
      el.innerHTML = `
        <div class="monitor-livebar"><span><i class="monitor-live-dot"></i> Live sampling every 30 seconds</span><span id="monitorLastSample">Last sample: ${esc(fmtTime(history[history.length-1].at))}</span><button class="btn btn-ghost btn-sm" id="monitorRefresh" type="button">Refresh now</button></div>
        <section class="monitor-system-status ${overallHealthy ? "is-healthy" : "is-degraded"}" aria-live="polite">
          <div class="monitor-system-status-mark">${overallHealthy ? "✓" : "!"}</div>
          <div class="monitor-system-status-copy"><strong>${overallLabel}</strong><p>${overallHealthy ? "API and PostgreSQL are responding normally." : "Review service health, active alerts and open incidents below."}</p></div>
          <div class="monitor-system-status-meta"><span>API ${apiUp ? "Up" : "Down"}</span><span>Database ${dbUp ? "Up" : "Down"}</span><span>${num(incidentSummary.open)} open incidents</span></div>
        </section>
        <div class="stats-grid">${cards.map(([label, val]) => `<article class="stat-card"><span>${esc(label)}</span><h3>${val}</h3></article>`).join("")}</div>
        <div class="monitor-system-shortcuts" aria-label="Monitoring sections">
          <a href="#monitoring/performance">Performance <span>→</span></a>
          <a href="#monitoring/database">Database <span>→</span></a>
          <a href="#monitoring/api">API diagnostics <span>→</span></a>
          <a href="#monitoring/incidents">Incident response <span>→</span></a>
        </div>
        <div class="monitor-chart-grid">
          ${lineChart("Service availability", "API and PostgreSQL reachability · 1 = up, 0 = down", [
            { name: "API", values: history.map(p => p.api) },
            { name: "Database", values: history.map(p => p.database) }
          ], "status", "availability")}
          ${lineChart("API processing latency", "Time spent handling the platform-health check", [
            { name: "API processing", values: history.map(p => p.apiLatency) }
          ], "ms", "api-latency")}
          ${lineChart("Database latency", "PostgreSQL readiness query time", [
            { name: "Database latency", values: history.map(p => p.latency) }
          ], "ms", "latency")}
          ${lineChart("Server memory", "Process resident memory (RSS)", [
            { name: "RSS memory", values: history.map(p => p.memory) }
          ], "MB", "memory")}
          ${lineChart("Server error activity", "Errors recorded in the rolling last hour", [
            { name: "Errors · last hour", values: history.map(p => p.errors) }
          ], "count", "errors")}
        </div>
        <section class="panel"><div class="panel-heading"><div><h2>Service health</h2><p class="muted">Process uptime: ${esc(String(health.uptimeSeconds || 0))} seconds · Node ${esc(health.node || "unknown")}</p></div></div>
          <div class="system-item"><span>API service</span>${UI.pill(apiUp ? "Up" : "Down", apiUp ? "Up" : "Down")}</div>
          <div class="system-item"><span>PostgreSQL</span>${UI.pill(dbUp ? "Up" : "Down", dbUp ? "Up" : "Down")} ${health.databaseLatencyMs == null ? "" : `<small class="muted">${num(health.databaseLatencyMs)} ms</small>`}</div>
          <div class="system-item"><span>API processing</span><strong>${num(health.apiLatencyMs)} ms</strong></div>
          <div class="system-item"><span>Overall status</span>${UI.pill(health.status === "healthy" ? "Healthy" : "Degraded", health.status === "healthy" ? "Up" : "Warning")}</div>
          <div class="system-item"><span>Connection pool</span><strong>${num(health.pool?.idle)} idle · ${num(health.pool?.waiting)} waiting</strong></div></section>
        <section class="panel"><div class="panel-heading"><div><h2>Database diagnostics</h2><p class="muted">PostgreSQL connectivity, connection-pool pressure and query responsiveness</p></div>${UI.pill(dbUp ? "Connected" : "Unavailable", dbUp ? "Up" : "Down")}</div>
          <div class="monitor-db-status ${dbUp ? "is-healthy" : "is-degraded"}" role="status">
            <strong>${dbUp ? "PostgreSQL is reachable" : "PostgreSQL is unavailable"}</strong>
            <span>${dbUp ? "The platform health check confirms database connectivity." : "The latest health check could not confirm database connectivity."}</span>
          </div>
          <div class="monitor-db-metrics">
            <article class="monitor-db-metric"><span>Query latency</span><strong>${health.databaseLatencyMs == null ? "—" : num(health.databaseLatencyMs) + " ms"}</strong><small>Readiness query duration</small></article>
            <article class="monitor-db-metric"><span>Total pool connections</span><strong>${health.pool?.total == null ? "—" : num(health.pool.total)}</strong><small>Configured pool currently in use</small></article>
            <article class="monitor-db-metric"><span>Idle connections</span><strong>${health.pool?.idle == null ? "—" : num(health.pool.idle)}</strong><small>Available for incoming queries</small></article>
            <article class="monitor-db-metric"><span>Waiting clients</span><strong>${health.pool?.waiting == null ? "—" : num(health.pool.waiting)}</strong><small>Waiting to acquire a connection</small></article>
          </div>
          <div class="monitor-db-history">
            <h3>Database activity during this session</h3>
            <p class="muted">Samples refresh every 30 seconds while monitoring is open. History resets after reload.</p>
            <div class="monitor-chart-grid">
              ${lineChart("Database availability", "Reachability from platform-health samples · 1 = up, 0 = down", [{ name: "PostgreSQL", values: history.map(point => point.database) }], "status", "database-availability")}
              ${lineChart("Database query latency", "PostgreSQL readiness query duration", [{ name: "Query latency", values: history.map(point => point.latency) }], "ms", "database-latency")}
              ${lineChart("Waiting database clients", "Connection-pool clients waiting for an available connection", [{ name: "Waiting clients", values: history.map(point => point.dbWaiting) }], "clients", "database-waiting")}
            </div>
          </div>
          <p class="footnote">Connection-pool values are the snapshot exposed by the platform health endpoint. This page does not run administrative SQL or expose database records.</p>
        </section>
        <section class="panel"><div class="panel-heading"><div><h2>Recent server errors</h2><p class="muted">${num(summary.last_hour)} in the last hour · ${num(summary.last_24h)} in 24 hours</p></div></div>
          ${errors.length ? `<div class="table-wrap"><table><thead><tr><th>Time</th><th>Status</th><th>Request</th><th>Message</th><th>Duration</th></tr></thead><tbody>${errors.map(item => `<tr><td>${esc(ago(item.created_at))}</td><td>${UI.pill(`HTTP ${item.status_code}`, "Warning")}</td><td><code>${esc(item.method)} ${esc(item.route)}</code><small class="muted">${esc(item.request_id)}</small></td><td>${esc(item.message)}</td><td>${num(item.duration_ms)} ms</td></tr>`).join("")}</tbody></table></div>` : UI.empty("No server errors recorded.")}</section>
        <section class="panel"><div class="panel-heading"><div><h2>Device push notifications</h2><p class="muted">Receive Galaxy alerts on this phone, even when this dashboard is closed.</p></div>${UI.pill(pushConfig.enabled ? "Push ready" : "Setup required", pushConfig.enabled ? "Up" : "Warning")}</div>
          <div class="system-item"><span>Registered devices</span><strong>${num(pushConfig.devices)}</strong></div>
          <div class="system-item"><span>Browser permission</span><strong>${esc(typeof Notification === "undefined" ? "Unsupported" : Notification.permission)}</strong></div>
          <div class="monitor-push-actions">
            <button class="btn btn-primary" id="enablePush" type="button" ${pushConfig.enabled ? "" : "disabled"}>Enable on this device</button>
            <button class="btn btn-ghost" id="testPush" type="button" ${pushConfig.enabled ? "" : "disabled"}>Send test notification</button>
            <button class="btn btn-ghost" id="disablePush" type="button">Disable on this device</button>
          </div>
          <div class="system-item"><label><input type="checkbox" id="pushWarnings" ${pushPreferences.warnings ? "checked" : ""}> Warning notifications</label><label><input type="checkbox" id="pushCritical" ${pushPreferences.critical ? "checked" : ""}> Critical notifications</label></div>
          <p class="footnote" id="pushStatus">${pushConfig.enabled ? "Enable notifications from this phone. Your browser will ask for permission." : "Server setup is required before device notifications can be enabled. Add VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY to the Galaxy API environment."}</p>
        </section>
        <section class="panel"><div class="panel-heading"><div><h2>Automated performance alerts</h2><p class="muted">Rule-based checks · rolling 15-minute window · refreshed every 30 seconds</p></div>${UI.pill(activeAlerts.length ? `${activeAlerts.length} active` : "All clear", activeAlerts.some(item => item.severity === "critical") ? "Down" : activeAlerts.length ? "Warning" : "Up")}</div>
          <div class="stats-grid">
            <article class="stat-card"><span>Errors · 15m</span><h3>${num(alertMetrics.errors15m)}</h3></article>
            <article class="stat-card"><span>HTTP 5xx · 15m</span><h3>${num(alertMetrics.serverErrors15m)}</h3></article>
            <article class="stat-card"><span>Slow requests · 15m</span><h3>${num(alertMetrics.slowRequests15m)}</h3><small class="muted">At least 5,000 ms</small></article>
            <article class="stat-card"><span>Longest request · 15m</span><h3>${num(alertMetrics.maxDurationMs15m)} ms</h3></article>
          </div>
          ${activeAlerts.length ? `<div class="alert-list">${activeAlerts.map(item => `<article class="system-item" style="align-items:flex-start;gap:12px"><div style="min-width:0;flex:1"><strong>${esc(item.title)}</strong><p class="muted">${esc(item.detail)}</p></div>${UI.pill(item.severity === "critical" ? "Critical" : "Warning", item.severity === "critical" ? "Down" : "Warning")}</article>`).join("")}</div>` : UI.empty("No alert rules are currently triggered. Monitoring checks continue automatically.")}
          <p class="footnote">Rules: 5+ HTTP 5xx errors in 15 minutes; 3+ failed requests lasting at least 5 seconds; any failed request at least 30 seconds; or an error count at least twice the previous 15-minute window (minimum 5 current errors). Warnings and critical alerts are sent to subscribed devices according to your notification preferences; email and SMS delivery are not configured.</p>
        </section>
        <section class="panel"><div class="panel-heading"><div><h2>Incident history</h2><p class="muted">Persistent record of operational alerts and their recovery · latest 50</p></div>${UI.pill(`${num(incidentSummary.open)} open`, Number(incidentSummary.open) ? "Warning" : "Up")}</div>
          <div class="stats-grid">
            <article class="stat-card"><span>Total incidents</span><h3>${num(incidentSummary.total)}</h3></article>
            <article class="stat-card"><span>Currently open</span><h3>${num(incidentSummary.open)}</h3></article>
            <article class="stat-card"><span>Resolved</span><h3>${num(incidentSummary.resolved)}</h3></article>
            <article class="stat-card"><span>Critical incidents</span><h3>${num(incidentSummary.critical)}</h3></article>
          </div>
          ${incidents.length ? `<div class="table-wrap monitor-incidents-wrap"><table class="monitor-incidents-table" aria-label="Operational incident history"><thead><tr><th>Incident</th><th>Severity</th><th>Status</th><th>Occurrences</th><th>First seen</th><th>Last seen / resolved</th><th>Response &amp; timeline</th></tr></thead><tbody>
            ${incidents.map(item => `<tr><td><strong>${esc(item.title)}</strong><small class="muted">${esc(item.detail)}</small></td><td>${UI.pill(item.severity === "critical" ? "Critical" : "Warning", item.severity === "critical" ? "Down" : "Warning")}</td><td>${UI.pill(item.status === "open" ? "Open" : "Resolved", item.status === "open" ? "Warning" : "Up")}<small class="muted">${item.acknowledged_at ? "Acknowledged" : "Awaiting acknowledgement"}${item.assigned_to ? " · Assigned" : ""}${item.escalated_at ? " · Escalated" : ""}</small></td><td>${num(item.occurrences)}</td><td>${esc(ago(item.first_seen))}</td><td>${esc(item.status === "resolved" && item.resolved_at ? ago(item.resolved_at) : ago(item.last_seen))}</td><td>${item.status === "open" ? `<div class="monitor-push-actions"><button class="btn btn-ghost btn-sm incident-response" data-action="acknowledge" data-id="${esc(item.id)}" type="button">Acknowledge</button><button class="btn btn-ghost btn-sm incident-response" data-action="${item.assigned_to ? "unassign" : "assign_to_me"}" data-id="${esc(item.id)}" type="button">${item.assigned_to ? "Unassign" : "Assign to me"}</button></div>` : `<button class="btn btn-ghost btn-sm incident-response" data-action="reopen" data-id="${esc(item.id)}" type="button">Reopen incident</button>`}<textarea class="form-input incident-note" data-id="${esc(item.id)}" rows="2" maxlength="2000" placeholder="${item.status === "open" ? "Investigation or recovery note…" : "Recovery verification / lessons learned…"}"></textarea><button class="btn btn-primary btn-sm incident-response" data-action="note" data-id="${esc(item.id)}" type="button">Save ${item.status === "open" ? "note" : "recovery note"}</button><button class="btn btn-ghost btn-sm incident-history" data-id="${esc(item.id)}" type="button">Timeline</button></td></tr>`).join("")}
          </tbody></table></div>` : UI.empty(incidentsData.unavailable ? "Incident history is temporarily unavailable. The rest of Technical Monitoring is still active; check the API/database logs for the incidents endpoint." : "No incidents have been recorded yet. New alert events and recoveries will appear here automatically.")}
          <div id="incidentResponseStatus" class="footnote" role="status" aria-live="polite"></div><div id="incidentTimeline" class="panel" hidden></div>
          <section class="incident-policy" aria-labelledby="incidentPolicyTitle">
            <div class="panel-heading"><div><h3 id="incidentPolicyTitle">Incident management, response &amp; recovery</h3><p class="muted">How Galaxy protects the response process and preserves operational history.</p></div></div>
            <div class="incident-policy-grid">
              <article class="incident-policy-item"><h4>Administrator response</h4><p>Authorized technical administrators can acknowledge, assign and document open incidents. Resolved incidents can be reopened for further investigation by providing a required reason. Every action is recorded in the incident timeline.</p></article>
              <article class="incident-policy-item"><h4>Automatic critical escalation</h4><p>Critical incidents that remain unacknowledged for five minutes are automatically escalated once. The escalation is recorded in the timeline, and notifications are sent to subscribed administrators.</p></article>
              <article class="incident-policy-item"><h4>Reopening &amp; recovery</h4><p>Reopened incidents remain open for investigation and review. When the underlying alert becomes active again, automatic alert monitoring and recovery resume. Previous response notes and incident history are preserved.</p></article>
              <article class="incident-policy-item"><h4>Audit &amp; accountability</h4><p>Acknowledgements, assignments, investigation notes, recovery records, escalations and reopening actions are retained in chronological order to support traceability and accountability.</p></article>
            </div>
          </section>
        </section>
        <section class="panel">
          <div class="panel-heading"><div><h2>Request tracing &amp; root cause analysis</h2><p class="muted">Search failed requests by request ID, endpoint or error message · last 30 days</p></div></div>
          <div class="monitor-push-actions"><input class="form-input" id="traceSearchQuery" type="search" maxlength="100" placeholder="Request ID, endpoint or error message…" aria-label="Search request traces"><button class="btn btn-primary" id="traceSearchButton" type="button">Search traces</button><button class="btn btn-ghost" id="traceClearButton" type="button">Clear</button></div>
          <p class="footnote">Use the request ID returned in a failed API response or the X-Request-Id response header. Select a result to inspect its diagnostic stack and nearby failures.</p>
          <div id="traceResults" class="muted">Loading recent failed requests…</div>
          <div id="traceDetail" style="display:none"></div>
        </section>
        <section class="panel"><div class="panel-heading"><div><h2>Performance trends</h2><p class="muted">Response times recorded with failed requests · 24-hour view</p></div></div>
          <div class="monitor-performance-live" aria-label="Current performance snapshot">
            <div class="monitor-performance-live-head"><div><h3>Live resource snapshot</h3><p class="muted">Current platform-health sample · updates every 30 seconds</p></div>${UI.pill("Live sample", "Up")}</div>
            <div class="monitor-performance-metrics">
              <article class="monitor-performance-metric"><span>API processing</span><strong>${num(health.apiLatencyMs)} <small>ms</small></strong><em>Health endpoint processing time</em></article>
              <article class="monitor-performance-metric"><span>Memory · RSS</span><strong>${num(health.memoryMb?.rss)} <small>MB</small></strong><em>Resident process memory</em></article>
              <article class="monitor-performance-metric"><span>Heap used</span><strong>${num(health.memoryMb?.heapUsed)} <small>MB</small></strong><em>Node.js heap in use</em></article>
              <article class="monitor-performance-metric"><span>Database pool</span><strong>${num(health.pool?.idle)} / ${num(health.pool?.total)}</strong><em>Idle connections / total</em></article>
              <article class="monitor-performance-metric"><span>Waiting DB clients</span><strong>${num(health.pool?.waiting)}</strong><em>Clients waiting for a connection</em></article>
              <article class="monitor-performance-metric"><span>Database latency</span><strong>${num(health.databaseLatencyMs)} <small>ms</small></strong><em>PostgreSQL readiness query</em></article>
            </div>
          </div>
          <div class="monitor-performance-history">
            <h3>Session performance history</h3>
            <p class="muted">Samples collected while this page is open. History resets after a page reload.</p>
            <div class="monitor-chart-grid">
              ${lineChart("API processing latency", "Platform-health request processing time", [{ name: "API processing", values: history.map(point => point.apiLatency) }], "ms", "performance-api")}
              ${lineChart("Server memory", "Resident memory (RSS)", [{ name: "RSS memory", values: history.map(point => point.memory) }], "MB", "performance-memory")}
              ${lineChart("Database latency", "PostgreSQL readiness query time", [{ name: "Database latency", values: history.map(point => point.latency) }], "ms", "performance-database")}
            </div>
          </div>
          <div class="stats-grid">
            <article class="stat-card"><span>Recorded failures · 24h</span><h3>${num(perf.recorded_failures_24h)}</h3></article>
            <article class="stat-card"><span>Slow failures · 24h</span><h3>${num(perf.slow_requests_24h)}</h3><small class="muted">At least 1,000 ms</small></article>
            <article class="stat-card"><span>Average duration</span><h3>${num(perf.average_ms_24h)} ms</h3></article>
            <article class="stat-card"><span>95th percentile</span><h3>${num(perf.p95_ms_24h)} ms</h3></article>
            <article class="stat-card"><span>Longest recorded</span><h3>${num(perf.max_ms_24h)} ms</h3></article>
            <article class="stat-card"><span>Recent vs prior 6h</span><h3>${comparison.changePercent == null ? "Not enough data" : `${comparison.changePercent > 0 ? "+" : ""}${num(comparison.changePercent)}%`}</h3><small class="muted">${esc(comparison.direction || "insufficient_data")}</small></article>
          </div>
          <div class="monitor-chart-grid">${lineChart("Failed-request latency", "Average and p95 duration grouped by hour", [
            { name: "Average", values: perfHourly.map(item => value(item.average_ms)) },
            { name: "P95", values: perfHourly.map(item => value(item.p95_ms)) }
          ], "ms", "performance-latency", perfHourly.map(item => item.hour))}</div>
          <h3>Slowest affected endpoints</h3>
          ${slowEndpoints.length ? `<div class="table-wrap" style="max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch"><table style="min-width:680px;table-layout:fixed"><thead><tr><th style="width:38%">Endpoint</th><th>Failures</th><th>Average</th><th>P95</th><th>Maximum</th></tr></thead><tbody>${slowEndpoints.map(item => `<tr><td style="min-width:230px"><code style="white-space:normal;overflow-wrap:anywhere">${esc(item.method)} ${esc(item.route)}</code></td><td>${num(item.recorded_failures)}</td><td>${num(item.average_ms)} ms</td><td>${num(item.p95_ms)} ms</td><td>${num(item.max_ms)} ms</td></tr>`).join("")}</tbody></table></div>` : UI.empty("No timed failures recorded in the last 7 days.")}
          <p class="footnote">These measurements come from recorded failed requests, not all successful API traffic. They help prioritize investigation but are not a complete endpoint latency/SLA measurement.</p>
        </section>
        <section class="panel"><div class="panel-heading"><div><h2>Error intelligence</h2><p class="muted">Aggregated failure patterns · last 24 hours, with endpoint breakdown over 7 days</p></div></div>
          <div class="stats-grid">
            <article class="stat-card"><span>Total errors · 24h</span><h3>${num(intel.total_24h)}</h3></article>
            <article class="stat-card"><span>Server errors · 24h</span><h3>${num(intel.server_errors_24h)}</h3></article>
            <article class="stat-card"><span>Client errors · 24h</span><h3>${num(intel.client_errors_24h)}</h3></article>
            <article class="stat-card"><span>Affected requests</span><h3>${num(intel.affected_requests)}</h3></article>
            <article class="stat-card"><span>Average duration</span><h3>${num(intel.average_duration_ms)} ms</h3></article>
            <article class="stat-card"><span>95th percentile</span><h3>${num(intel.p95_duration_ms)} ms</h3></article>
          </div>
          <div class="monitor-chart-grid">${lineChart("Hourly error trend", "Error counts grouped by hour · last 24 hours", [
            { name: "All errors", values: hourly.map(item => value(item.errors)) },
            { name: "Server errors", values: hourly.map(item => value(item.server_errors)) }
          ], "count", "error-intelligence")}</div>
          <h3>Most affected endpoints</h3>
          ${endpoints.length ? `<div class="table-wrap" style="max-width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch"><table style="min-width:720px;table-layout:fixed"><thead><tr><th style="width:36%">Endpoint</th><th>Status</th><th>Occurrences</th><th>Avg duration</th><th>Last seen</th></tr></thead><tbody>${endpoints.map(item => `<tr><td style="width:36%;min-width:220px"><code style="white-space:normal;overflow-wrap:anywhere;word-break:normal">${esc(item.method)} ${esc(item.route)}</code></td><td style="min-width:90px">${UI.pill(`HTTP ${item.status_code}`, "Warning")}</td><td style="min-width:100px">${num(item.occurrences)}</td><td style="min-width:115px">${num(item.average_duration_ms)} ms</td><td style="min-width:110px">${esc(ago(item.last_seen))}</td></tr>`).join("")}</tbody></table></div>` : UI.empty("No errors recorded in the last 7 days.")}
          <p class="footnote">This view groups errors by endpoint and status code. It deliberately excludes stack traces, IP addresses and raw error messages.</p>
        </section>
        <p class="footnote">Charts show samples collected during this dashboard session. They reset when the page is reloaded; long-term history requires persistent metrics storage.</p>`;
      const pagePanels = {
        system: ["Service health"],
        performance: ["Performance trends"],
        database: ["Database diagnostics"],
        api: ["Request tracing & root cause analysis"],
        errors: ["Recent server errors", "Error intelligence"],
        incidents: ["Incident history"],
        alerts: ["Automated performance alerts"],
        logs: ["Recent server errors", "Request tracing & root cause analysis"],
        push: ["Device push notifications"]
      };
      const allowed = pagePanels[page] || pagePanels.system;
      el.querySelectorAll(":scope > .panel").forEach(panel => {
        const heading = panel.querySelector(".panel-heading h2")?.textContent.trim() || "";
        panel.style.display = allowed.some(name => heading.includes(name)) ? "" : "none";
      });
      el.querySelectorAll(":scope > .monitor-chart-grid, :scope > .stats-grid").forEach(node => {
        node.style.display = page === "system" ? "" : "none";
      });
      const livebar = el.querySelector(":scope > .monitor-livebar");
      if (livebar) {
        const back = document.createElement("a");
        back.className = "btn btn-ghost btn-sm";
        back.href = "#monitoring";
        back.textContent = "← Monitoring";
        livebar.prepend(back);
      }
      const incidentStatus = el.querySelector("#incidentResponseStatus");
      const incidentTimeline = el.querySelector("#incidentTimeline");
      el.querySelectorAll(".incident-response").forEach(button => button.addEventListener("click", async () => {
        const id = button.dataset.id;
        const action = button.dataset.action;
        let note = action === "note" ? el.querySelector(`.incident-note[data-id="${id}"]`)?.value.trim() || "" : "";
        if (action === "reopen") {
          note = window.prompt("Why are you reopening this incident? (3–500 characters)", "")?.trim() || "";
          if (note.length < 3 || note.length > 500) {
            if (incidentStatus) incidentStatus.textContent = "Reopening cancelled. Enter a reason between 3 and 500 characters.";
            return;
          }
        }
        button.disabled = true;
        try {
          await GalaxyAdminAPI.send("POST", `/monitoring/incidents/${encodeURIComponent(id)}/response`, { action, note });
          if (incidentStatus) incidentStatus.textContent = action === "note" ? "Response note saved." : action === "reopen" ? "Incident reopened. Its previous history and notes were preserved." : "Incident response updated.";
          await sample(true);
        } catch (error) {
          if (incidentStatus) incidentStatus.textContent = error.message || "Could not update incident.";
        } finally { button.disabled = false; }
      }));
      el.querySelectorAll(".incident-history").forEach(button => button.addEventListener("click", async () => {
        button.disabled = true;
        try {
          const data = await GalaxyAdminAPI.get(`/monitoring/incidents/${encodeURIComponent(button.dataset.id)}/actions`);
          const rows = Array.isArray(data.actions) ? data.actions : [];
          if (incidentTimeline) {
            incidentTimeline.hidden = false;
            incidentTimeline.innerHTML = `<h3>Incident response timeline</h3>${rows.length ? rows.map(item => `<article class="system-item"><div><strong>${esc(item.action.replace(/_/g," "))}</strong><p class="muted">${esc(item.note || "No note")} · ${esc(ago(item.created_at))}</p></div></article>`).join("") : UI.empty("No response actions recorded yet.")}`;
          }
        } catch (error) {
          if (incidentStatus) incidentStatus.textContent = error.message || "Could not load incident timeline.";
        } finally { button.disabled = false; }
      }));
      const traceInput = el.querySelector("#traceSearchQuery");
      const traceResults = el.querySelector("#traceResults");
      const traceDetail = el.querySelector("#traceDetail");
      async function loadTraces(query = "") {
        if (traceResults) traceResults.textContent = "Searching request traces…";
        if (traceDetail) { traceDetail.style.display = "none"; traceDetail.textContent = ""; }
        try {
          const data = await GalaxyAdminAPI.get("/monitoring/request-traces", { q: query, limit: 25 });
          const rows = Array.isArray(data.traces) ? data.traces : [];
          if (!rows.length) { traceResults.innerHTML = UI.empty("No failed requests found in the last 30 days."); return; }
          traceResults.innerHTML = "<div class=\"table-wrap\"><table style=\"min-width:650px\"><thead><tr><th>Request ID</th><th>Endpoint / error</th><th>Status</th><th>Duration</th><th>Time</th></tr></thead><tbody>" + rows.map(item => "<tr><td><button type=\"button\" class=\"btn btn-ghost btn-sm trace-open\" data-trace-id=\"" + esc(item.request_id) + "\"><code>" + esc(item.request_id) + "</code></button></td><td><code>" + esc(item.method + " " + item.route) + "</code><small class=\"muted\">" + esc(item.message) + "</small></td><td>" + UI.pill("HTTP " + item.status_code, item.status_code >= 500 ? "Down" : "Warning") + "</td><td>" + num(item.duration_ms) + " ms</td><td>" + esc(ago(item.created_at)) + "</td></tr>").join("") + "</tbody></table></div>";
          traceResults.querySelectorAll(".trace-open").forEach(button => button.addEventListener("click", async () => {
            button.disabled = true;
            try {
              const detail = await GalaxyAdminAPI.get("/monitoring/request-traces/" + encodeURIComponent(button.dataset.traceId));
              const t = detail.trace || {};
              traceDetail.style.display = "block";
              traceDetail.innerHTML = "<div class=\"panel\" style=\"margin-top:16px\"><h3>Request investigation</h3><p><strong>Request ID:</strong> <code>" + esc(t.requestId) + "</code></p><p><strong>Endpoint:</strong> <code>" + esc(t.method + " " + t.route) + "</code></p><p><strong>Status:</strong> HTTP " + num(t.statusCode) + " · <strong>Duration:</strong> " + num(t.durationMs) + " ms</p><p><strong>Occurred:</strong> " + esc(new Date(t.createdAt).toLocaleString()) + "</p><p><strong>Error:</strong> " + esc(t.message) + "</p><h4>Diagnostic stack</h4><pre style=\"white-space:pre-wrap;overflow-wrap:anywhere;max-height:360px;overflow:auto\"></pre><h4>Nearby failures on this endpoint</h4><ul></ul></div>";
              traceDetail.querySelector("pre").textContent = t.stack || "No stack trace was recorded.";
              traceDetail.querySelector("ul").innerHTML = (detail.related || []).map(item => "<li><code>" + esc(item.request_id) + "</code> · HTTP " + num(item.status_code) + " · " + num(item.duration_ms) + " ms · " + esc(ago(item.created_at)) + "</li>").join("") || "<li>No nearby failures.</li>";
            } catch (error) { traceDetail.style.display = "block"; traceDetail.textContent = error.message || "Could not load request trace."; }
            finally { button.disabled = false; }
          }));
        } catch (error) { traceResults.textContent = error.message || "Could not search request traces."; }
      }
      el.querySelector("#traceSearchButton")?.addEventListener("click", () => loadTraces(traceInput?.value.trim() || ""));
      el.querySelector("#traceClearButton")?.addEventListener("click", () => { if (traceInput) traceInput.value = ""; loadTraces(""); });
      loadTraces("");
      el.querySelector("#monitorRefresh").addEventListener("click", () => sample(true));
      const pushStatus = el.querySelector("#pushStatus");
      const setPushStatus = (message) => { if (pushStatus) pushStatus.textContent = message; };
      const currentPreferences = () => ({
        warnings: Boolean(el.querySelector("#pushWarnings")?.checked),
        critical: Boolean(el.querySelector("#pushCritical")?.checked)
      });
      const saveSubscription = async (subscription) => GalaxyAdminAPI.send("POST", "/monitoring/push/subscriptions", {
        subscription: subscription.toJSON(),
        ...currentPreferences()
      });
      el.querySelector("#enablePush")?.addEventListener("click", async (event) => {
        const button = event.currentTarget;
        button.disabled = true;
        try {
          if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
            throw new Error("This browser does not support web push notifications.");
          }
          const permission = await Notification.requestPermission();
          if (permission !== "granted") throw new Error("Notification permission was not granted.");
          const registration = await navigator.serviceWorker.register("/service-worker.js");
          const existing = await registration.pushManager.getSubscription();
          const subscription = existing || await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: decodePushKey(pushConfig.publicKey)
          });
          await saveSubscription(subscription);
          setPushStatus("This phone is registered. Use Send test notification to check delivery.");
          await sample(true);
        } catch (error) {
          setPushStatus(error.message || "Could not enable notifications.");
        } finally { button.disabled = false; }
      });
      el.querySelector("#testPush")?.addEventListener("click", async (event) => {
        const button = event.currentTarget;
        button.disabled = true;
        try {
          const result = await GalaxyAdminAPI.send("POST", "/monitoring/push/test", {});
          setPushStatus(result.sent ? "Test notification sent to your registered device." : "The test notification could not be delivered.");
        } catch (error) { setPushStatus(error.message || "Test notification failed."); }
        finally { button.disabled = false; }
      });
      el.querySelector("#disablePush")?.addEventListener("click", async (event) => {
        const button = event.currentTarget;
        button.disabled = true;
        try {
          const registration = await navigator.serviceWorker.getRegistration("/");
          const subscription = await registration?.pushManager.getSubscription();
          if (subscription) {
            await GalaxyAdminAPI.send("DELETE", "/monitoring/push/subscriptions", { endpoint: subscription.endpoint });
            await subscription.unsubscribe();
          }
          setPushStatus("Notifications are disabled on this phone.");
          await sample(true);
        } catch (error) { setPushStatus(error.message || "Could not disable notifications."); }
        finally { button.disabled = false; }
      });
      const preferenceHandler = async () => {
        try {
          const registration = await navigator.serviceWorker.getRegistration("/");
          const subscription = await registration?.pushManager.getSubscription();
          if (subscription) {
            await saveSubscription(subscription);
            setPushStatus("Notification preferences saved.");
          }
        } catch (error) { setPushStatus(error.message || "Could not save notification preferences."); }
      };
      el.querySelector("#pushWarnings")?.addEventListener("change", preferenceHandler);
      el.querySelector("#pushCritical")?.addEventListener("change", preferenceHandler);

    }

    async function sample(redraw = true) {
      if (busy || !el.isConnected) return;
      busy = true;
      try {
        GalaxyAdminAPI.clearCache?.();
        const [health, log, intelligence, performance, alertData, incidentsData, pushConfig] = await Promise.all([
          GalaxyAdminAPI.get("/monitoring/platform-health"),
          GalaxyAdminAPI.get("/monitoring/errors", { page: 1, limit: 30 }),
          GalaxyAdminAPI.get("/monitoring/error-intelligence"),
          GalaxyAdminAPI.get("/monitoring/performance-trends"),
          GalaxyAdminAPI.get("/monitoring/performance-alerts"),
          GalaxyAdminAPI.get("/monitoring/incidents", { limit: 50 }).catch((error) => ({ incidents: [], summary: {}, unavailable: true, error: error.message })),
          GalaxyAdminAPI.get("/monitoring/push/config")
        ]);
        if (!el.isConnected) return;
        const apiUp = health.api === "up" || health.api === "ready";
        const dbUp = health.database === "connected" || health.database === "up" || health.database === "ready";
        history.push({
          at: Date.now(),
          api: apiUp ? 1 : 0,
          database: dbUp ? 1 : 0,
          apiLatency: value(health.apiLatencyMs),
          latency: value(health.databaseLatencyMs),
          memory: value(health.memoryMb?.rss),
          dbWaiting: value(health.pool?.waiting),
          errors: value(log.summary?.last_hour)
        });
        if (history.length > maxPoints) history.shift();
        if (redraw) {
          const registration = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration("/") : null;
          const subscription = await registration?.pushManager.getSubscription();
          const saved = subscription ? await GalaxyAdminAPI.get("/monitoring/push/config") : pushConfig;
          draw(health, log, intelligence, performance, alertData, incidentsData, saved, saved.preferences || { warnings: true, critical: true });
        }
      } catch (error) {
        if (!el.isConnected) return;
        if (!history.length) {
          el.innerHTML = UI.failure(error, () => sample(true));
        } else {
          const note = el.querySelector("#monitorLastSample");
          if (note) note.textContent = "Latest sample failed · " + (error.message || "request error");
        }
      } finally {
        busy = false;
      }
    }

    el.innerHTML = `<div class="panel"><p class="muted">Loading live monitoring data…</p></div>`;
    await sample(true);
    if (!el.isConnected) return;
    timer = setInterval(() => {
      if (!el.isConnected) { clearInterval(timer); return; }
      sample(true);
    }, sampleMs);
  }
});
