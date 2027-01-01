// Phase 2: Social ecosystem administration.
Console.register("social", {
  title: "Social Ecosystem",
  subtitle: "Groups, communities, discovery, hashtags and recommendations",
  permission: "moderation.read",
  async render(el, { query }) {
    let tab = ["overview", "groups", "communities", "discovery", "hashtags", "recommendations"].includes(query.tab)
      ? query.tab
      : "overview";
    const { esc, num, ago, pill, words } = UI;

    el.innerHTML = `
      <div class="social-heading">
        <div>
          <span class="social-eyebrow">PHASE 2 · SOCIAL ECOSYSTEM</span>
          <h2>Community health</h2>
          <p>Manage connected communities and the discovery signals that surface content across Galaxy.</p>
        </div>
        <button class="btn btn-ghost" type="button" id="socialRefresh">↻ Refresh</button>
      </div>
      <div class="segmented social-tabs" role="tablist" aria-label="Social ecosystem areas">
        ${[
          ["overview", "Overview"], ["groups", "Groups"], ["communities", "Communities"],
          ["discovery", "Discovery"], ["hashtags", "Hashtags"], ["recommendations", "Recommendations"]
        ].map(([value, label]) => `
          <button type="button" role="tab" data-tab="${value}" aria-selected="${value === tab}" class="${value === tab ? "active" : ""}">
            ${label}
          </button>`).join("")}
      </div>
      <div id="socialContent" class="social-content">${UI.loading()}</div>`;

    el.querySelectorAll("[data-tab]").forEach((button) => {
      button.addEventListener("click", () => {
        tab = button.dataset.tab;
        Console.setQuery({ tab: button.dataset.tab });
        renderTab(button.dataset.tab);
      });
    });
    el.querySelector("#socialRefresh").addEventListener("click", () => {
      GalaxyAdminAPI.clearCache?.();
      renderTab(tab);
    });

    async function renderTab(activeTab) {
      const box = el.querySelector("#socialContent");
      box.innerHTML = UI.loading();
      el.querySelectorAll("[data-tab]").forEach((button) => {
        const active = button.dataset.tab === activeTab;
        button.classList.toggle("active", active);
        button.setAttribute("aria-selected", String(active));
      });
      try {
        const data = await GalaxyAdminAPI.get(`/social/${activeTab === "overview" ? "overview" : activeTab}`, { limit: 50 });
        box.innerHTML =
          activeTab === "overview" ? renderOverview(data) :
          activeTab === "groups" ? renderGroups(data) :
          activeTab === "communities" ? renderCommunities(data) :
          activeTab === "discovery" ? renderDiscovery(data) :
          activeTab === "hashtags" ? renderHashtags(data) :
          renderRecommendations(data);
        bindActions(box);
      } catch (error) {
        box.innerHTML = UI.failure(error, () => renderTab(activeTab));
      }
    }

    function renderOverview(data) {
      const d = data?.social || data || {};
      const cards = [
        ["Groups", d.groups?.total, d.groups?.active_in_period ? `+${num(d.groups.active_in_period)} active` : "All registered groups", "#social?tab=groups"],
        ["Communities", d.communities?.total, d.communities?.open_reports ? `${num(d.communities.open_reports)} open reports` : "Community directory", "#social?tab=communities"],
        ["Tracked hashtags", d.hashtags?.total, d.hashtags?.trending ? `${num(d.hashtags.trending)} trending` : "Trend monitor", "#social?tab=hashtags"],
        ["Discovery items", d.discovery?.items, d.discovery?.updated_at ? `Updated ${ago(d.discovery.updated_at)}` : "Curated results", "#social?tab=discovery"]
      ];
      const cardsHtml = cards.map(([label, value, note, href]) => `
        <a class="stat-card" href="${href}">
          <span>${esc(label)}</span><h3>${num(value)}</h3>${note ? `<small>${esc(note)}</small>` : ""}
        </a>`).join("");

      const health = d.health || {};
      const healthHtml = [
        ["Recommended items", health.recommendations],
        ["Paused recommendations", health.paused_recommendations],
        ["Restricted groups", health.restricted_groups],
        ["Restricted communities", health.restricted_communities],
        ["Muted hashtags", health.muted_hashtags]
      ].map(([label, value]) => `<div class="mini"><span>${esc(label)}</span><strong>${num(value)}</strong></div>`).join("");

      const activity = d.recent_activity || d.activity || [];
      return `
        <div class="stats-grid">${cardsHtml}</div>
        <div class="mini-grid">${healthHtml}</div>
        <section class="panel social-panel">
          <h2>Recent ecosystem activity</h2>
          ${activity.length ? `<ul class="feed">${activity.map((item) => `
            <li>
              <strong>${esc(words(item.action || item.type || "Update"))}</strong>
              <span>${esc(item.target_name || item.target_type || "")}${item.reason ? ` · ${esc(item.reason)}` : ""}</span>
              <small>${esc(item.actor || "System")} · ${ago(item.created_at)}</small>
            </li>`).join("")}</ul>` : UI.empty("No ecosystem activity yet")}
        </section>`;
    }

    function renderGroups(data) {
      const groups = data?.groups || data?.items || [];
      return renderDirectory({
        title: "Groups",
        subtitle: "Moderate membership communities and group visibility.",
        empty: "No groups found",
        items: groups,
        kind: "group",
        columns: [
          ["Name", (item) => item.name || item.title || "Untitled group"],
          ["Owner", (item) => item.owner_name ? `@${item.owner_name}` : "—"],
          ["Members", (item) => num(item.member_count)],
          ["Status", (item) => pill(item.status || "active", words(item.status || "active"))],
          ["Updated", (item) => ago(item.updated_at)]
        ]
      });
    }

    function renderCommunities(data) {
      const communities = data?.communities || data?.items || [];
      return renderDirectory({
        title: "Communities",
        subtitle: "Review community status, categories and reported activity.",
        empty: "No communities found",
        items: communities,
        kind: "community",
        columns: [
          ["Name", (item) => item.name || item.title || "Untitled community"],
          ["Category", (item) => item.category ? words(item.category) : "Uncategorized"],
          ["Members", (item) => num(item.member_count)],
          ["Reports", (item) => num(item.open_report_count)],
          ["Status", (item) => pill(item.status || "active", words(item.status || "active"))]
        ]
      });
    }

    function renderDiscovery(data) {
      const items = data?.items || data?.discovery || [];
      return `
        <section class="panel social-panel">
          <div class="row-between"><div><h2>Discovery feed</h2><p class="muted">Live ranking candidates and editorial overrides.</p></div><span class="muted">${num(items.length)} items</span></div>
          ${items.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Content</th><th>Type</th><th>Score</th><th>Reason</th><th>Status</th><th></th></tr></thead><tbody>
            ${items.map((item) => `<tr>
              <td><strong>${esc(item.title || item.name || item.caption || "Untitled")}</strong><small>${esc(item.id || "")}</small></td>
              <td>${esc(words(item.target_type || item.type || "content"))}</td>
              <td>${num(item.score)}</td>
              <td>${esc(item.reason || "—")}</td>
              <td>${pill(item.status || "active", words(item.status || "active"))}</td>
              <td><button class="btn btn-ghost" type="button" data-social-action="remove-discovery" data-id="${esc(item.id)}">Remove</button></td>
            </tr>`).join("")}</tbody></table></div>` : UI.empty("No discovery items are configured")}
        </section>`;
    }

    function renderHashtags(data) {
      const hashtags = data?.hashtags || data?.items || [];
      return `
        <section class="panel social-panel">
          <div class="row-between"><div><h2>Hashtags</h2><p class="muted">Monitor volume, trends and visibility restrictions.</p></div><span class="muted">${num(hashtags.length)} tracked</span></div>
          ${hashtags.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Hashtag</th><th>Posts</th><th>Trend</th><th>Status</th><th></th></tr></thead><tbody>
            ${hashtags.map((tag) => {
              const name = tag.name || tag.tag || tag.hashtag || "";
              return `<tr>
                <td><strong>#${esc(name.replace(/^#/, ""))}</strong></td>
                <td>${num(tag.post_count)}</td>
                <td>${tag.trend_direction ? esc(words(tag.trend_direction)) : "—"}</td>
                <td>${pill(tag.status || "active", words(tag.status || "active"))}</td>
                <td><button class="btn btn-ghost" type="button" data-social-action="${tag.status === "muted" ? "unmute" : "mute"}-hashtag" data-id="${esc(tag.id || name)}">${tag.status === "muted" ? "Unmute" : "Mute"}</button></td>
              </tr>`;
            }).join("")}</tbody></table></div>` : UI.empty("No hashtags found")}
        </section>`;
    }

    function renderRecommendations(data) {
      const items = data?.recommendations || data?.items || [];
      return `
        <section class="panel social-panel">
          <div class="row-between"><div><h2>Recommendations</h2><p class="muted">Control creators, communities and topics in recommendation surfaces.</p></div><span class="muted">${num(items.length)} rules</span></div>
          ${items.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Target</th><th>Surface</th><th>Weight</th><th>Status</th><th></th></tr></thead><tbody>
            ${items.map((item) => `<tr>
              <td><strong>${esc(item.name || item.target_name || "Untitled")}</strong><small>${esc(item.target_id || "")}</small></td>
              <td>${esc(words(item.surface || "recommendations"))}</td>
              <td>${num(item.weight)}</td>
              <td>${pill(item.status || "active", words(item.status || "active"))}</td>
              <td><button class="btn btn-warn" type="button" data-social-action="${item.status === "paused" ? "resume" : "pause"}-recommendation" data-id="${esc(item.id)}">${item.status === "paused" ? "Resume" : "Pause"}</button></td>
            </tr>`).join("")}</tbody></table></div>` : UI.empty("No recommendation rules found")}
        </section>`;
    }

    function renderDirectory({ title, subtitle, empty, items, kind, columns }) {
      return `
        <section class="panel social-panel">
          <div class="row-between"><div><h2>${esc(title)}</h2><p class="muted">${esc(subtitle)}</p></div><span class="muted">${num(items.length)} results</span></div>
          ${items.length ? `<div class="table-wrap"><table class="table"><thead><tr>${columns.map(([label]) => `<th>${esc(label)}</th>`).join("")}<th></th></tr></thead><tbody>
            ${items.map((item) => `<tr>${columns.map(([, value]) => `<td>${value(item)}</td>`).join("")}<td>
              <button class="btn btn-ghost" type="button" data-social-action="${item.status === "active" ? "restrict" : "restore"}-${kind}" data-id="${esc(item.id)}">${item.status === "active" ? "Restrict" : "Restore"}</button>
            </td></tr>`).join("")}</tbody></table></div>` : UI.empty(empty)}
        </section>`;
    }

    function bindActions(box) {
      box.querySelectorAll("[data-social-action]").forEach((button) => {
        button.addEventListener("click", async () => {
          const action = button.dataset.socialAction;
          const id = button.dataset.id;
          const confirmations = {
            "restrict-group": ["Restrict group", "Group", "Restrict"],
            "restore-group": ["Restore group", "Group", "Restore"],
            "restrict-community": ["Restrict community", "Community", "Restrict"],
            "restore-community": ["Restore community", "Community", "Restore"],
            "mute-hashtag": ["Mute hashtag", "Hashtag", "Mute"],
            "unmute-hashtag": ["Unmute hashtag", "Hashtag", "Unmute"],
            "remove-discovery": ["Remove discovery item", "Discovery item", "Remove"],
            "pause-recommendation": ["Pause recommendation", "Recommendation", "Pause"],
            "resume-recommendation": ["Resume recommendation", "Recommendation", "Resume"]
          };
          const [title, bodyLabel, confirm] = confirmations[action] || ["Update social item", "Item", "Update"];
          const reason = await UI.dialog({
            title,
            body: `<p class="muted">${esc(bodyLabel)} ID: <code>${esc(id)}</code></p>`,
            fields: [UI.reasonField("Reason")],
            confirm,
            tone: ["restrict-group", "restrict-community", "mute-hashtag", "remove-discovery", "pause-recommendation"].includes(action) ? "warn" : "primary",
            onSubmit: (fields) => GalaxyAdminAPI.send("POST", "/social/action", {
              action,
              target_id: id,
              reason: fields.reason
            })
          });
          if (reason) {
            UI.toast(`${bodyLabel} updated`);
            GalaxyAdminAPI.clearCache?.();
            renderTab(tab);
          }
        });
      });
    }

    renderTab(tab);
  }
});
