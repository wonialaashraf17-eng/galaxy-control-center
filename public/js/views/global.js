// Global launch and operations: communication, live, creators, monetization,
// marketplace, internationalization, control and production readiness.
Console.register("global", {
  title: "Global Platform",
  subtitle: "Launch capabilities and release operations",
  permission: "settings.read",
  async render(el) {
    const { esc, num, ago, pill, words } = UI;
    let data;
    try {
      data = await GalaxyAdminAPI.get("/global-platform/overview");
    } catch (error) {
      el.innerHTML = UI.failure(error);
      return;
    }

    const phases = data.phases || [
      { key: "communication", title: "Communication", detail: "Voice notes, calls and group conversations", status: "partial" },
      { key: "live", title: "Galaxy Live", detail: "Livestreaming, co-hosting and live gifts", status: "planned" },
      { key: "creator", title: "Creator Studio", detail: "Analytics, subscriptions, tips and publishing", status: "partial" },
      { key: "monetization", title: "Galaxy Monetization", detail: "Advertising, revenue sharing and payouts", status: "partial" },
      { key: "marketplace", title: "Galaxy Marketplace", detail: "Listings, orders, sellers and transactions", status: "planned" },
      { key: "expansion", title: "Global Expansion", detail: "Languages, low-data mode and accessibility", status: "in_progress" },
      { key: "control", title: "Control Center", detail: "Unified reporting, security and infrastructure", status: "partial" },
      { key: "readiness", title: "Launch Readiness", detail: "Load, security, recovery and compatibility checks", status: "planned" }
    ];

    el.innerHTML = `
      <div class="global-heading">
        <div><span class="social-eyebrow">GALAXY WORLD RELEASE</span><h2>Global platform roadmap</h2><p>Track feature readiness and control launch gates across Galaxy.</p></div>
        <button class="btn btn-ghost" type="button" id="globalRefresh">↻ Refresh</button>
      </div>
      <div class="stats-grid">
        ${[
          ["Ready", data.summary?.ready || 0, "Release-ready capabilities"],
          ["In progress", data.summary?.in_progress || 0, "Current implementation work"],
          ["Partial", data.summary?.partial || 0, "Available behind controlled rollout"],
          ["Planned", data.summary?.planned || 0, "Not yet production-ready"]
        ].map(([label, value, note]) => `<article class="stat-card"><span>${esc(label)}</span><h3>${num(value)}</h3><small>${esc(note)}</small></article>`).join("")}
      </div>
      <section class="panel social-panel">
        <h2>Release capabilities</h2>
        <div class="table-wrap"><table class="table"><thead><tr><th>Capability</th><th>Scope</th><th>Status</th><th>Environment</th><th></th></tr></thead><tbody>
          ${phases.map((phase) => `
            <tr>
              <td><strong>${esc(phase.title)}</strong><small>${esc(phase.detail || "")}</small></td>
              <td>${esc(words(phase.key))}</td>
              <td>${pill(phase.status, words(phase.status))}</td>
              <td>${esc(data.environment || "production")}</td>
              <td>
                ${phase.status !== "ready" ? `<button class="btn btn-ghost" type="button" data-phase="${esc(phase.key)}" data-status="ready">Mark ready</button>` : `<button class="btn btn-warn" type="button" data-phase="${esc(phase.key)}" data-status="partial">Recheck</button>`}
              </td>
            </tr>`).join("")}
        </tbody></table></div>
      </section>
      <div class="panel-grid">
        <section class="panel">
          <h2>Launch gates</h2>
          ${(data.gates || [
            ["Load testing", "pending"], ["Security testing", "pending"], ["Disaster recovery", "pending"],
            ["Device compatibility", "pending"], ["Regional data review", "pending"], ["Production audit", "pending"]
          ]).map(([label, status]) => `<div class="system-item"><span>${esc(label)}</span>${pill(status, words(status))}</div>`).join("")}
        </section>
        <section class="panel">
          <h2>Operational notes</h2>
          <ul class="feed">${(data.notes || [
            "Provider revenue is counted only after verified webhook events.",
            "Live and marketplace rollouts require human moderation and abuse controls.",
            "International launch requires regional legal, privacy and accessibility review."
          ]).map((note) => `<li><span>${esc(note)}</span></li>`).join("")}</ul>
          <small class="muted">Updated ${ago(data.updatedAt)}</small>
        </section>
      </div>`;

    el.querySelector("#globalRefresh")?.addEventListener("click", () => Console.reload());
    el.querySelectorAll("[data-phase]").forEach((button) => button.addEventListener("click", async () => {
      const reason = await UI.dialog({
        title: `Update ${button.closest("tr").querySelector("strong").textContent}`,
        fields: [UI.reasonField("Release note")],
        confirm: "Update status",
        tone: "primary",
        onSubmit: (fields) => GalaxyAdminAPI.send("PATCH", `/global-platform/phases/${encodeURIComponent(button.dataset.phase)}`, {
          status: button.dataset.status,
          reason: fields.reason
        })
      });
      if (reason) { UI.toast("Release status updated"); Console.reload(); }
    }));
  }
});
