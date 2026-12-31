// Galaxy Video Monetization — provider-confirmed revenue and creator ledger.
Console.register("monetization", {
  title: "Video Monetization",
  subtitle: "Advertising revenue, creator shares and payout accounting",
  permission: "finance.read",
  async render(el, { query }) {
    const days = [7, 30, 90, 365].includes(Number(query.days)) ? Number(query.days) : 30;
    const { esc, num } = UI;
    const money = (minor, currency) => {
      const code = String(currency || "USD").toUpperCase();
      const value = Number(minor || 0) / (code === "UGX" ? 1 : 100);
      try { return new Intl.NumberFormat(undefined, { style: "currency", currency: code, maximumFractionDigits: code === "UGX" ? 0 : 2 }).format(value); }
      catch { return value.toLocaleString() + " " + code; }
    };
    el.innerHTML = '<div class="panel"><p class="muted">Loading monetization data…</p></div>';
    try {
      const data = await GalaxyAdminAPI.get("/monetization/summary", { days });
      if (!el.isConnected) return;
      const totals = Array.isArray(data.totals) ? data.totals : [];
      const creators = Array.isArray(data.creators) ? data.creators : [];
      const daily = Array.isArray(data.daily) ? data.daily : [];
      const payouts = Array.isArray(data.payouts) ? data.payouts : [];
      const cards = row => '<div class="stats-grid"><article class="stat-card"><span>Confirmed ad revenue</span><h3>' + money(row.gross_minor,row.currency) + '</h3><small>' + num(row.confirmed_events) + ' provider events</small></article><article class="stat-card"><span>Creator share</span><h3>' + money(row.creator_minor,row.currency) + '</h3><small>Earned by eligible creators</small></article><article class="stat-card"><span>Galaxy share</span><h3>' + money(row.platform_minor,row.currency) + '</h3><small>Platform share before operating costs</small></article></div>';
      el.innerHTML = '<div class="toolbar"><div class="segmented" role="group" aria-label="Revenue date range">' +
        [[7,"7 days"],[30,"30 days"],[90,"90 days"],[365,"12 months"]].map(([n,label]) => '<button type="button" data-days="' + n + '" class="' + (n===days?"active":"") + '" aria-pressed="' + (n===days) + '">' + label + '</button>').join("") +
        '</div><button class="btn btn-ghost btn-sm" type="button" id="monetizationRefresh">Refresh</button></div>' +
        '<section class="panel"><h2>Revenue overview</h2><p class="muted">Last ' + days + ' days · amounts remain separated by currency.</p>' +
        (totals.length ? totals.map(cards).join("") : '<p class="muted">No provider-confirmed advertising revenue has been recorded yet.</p>') + '</section>' +
        '<div class="panel-grid" style="margin-top:18px"><section class="panel"><h2>Creator revenue share</h2><div class="stats-grid"><article class="stat-card"><span>Creator share setting</span><h3>' + esc(data.settings?.creator_share_percent ?? "55") + '%</h3></article><article class="stat-card"><span>Galaxy share setting</span><h3>' + esc(data.settings?.platform_share_percent ?? "45") + '%</h3></article></div><p class="muted">Initial proposed split. Changes require an authorized finance configuration workflow.</p></section>' +
        '<section class="panel"><h2>Provider connection</h2><p class="muted">Advertising provider: ' + (data.providerConnected ? "Connected" : "Not connected") + '</p><p class="muted">Only verified provider receipts count as revenue. Video views and estimated ad impressions are not cash income.</p></section></div>' +
        '<section class="panel" style="margin-top:18px"><h2>Daily confirmed revenue</h2><div class="table-wrap"><table><thead><tr><th>Date</th><th>Currency</th><th>Gross</th><th>Creators</th><th>Galaxy</th><th>Events</th></tr></thead><tbody>' +
        (daily.slice().reverse().map(r => '<tr><td>' + esc(UI.date(r.date)) + '</td><td>' + esc(r.currency) + '</td><td>' + money(r.gross_minor,r.currency) + '</td><td>' + money(r.creator_minor,r.currency) + '</td><td>' + money(r.platform_minor,r.currency) + '</td><td>' + num(r.confirmed_events) + '</td></tr>').join("") || '<tr><td colspan="6">No confirmed revenue in this period.</td></tr>') + '</tbody></table></div></section>' +
        '<section class="panel" style="margin-top:18px"><h2>Creator earnings ledger</h2><p class="muted">Balances are derived from ledger entries, not views alone.</p><div class="table-wrap"><table><thead><tr><th>Creator</th><th>Currency</th><th>Earned</th><th>Paid</th><th>Ledger balance</th></tr></thead><tbody>' +
        (creators.map(r => '<tr><td>' + esc(r.display_name||r.username||"Creator") + ' <small>@' + esc(r.username||"") + '</small></td><td>' + esc(r.currency) + '</td><td>' + money(r.earned_minor,r.currency) + '</td><td>' + money(r.paid_minor,r.currency) + '</td><td><strong>' + money(r.balance_minor,r.currency) + '</strong></td></tr>').join("") || '<tr><td colspan="5">No creator earnings recorded yet.</td></tr>') + '</tbody></table></div></section>' +
        '<section class="panel" style="margin-top:18px"><h2>Creator payouts</h2><div class="table-wrap"><table><thead><tr><th>Currency</th><th>Paid amount</th><th>Payout ledger entries</th></tr></thead><tbody>' +
        (payouts.map(r => '<tr><td>' + esc(r.currency) + '</td><td>' + money(r.paid_minor,r.currency) + '</td><td>' + num(r.payout_entries) + '</td></tr>').join("") || '<tr><td colspan="3">No payouts recorded.</td></tr>') + '</tbody></table></div></section><p class="muted" style="margin-top:14px">Generated ' + esc(new Date(data.generatedAt).toLocaleString()) + '. Reporting only; no creator payouts are initiated here.</p>';
      el.querySelectorAll("[data-days]").forEach(button => button.addEventListener("click", () => { location.hash = "#monetization?days=" + button.dataset.days; }));
      el.querySelector("#monetizationRefresh").addEventListener("click", () => { GalaxyAdminAPI.clearCache?.(); Console.reload(); });
    } catch (error) { if (el.isConnected) el.innerHTML = UI.failure(error, () => Console.reload()); }
  }
});