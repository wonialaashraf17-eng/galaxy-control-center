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
      let phaseThree = null;
      let phaseThreeError = "";
      try { phaseThree = await GalaxyAdminAPI.get("/analytics/phase-three", { days }); }
      catch (error) { phaseThreeError = error.message || "Phase Three analytics could not be loaded."; }
      let phaseFour = null;
      let phaseFourError = "";
      try { phaseFour = await GalaxyAdminAPI.get("/analytics/phase-four", { days }); }
      catch (error) { phaseFourError = error.message || "Phase Four analytics could not be loaded."; }
      let phaseFive = null;
      let phaseFiveError = "";
      try { phaseFive = await GalaxyAdminAPI.get("/analytics/phase-five", { days }); }
      catch (error) { phaseFiveError = error.message || "Phase Five intelligence could not be loaded."; }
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
          <span class="muted">Updated ${esc(new Date(data.generatedAt).toLocaleString())} · <button type="button" class="link-button" id="analyticsRefresh">Refresh</button> · <button type="button" class="link-button" id="analyticsExport">Export CSV</button></span>
        </div>
        <div class="stats-grid">
          ${card("Total registered users",s.totalUsers)}
          ${card("New registrations",s.newUsers,`Selected ${days}-day period`)}
          ${card("Active users",s.activeUsers,`Accounts active in ${days} days`)}
          ${card("Returning users (period proxy)",s.returningUsers,`${num(s.returningShare)}% of active users`)}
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
        <div class="panel-grid" style="margin-top:18px">
          <section class="panel"><h2>Cohort retention</h2><p class="muted">Share of each weekly signup cohort active in the 24-hour Day 1, Day 7 and Day 30 windows.</p>
            <div class="table-wrap"><table><thead><tr><th>Signup week</th><th>Users</th><th>Day 1</th><th>Day 7</th><th>Day 30</th></tr></thead><tbody>
              ${(data.retention||[]).map(row=>`<tr><td>${esc(UI.date(row.cohort_week))}</td><td>${num(row.cohort_size)}</td><td>${row.day1==null?"—":num(row.day1)+"%"}</td><td>${row.day7==null?"—":num(row.day7)+"%"}</td><td>${row.day30==null?"—":num(row.day30)+"%"}</td></tr>`).join("") || '<tr><td colspan="5">No cohort data yet</td></tr>'}
            </tbody></table></div>
          </section>
          <section class="panel"><h2>Geographic distribution</h2><p class="muted">Business listings and their activity by country — not personal audience location.</p>
            <div class="table-wrap"><table><thead><tr><th>Country</th><th>Businesses</th><th>Events</th><th>Viewers</th></tr></thead><tbody>
              ${(data.geography||[]).map(row=>`<tr><td>${esc(row.country)}</td><td>${num(row.businesses)}</td><td>${num(row.events)}</td><td>${num(row.unique_viewers)}</td></tr>`).join("") || '<tr><td colspan="4">No geographic business data yet</td></tr>'}
            </tbody></table></div>
          </section>
        </div>
        <section class="panel" style="margin-top:18px"><h2>Top content</h2><p class="muted">Videos published during the selected period, ranked by likes and comments in that period.</p>
          <div class="table-wrap"><table><thead><tr><th>Video</th><th>Creator</th><th>Likes</th><th>Comments</th></tr></thead><tbody>
            ${(data.topContent||[]).map(row=>`<tr><td>${esc(row.caption||"(no caption)")}</td><td>@${esc(row.username)}</td><td>${num(row.likes)}</td><td>${num(row.comments)}</td></tr>`).join("") || '<tr><td colspan="4">No video activity in this period</td></tr>'}
          </tbody></table></div>
        </section>
        <section class="panel" style="margin-top:18px"><h2>Platform health</h2><p class="muted">Live API/database probe at report generation.</p>
          <div class="stats-grid">
            <article class="stat-card"><span>API</span><h3>${esc(data.system?.api||"—")}</h3></article>
            <article class="stat-card"><span>Database</span><h3>${esc(data.system?.database||"—")}</h3></article>
            <article class="stat-card"><span>Database latency</span><h3>${data.system?.databaseLatencyMs==null?"—":num(data.system.databaseLatencyMs)+" ms"}</h3></article>
            <article class="stat-card"><span>Process uptime</span><h3>${data.system?.uptimeSeconds==null?"—":Math.floor(data.system.uptimeSeconds/3600)+"h"}</h3></article>
          </div>
        </section>
        <section class="panel" style="margin-top:18px">
          <h2>Revenue intelligence</h2>
          <p class="muted">Successful Mobile Money receipts and paid Stripe business boosts. Values are kept separate by currency.</p>
          ${phaseThreeError ? UI.failure(new Error(phaseThreeError), () => Console.reload()) : !phaseThree?.finance ? '<p class="muted">Finance analytics requires the finance.read permission.</p>' : `
            <div class="stats-grid">${phaseThree.finance.revenueByCurrency.map(row=>`<article class="stat-card"><span>${esc(row.currency)} revenue</span><h3>${num(row.period)} ${esc(row.currency)}</h3><small>Lifetime: ${num(row.lifetime)} · ${num(row.transactions)} transactions</small></article>`).join("") || '<p class="muted">No successful receipts in the current data.</p>'}</div>
            <div class="table-wrap"><table><thead><tr><th>Date</th><th>Currency</th><th>Revenue</th></tr></thead><tbody>
              ${phaseThree.finance.daily.slice(-14).reverse().map(row=>`<tr><td>${esc(UI.date(row.date))}</td><td>${esc(row.currency||"—")}</td><td>${num(row.revenue)}</td></tr>`).join("")}
            </tbody></table></div>
            <div class="table-wrap"><table><thead><tr><th>Payment status</th><th>Transactions</th></tr></thead><tbody>
              ${phaseThree.finance.paymentStates.map(row=>`<tr><td>${esc(row.status)}</td><td>${num(row.total)}</td></tr>`).join("") || '<tr><td colspan="2">No payment records in this period</td></tr>'}
            </tbody></table></div>`}
        </section>
        <div class="panel-grid" style="margin-top:18px">
          <section class="panel"><h2>Acquisition and profile setup</h2><p class="muted">Current profile completeness proxy — not a tracked onboarding conversion funnel.</p>
            ${phaseThreeError ? '<p class="muted">Additional analytics unavailable.</p>' : `
              <div class="stats-grid">
                ${card("Registered accounts",phaseThree?.acquisition?.registered)}
                ${card("Profiles with avatar",phaseThree?.acquisition?.avatar_added)}
                ${card("Profiles with bio",phaseThree?.acquisition?.bio_added)}
                ${card("Avatar and bio complete",phaseThree?.acquisition?.profile_basics_complete)}
              </div>
              <p class="muted">${num(phaseThree?.acquisition?.registrations_in_period)} new registrations in this period; ${num(phaseThree?.acquisition?.new_users_with_avatar)} already have an avatar.</p>`}
          </section>
          <section class="panel"><h2>Audience activity</h2><p class="muted">Daily active accounts across sign-ins and platform activity.</p>
            ${phaseThreeError ? '<p class="muted">Additional analytics unavailable.</p>' : bars((phaseThree?.audience||[]).map(row=>({date:row.day,total:row.active_users})),{label:"Daily active audience"})}
          </section>
        </div>
        <section class="panel" style="margin-top:18px"><h2>Moderation intelligence</h2>
          ${phaseThreeError ? '<p class="muted">Additional analytics unavailable.</p>' : !phaseThree?.moderation ? '<p class="muted">Moderation analytics requires the moderation.read permission.</p>' : `
            <div class="stats-grid">
              ${card("Reports received",phaseThree.moderation.reports_total)}
              ${card("Open cases",phaseThree.moderation.open)}
              ${card("Escalated cases",phaseThree.moderation.escalated)}
              ${card("Resolved / closed",phaseThree.moderation.resolved_or_closed)}
              ${card("Average resolution (hours)",phaseThree.moderation.avg_resolution_hours)}
            </div>
            <div class="table-wrap"><table><thead><tr><th>Report reason</th><th>Count</th></tr></thead><tbody>
              ${phaseThree.moderation.topReasons.map(row=>`<tr><td>${esc(row.reason)}</td><td>${num(row.total)}</td></tr>`).join("") || '<tr><td colspan="2">No reports in this period</td></tr>'}
            </tbody></table></div>`}
        </section>
        <section class="panel" style="margin-top:18px"><h2>User Growth &amp; Activation</h2>
          <p class="muted">Track signup cohort milestones, known acquisition sources and creator activity.</p>
          ${phaseFourError ? UI.failure(new Error(phaseFourError), () => Console.reload()) : ''}
          ${phaseFour ? `
            <h3>Activation milestones</h3>
            <p class="muted">${esc(phaseFour.funnel?.note || "")}</p>
            <div class="stats-grid">
              ${(phaseFour.funnel?.steps || []).map(step => card(step.label, step.users, `${num(step.conversion)}% of registered cohort`)).join("")}
            </div>
            <h3 style="margin-top:20px">Acquisition sources</h3>
            <p class="muted">${esc(phaseFour.acquisition?.note || "")}</p>
            <div class="table-wrap"><table><thead><tr><th>Source</th><th>Signups</th></tr></thead><tbody>
              ${(phaseFour.acquisition?.sources || []).map(row => `<tr><td>${esc(row.source)}</td><td>${num(row.signups)}</td></tr>`).join("") || '<tr><td colspan="2">No signups in this period</td></tr>'}
            </tbody></table></div>
            <h3 style="margin-top:20px">Creator leaderboard</h3>
            <p class="muted">${esc(phaseFour.definitions?.creatorScore || "")}</p>
            <div class="table-wrap"><table><thead><tr><th>Creator</th><th>Videos</th><th>Likes</th><th>Comments</th><th>Followers</th></tr></thead><tbody>
              ${(phaseFour.creators || []).map(row => `<tr><td>@${esc(row.username)}</td><td>${num(row.videos)}</td><td>${num(row.likes)}</td><td>${num(row.comments)}</td><td>${num(row.followers)}</td></tr>`).join("") || '<tr><td colspan="5">No creator activity in this period</td></tr>'}
            </tbody></table></div>
            <h3 style="margin-top:20px">Period-over-period growth</h3>
            <p class="muted">${esc(phaseFour.definitions?.growth || "")}</p>
            <div class="table-wrap"><table><thead><tr><th>Metric</th><th>Selected period</th><th>Previous period</th><th>Change</th></tr></thead><tbody>
              ${(phaseFour.comparison || []).map(row => `<tr><td>${esc(row.metric)}</td><td>${num(row.current_period)}</td><td>${num(row.previous_period)}</td><td>${row.change_percent == null ? "—" : (Number(row.change_percent) > 0 ? "+" : "") + num(row.change_percent) + "%"}</td></tr>`).join("") || '<tr><td colspan="4">No comparison data</td></tr>'}
            </tbody></table></div>` : ''}
        </section>

        <section class="panel" style="margin-top:18px"><h2>Predictive Intelligence &amp; Platform Insights</h2>
          <p class="muted">Trend-based outlooks, inactivity indicators and unusual activity signals. Estimates are directional, not guarantees.</p>
          ${phaseFiveError ? UI.failure(new Error(phaseFiveError), () => Console.reload()) : ''}
          ${phaseFive ? `
            <h3>7-day outlook</h3>
            <p class="muted">${esc(phaseFive.definitions?.forecast || "")}</p>
            <div class="stats-grid">
              ${card("Projected registrations",phaseFive.forecasts?.registrations?.next_7_days,phaseFive.forecasts?.registrations?.direction || "—")}
              ${card("Projected videos",phaseFive.forecasts?.videos?.next_7_days,phaseFive.forecasts?.videos?.direction || "—")}
              ${card("Active creators publishing",phaseFive.forecasts?.creators?.next_7_days,phaseFive.forecasts?.creators?.direction || "—")}
              ${card("Projected interactions",phaseFive.forecasts?.interactions?.next_7_days,phaseFive.forecasts?.interactions?.direction || "—")}
            </div>
            <h3 style="margin-top:20px">Audience inactivity indicators</h3>
            <p class="muted">${esc(phaseFive.churn?.note || "")}</p>
            <div class="stats-grid">
              ${card("Inactive 14+ days",phaseFive.churn?.inactive_14_days)}
              ${card("Inactive 30+ days",phaseFive.churn?.inactive_30_days)}
              ${card("Too new to assess",phaseFive.churn?.too_new_to_assess)}
            </div>
            <h3 style="margin-top:20px">Unusual activity signals</h3>
            <p class="muted">${esc(phaseFive.definitions?.anomaly || "")}</p>
            <div class="table-wrap"><table><thead><tr><th>Date</th><th>Metric</th><th>Observed</th><th>28-day average</th><th>Signal</th></tr></thead><tbody>
              ${(phaseFive.anomalies || []).map(row=>`<tr><td>${esc(UI.date(row.date))}</td><td>${esc(row.metric)}</td><td>${num(row.value)}</td><td>${num(row.baseline_average)}</td><td>${esc(row.signal.replace("_"," "))}</td></tr>`).join("") || '<tr><td colspan="5">No unusual daily activity detected</td></tr>'}
            </tbody></table></div>
            ${phaseFive.forecasts?.revenue ? `
              <h3 style="margin-top:20px">Revenue run-rate outlook</h3>
              <p class="muted">Available to administrators with finance permission. Currency totals are kept separate.</p>
              <div class="table-wrap"><table><thead><tr><th>Currency</th><th>Observed 28-day revenue</th><th>7-day run-rate estimate</th></tr></thead><tbody>
                ${phaseFive.forecasts.revenue.map(row=>`<tr><td>${esc(row.currency)}</td><td>${num(row.observed_28_day_total)}</td><td>${num(row.simple_7_day_run_rate)}</td></tr>`).join("") || '<tr><td colspan="3">No successful receipts in the observation window</td></tr>'}
              </tbody></table></div>` : ''}
          ` : ''}
        </section>
        <p class="footnote">${esc(data.definitions?.activeUsers||"") } ${esc(data.definitions?.retention||"") } ${esc(data.definitions?.geography||"")}</p>`;
      el.querySelectorAll("[data-days]").forEach((button) => button.addEventListener("click", () => {
        location.hash = `#analytics?days=${button.dataset.days}`;
      }));
      el.querySelector("#analyticsRefresh").addEventListener("click", () => {
        GalaxyAdminAPI.clearCache?.();
        Console.reload();
      });
      el.querySelector("#analyticsExport").addEventListener("click", async () => {
        const button = el.querySelector("#analyticsExport");
        button.disabled = true;
        try { await GalaxyAdminAPI.download("/analytics/export.csv", { days }, `galaxy-analytics-${days}d.csv`); }
        catch (error) { UI.toast(error.message || "CSV export failed", "danger"); }
        finally { if (button.isConnected) button.disabled = false; }
      });
    } catch (error) {
      if (el.isConnected) el.innerHTML = UI.failure(error, () => Console.reload());
    }
  }
});
