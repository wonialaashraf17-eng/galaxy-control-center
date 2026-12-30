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
    const now = Date.now();
    const imagekitUploaded = backupRuns.filter(x => x.imagekit_status === "uploaded");
    const imagekitFailed = backupRuns.filter(x => x.imagekit_status === "failed");
    const successfulBackups = backupRuns.filter(x => x.status === "success" && x.artifact_verified && x.completed_at);
    const latestSuccessfulBackup = successfulBackups.slice().sort((a,b) => new Date(b.completed_at) - new Date(a.completed_at))[0];
    const latestAgeHours = latestSuccessfulBackup ? Math.max(0, (now - new Date(latestSuccessfulBackup.completed_at).getTime()) / 3600000) : null;
    const nextExpiry = backupRuns.filter(x => x.artifact_verified && x.artifact_expires_at && new Date(x.artifact_expires_at).getTime() > now)
      .slice().sort((a,b) => new Date(a.artifact_expires_at) - new Date(b.artifact_expires_at))[0];
    const backupAlert = !latestSuccessfulBackup ? "No verified successful backup" : latestAgeHours > 30 ? "Backup overdue" : nextExpiry && (new Date(nextExpiry.artifact_expires_at).getTime() - now) < 6*3600000 ? "Artifact expires soon" : "Backup healthy";
    const ageLabel = hours => hours == null ? "Unknown" : hours < 1 ? Math.max(1, Math.round(hours*60)) + " min" : hours.toFixed(1) + " hours";
    const expiryLabel = value => {
      if (!value) return "Expiry unavailable";
      const diff = new Date(value).getTime() - now;
      if (!Number.isFinite(diff)) return "Expiry unavailable";
      if (diff <= 0) return "Expired";
      if (diff < 3600000) return "Expires in " + Math.max(1, Math.round(diff/60000)) + " min";
      if (diff < 86400000) return "Expires in " + (diff/3600000).toFixed(1) + " hours";
      return "Expires " + new Date(value).toLocaleString();
    };
    const backupRows = backupRuns.length
      ? '<div class="table-wrap"><table><thead><tr><th>Run</th><th>Status</th><th>Artifact</th><th>Artifact check</th><th>Size</th><th>Age</th><th>Retention</th><th>ImageKit</th><th>ImageKit size</th><th>Uploaded</th><th>Completed</th><th>Workflow</th></tr></thead><tbody>' +
        backupRuns.map(x => '<tr><td>#' + Number(x.run_number || 0) + '</td><td>' + esc(x.status) + '</td><td>' + esc(x.artifact_name || '—') + '</td><td>' + (x.artifact_verified ? '<strong>Verified</strong>' : 'Not verified') + '</td><td>' + (x.artifact_size_bytes ? fmt(x.artifact_size_bytes) : '—') + '</td><td>' + esc(x.completed_at ? ageLabel(Math.max(0,(now-new Date(x.completed_at).getTime())/3600000)) : '—') + '</td><td>' + esc(expiryLabel(x.artifact_expires_at)) + '</td><td>' + esc(x.imagekit_status || 'not reported') + '</td><td>' + (x.imagekit_size_bytes ? fmt(x.imagekit_size_bytes) : '—') + '</td><td>' + esc(x.imagekit_uploaded_at ? new Date(x.imagekit_uploaded_at).toLocaleString() : '—') + '</td><td>' + esc(x.completed_at ? new Date(x.completed_at).toLocaleString() : '—') + '</td><td>' + (x.run_url ? '<a href="' + esc(x.run_url) + '" target="_blank" rel="noopener noreferrer">Open run</a>' : '—') + '</td></tr>').join('') +
        '</tbody></table></div>'
      : '<p class="muted">No backup runs have been reported yet. Run the encrypted backup workflow after setup.</p>';
    const bars = history.map(x => '<div title="' + esc(new Date(x.bucket).toLocaleString()) + ': ' + Number(x.avg_latency_ms || 0) + ' ms" style="flex:1;min-width:5px;height:' + Math.max(3, Number(x.avg_latency_ms || 0) / max * 100) + '%;background:var(--accent,#8b7cf6);border-radius:4px 4px 0 0"></div>').join("");
    el.innerHTML = `
      <div class="stat-grid">
        <section class="panel"><p class="muted">Database relation size</p><h2>${fmt(bytes)}</h2><small class="muted">PostgreSQL tables and indexes</small></section>
        <section class="panel"><p class="muted">Persistent samples</p><h2>${history.reduce((n,x)=>n+Number(x.samples||0),0)}</h2><small class="muted">Last 7 days · hourly aggregates</small></section>
        <section class="panel"><p class="muted">Media provider</p><h2>${esc(media.provider)}</h2><small class="muted">Cloudinary: ${media.cloudinaryConfigured ? "configured" : "not configured"} · ImageKit: ${media.imagekitConfigured ? "configured" : "not configured"} · R2: ${media.r2Configured ? "configured" : "not configured"}</small></section>
        <section class="panel"><p class="muted">Backup inventory</p><h2>${backups.connected ? backupRuns.length + " recorded" : "Setup required"}</h2><small class="muted">${backupRuns.length ? (backupRuns.filter(x => x.artifact_verified).length + " GitHub artifacts verified · " + imagekitUploaded.length + " ImageKit copies uploaded · " + imagekitFailed.length + " ImageKit failures") : esc(backups.note || "Backup workflow status is not connected.")}</small></section>
      </div>
      <section class="panel"><div class="panel-heading"><div><h2>Database query latency</h2><p class="muted">Hourly average · previous 7 days</p></div></div>
        <div style="height:170px;display:flex;align-items:end;gap:4px;padding:12px 0">${bars || '<p class="muted">No persistent samples yet. Confirm the GalaxyDB health sampler is running.</p>'}</div>
      </section>
      <section class="panel"><h2>Largest database tables</h2>
        ${(db.tableSizes || []).length ? '<div class="table-wrap"><table><thead><tr><th>Table</th><th>Schema</th><th>Size</th></tr></thead><tbody>' + db.tableSizes.map(x=>'<tr><td>' + esc(x.table) + '</td><td>' + esc(x.schema) + '</td><td>' + fmt(x.bytes) + '</td></tr>').join("") + '</tbody></table></div>' : '<p class="muted">No table-size data available.</p>'}
      </section>
      <section class="panel"><h2>Backup age and retention</h2><p><strong>${esc(backupAlert)}</strong></p><p class="muted">Latest verified successful backup: ${esc(latestAgeHours == null ? "Unknown" : ageLabel(latestAgeHours))}. Alert threshold: 30 hours without a verified successful backup. Expiry warnings begin within 6 hours of the GitHub-reported artifact expiry.</p><p class="muted">${nextExpiry ? "Next artifact expiry: " + esc(expiryLabel(nextExpiry.artifact_expires_at)) : "No future artifact expiry is currently available in the recorded history."}</p></section>
      <section class="panel"><h2>Encrypted database backup history</h2><p class="muted">Each run tracks the primary GitHub artifact and secondary ImageKit encrypted copy independently.</p>${backupRows}</section>
      <section class="panel"><h2>Backup destination health</h2>
        <div class="stat-grid">
          <section class="panel"><p class="muted">GitHub primary destination</p><h2>${successfulBackups.length ? "Verified" : "Awaiting verification"}</h2><small class="muted">${successfulBackups.length} verified artifacts in the recorded history</small></section>
          <section class="panel"><p class="muted">ImageKit secondary destination</p><h2>${imagekitFailed.length ? "Check failures" : imagekitUploaded.length ? "Receiving copies" : "Awaiting first report"}</h2><small class="muted">${imagekitUploaded.length} successful uploads · ${imagekitFailed.length} failed uploads</small></section>
        </div>
      </section>
      <section class="panel"><h2>Media migration tracking</h2><p>Migration status: <strong>${esc(media.migration?.status || "unknown")}</strong></p><p class="muted">${esc(media.note || "Media inventory has not been connected.")}</p><p class="muted">This dashboard reports provider configuration only; it does not claim that Cloudinary media has been copied or verified.</p></section>
      <p class="footnote">Read-only infrastructure view. Last updated: ${esc(db.sampledAt || "unknown")}. Backup run history is shown when the Neon migration and workflow webhook are configured.</p>`;
  }
});
