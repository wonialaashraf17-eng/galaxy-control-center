// Galaxy Analytics Centre — aggregate reporting.
Console.register("analytics", {
  title: "Analytics Centre",
  subtitle: "Registrations, engagement and audience activity",
  permission: "analytics.read",
  async render(el, { query }) {
    const days = [7, 30, 90, 365].includes(Number(query.days)) ? Number(query.days) : 30;
    const { esc, num, bars } = UI;
    el.innerHTML = `
      <div class="toolbar">
        <div class="segmented" role="group" aria-label="Analytics date range">
          ${[[7,"7 days"],[30,"30 days"],[90,"90 days"],[365,"12 months"]].map(([n,label]) => `<button type="button" data-days="${n}" class="${n===days?"active":""}" aria-pressed="${n===days}">${label}</button>`).join("")}
        </div>
        <button type="button" class="btn btn-ghost btn-sm" id="analyticsRefresh">Refresh</button>
      </div>
      <div class="panel"><p class="muted">Loading platform analytics…</p></div>`;
    el.querySelectorAll("[data-days]").forEach((button) => button.addEventListener("click", () => {
      location.hash = `#analytics?days=${button.dataset.days}`;
    }));
    el.querySelector("#analyticsRefresh").addEventListener("click", () => {
      GalaxyAdminAPI.clearCache?.();
      Console.reload();
    });

    try {
      const data = await GalaxyAdminAPI.get("/analytics", { days });
      if (!el.isConnected) return;
      const s = data.summary || {};
      const card = (label, value, note = "") => `<article class="stat-card"><span>${esc(label)}</span><h3>${num(value)}</h3>${note ? `<small>${esc(note)}</small>` : ""}</article>`;
      const registrations = Array.isArray(data.registrations) ? data.registrations : [];
      const engagement = Array.isArray(data.engagement) ? data.engagement : [];
      const active = Array.isArray(data.dailyActive) ? data.dailyActive : [];
      const totalEngagement = Number(s.likes||0)+Number(s.comments||0)+Number(s.messages||0);
      const maxEngagement = Math.max(0,...engagement.map(x => Number(x.likes||0)+Number(x.comments||0)+Number(x.messages||0)));
      const engagementBars = engagement.length ? `<div class="bars" role="img" aria-label="Daily engagement actions"><div class="mini-grid">${engagement.slice(-14).map(row => `<div class="mini"><span>${esc(new Date(row.date).toLocaleDateString(undefined,{day:"numeric",month:"short"}))}</span><strong>${num(Number(row.likes||0)+Number(row.comments||0)+Number(row.messages||0))}</strong></div>`).join("")}</div></div>` : UI.empty("No engagement activity for this period");
      el.innerHTML = `
        <div class="toolbar">
          <div class="segmented" role="group" aria-label="Analytics date range">
            ${[[7,"7 days"],[30,"30 days"],[90,"90 days"],[365,"12 months"]].map(([n,label]) => `<button type="button" data-days="${n}" class="${n===days?"active":""}" aria-pressed="${n===days}">${label}</button>`).join("")}
          </div>
          <span class="muted">Updated ${esc(new Date(data.generatedAt).toLocaleString())} · <button type="button" class="link-button" id="analyticsRefresh">Refresh</button></span>
        </div>
        <div class="stats-grid">
          ${card("Total registered users",s.totalUsers)}
          ${card("New registrations",s.newUsers,`Selected ${days}-day period`)}
          ${card("Active users",s.activeUsers,`Accounts active in ${days} days`)}
          ${card("Returning users",s.returningUsers,`${num(s.returningShare)}% of active users`)}
        </div>
        <div class="stats-grid" style="margin-top:16px">
          ${card("Videos published",s.videosInPeriod,`${num(s.totalVideos)} total videos`)}
          ${card("Likes",s.likes)}
          ${card("Comments",s.comments)}
          ${card("Messages sent",s.messages)}
        </div>
        <div class="panel-grid" style="margin-top:18px">
          <section class="panel"><h2>Registration trends</h2><p class="muted">New accounts created each day</p>${bars(registrations,{label:"Daily registrations"})}</section>
          <section class="panel"><h2>Daily active users</h2><p class="muted">Distinct accounts with a sign-in or platform activity</p>${bars(active.map(x=>({date:x.date,total:x.total})),{label:"Daily active users"})}</section>
        </div>
        <section class="panel" style="margin-top:18px"><h2>Engagement activity</h2><p class="muted">${num(totalEngagement)} actions during this period</p>
          <div class="stats-grid">${card("Likes",s.likes)}${card("Comments",s.comments)}${card("Messages",s.messages)}</div>
          <div class="table-wrap"><table><thead><tr><th>Date</th><th>Likes</th><th>Comments</th><th>Messages</th><th>Videos</th></tr></thead><tbody>
            ${engagement.slice(-14).reverse().map(row=>`<tr><td>${esc(UI.date(row.date))}</td><td>${num(row.likes)}</td><td>${num(row.comments)}</td><td>${num(row.messages)}</td><td>${num(row.videos)}</td></tr>`).join("")}
          </tbody></table></div>
        </section>
        <p class="footnote">${esc(data.definitions?.activeUsers||"") } ${esc(data.definitions?.returningUsers||"")}</p>`;
      el.querySelectorAll("[data-days]").forEach((button) => button.addEventListener("click", () => {
        location.hash = `#analytics?days=${button.dataset.days}`;
      }));
      el.querySelector("#analyticsRefresh").addEventListener("click", () => {
        GalaxyAdminAPI.clearCache?.();
        Console.reload();
      });
    } catch (error) {
      if (el.isConnected) el.innerHTML = UI.failure(error, () => Console.reload());
    }
  }
});
