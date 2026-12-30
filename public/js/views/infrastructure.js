Console.register("infrastructure", {
  title: "Infrastructure",
  subtitle: "Persistent database, backup and media operations",
  permission: "monitoring.read",
  async render(el) {
    el.innerHTML = '<section class="panel"><p class="muted">Loading infrastructure analytics…</p></section>';
    const data = await GalaxyAdminAPI.get("/infrastructure/overview");
    const db = data.database || {};
    const media = data.media || {};
    const backups = data.backups || {};
    const bytes = Number(db.totalRelationBytes || 0);
    const fmt = n => {
      n = Number(n || 0);
      if (n < 1024) return n + " B";
      const units = ["KB","MB","GB","TB"]; let i = -1;
      do { n /= 1024; i++; } while (n >= 1024 && i < units.length - 1);
      return n.toFixed(1) + " " + units[i];
    };
    const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
    const history = Array.isArray(db.history) ? db.history : [];
    const max = Math.max(1, ...history.map(x => Number(x.avg_latency_ms || 0)));
    const backupRuns = Array.isArray(backups.events) ? backups.events : [];
    const backupRows = backupRuns.length
      ? '<div class="table-wrap"><table><thead><tr><th>Run</th><th>Status</th><th>Artifact</th><th>Artifact check</th><th>Size</th><th>Completed</th><th>Workflow</th></tr></thead><tbody>' +
        backupRuns.map(x => '<tr><td>#' + Number(x.run_number || 0) + '</td><td>' + esc(x.status) + '</td><td>' + esc(x.artifact_name || '—') + '</td><td>' + (x.artifact_verified ? '<strong>Verified</strong>' : 'Not verified') + '</td><td>' + (x.artifact_size_bytes ? fmt(x.artifact_size_bytes) : '—') + '</td><td>' + esc(x.completed_at ? new Date(x.completed_at).toLocaleString() : '—') + '</td><td>' + (x.run_url ? '<a href="' + esc(x.run_url) + '" target="_blank" rel="noopener noreferrer">Open run</a>' : '—') + '</td></tr>').join('') +
        '</tbody></table></div>'
      : '<p class="muted">No backup runs have been reported yet. Run the encrypted backup workflow after setup.</p>';
    const bars = history.map(x => '<div title="' + esc(new Date(x.bucket).toLocaleString()) + ': ' + Number(x.avg_latency_ms || 0) + ' ms" style="flex:1;min-width:5px;height:' + Math.max(3, Number(x.avg_latency_ms || 0) / max * 100) + '%;background:var(--accent,#8b7cf6);border-radius:4px 4px 0 0"></div>').join("");
    el.innerHTML = `
      <div class="stat-grid">
        <section class="panel"><p class="muted">Database relation size</p><h2>${fmt(bytes)}</h2><small class="muted">PostgreSQL tables and indexes</small></section>
        <section class="panel"><p class="muted">Persistent samples</p><h2>${history.reduce((n,x)=>n+Number(x.samples||0),0)}</h2><small class="muted">Last 7 days · hourly aggregates</small></section>
        <section class="panel"><p class="muted">Media provider</p><h2>${esc(media.provider)}</h2><small class="muted">Cloudinary: ${media.cloudinaryConfigured ? "configured" : "not configured"} · ImageKit: ${media.imagekitConfigured ? "configured" : "not configured"} · R2: ${media.r2Configured ? "configured" : "not configured"}</small></section>
        <section class="panel"><p class="muted">Backup inventory</p><h2>${backups.connected ? backupRuns.length + " recorded" : "Setup required"}</h2><small class="muted">${backupRuns.length ? (backupRuns.filter(x => x.artifact_verified).length + " of " + backupRuns.length + " recorded runs have verified artifacts. GitHub Actions manages artifact retention; expiry is checked in the next monitoring step.") : esc(backups.note || "Backup workflow status is not connected.")}</small></section>
      </div>
      <section class="panel"><div class="panel-heading"><div><h2>Database query latency</h2><p class="muted">Hourly average · previous 7 days</p></div></div>
        <div style="height:170px;display:flex;align-items:end;gap:4px;padding:12px 0">${bars || '<p class="muted">No persistent samples yet. Confirm the GalaxyDB health sampler is running.</p>'}</div>
      </section>
      <section class="panel"><h2>Largest database tables</h2>
        ${(db.tableSizes || []).length ? '<div class="table-wrap"><table><thead><tr><th>Table</th><th>Schema</th><th>Size</th></tr></thead><tbody>' + db.tableSizes.map(x=>'<tr><td>' + esc(x.table) + '</td><td>' + esc(x.schema) + '</td><td>' + fmt(x.bytes) + '</td></tr>').join("") + '</tbody></table></div>' : '<p class="muted">No table-size data available.</p>'}
      </section>
      <section class="panel"><h2>Encrypted database backup history</h2><p class="muted">Latest workflow outcomes recorded by Galaxy. Artifact retention is managed by GitHub Actions.</p>${backupRows}</section>
      <section class="panel"><h2>Media migration tracking</h2><p>Migration status: <strong>${esc(media.migration?.status || "unknown")}</strong></p><p class="muted">${esc(media.note || "Media inventory has not been connected.")}</p><p class="muted">This dashboard reports provider configuration only; it does not claim that Cloudinary media has been copied or verified.</p></section>
      <p class="footnote">Read-only infrastructure view. Last updated: ${esc(db.sampledAt || "unknown")}. Backup run history is shown when the Neon migration and workflow webhook are configured.</p>`;
  }
});
