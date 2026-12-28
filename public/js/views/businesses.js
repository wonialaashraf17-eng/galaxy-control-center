// Business management: directory, status changes, verification requests,
// private document review and each business's audit trail.
(() => {
  const { esc, num, date, dateTime, ago, pill, words } = UI;
  const STATUS = { active: "Active", restricted: "Restricted", suspended: "Suspended" };
  const STATUS_NOTE = {
    active: "The business shows on Discover, in search and in feeds again. The owner can edit, post and boost.",
    restricted: "Hidden from Discover, search and feeds. The owner can still edit it and see it.",
    suspended: "Hidden everywhere. The owner can't edit, post, boost or ask for verification until it's reinstated."
  };
  const REQ_TONE = { pending: "info", in_review: "info", needs_info: "warn", approved: "ok", rejected: "danger", withdrawn: "muted" };
  const DOC_TONE = { pending: "muted", accepted: "ok", rejected: "danger" };
  const DOC_LABEL = { pending: "Not reviewed", accepted: "Accepted", rejected: "Rejected" };
  const reqPill = (status, labels) => `<span class="pill pill-${REQ_TONE[status] || "muted"}">${esc((labels || {})[status] || words(status))}</span>`;
  const docPill = (status) => `<span class="pill pill-${DOC_TONE[status] || "muted"}">${esc(DOC_LABEL[status] || words(status))}</span>`;
  const verifiedPill = (b) => (b.is_verified ? `<span class="pill pill-ok">✓ Verified</span>` : "");
  const opt = (pairs, current) => pairs.map(([v, l]) => `<option value="${v}" ${v === current ? "selected" : ""}>${esc(l)}</option>`).join("");
  const kb = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
  const place = (b) => [b.city, b.country].filter(Boolean).join(", ");
  const avatar = (b, size = 40) => (window.GalaxyUsersView?.avatar
    ? GalaxyUsersView.avatar({ avatar_url: b.avatar_url, display_name: b.name || b.business_name || b.display_name, username: b.username }, size)
    : "");

  const EVENT_TEXT = {
    "verification.submitted": "Owner sent a verification request",
    "verification.documents_added": "Owner added documents or a note",
    "verification.withdrawn": "Owner withdrew the request",
    "verification.assigned": "Request reassigned",
    "verification.review_started": "Review started",
    "verification.info_requested": "Asked the owner for more information",
    "verification.approved": "Verification approved",
    "verification.rejected": "Verification rejected",
    "verification.revoked": "Verification removed",
    "document.accepted": "Document accepted",
    "document.rejected": "Document rejected",
    "business.status_changed": "Status changed"
  };
  function trail(events) {
    if (!events.length) return UI.empty("Nothing recorded yet");
    return `<ul class="feed trail">${events.map((e) => {
      const who = e.actor_type === "admin" ? esc(e.admin_name || "Administrator") : e.actor_type === "owner" ? `Owner @${esc(e.owner_username || "")}` : "System";
      const change = e.action === "business.status_changed"
        ? ` <span>${pill(e.previous_status, STATUS[e.previous_status])} → ${pill(e.new_status, STATUS[e.new_status])}</span>` : "";
      const file = e.details?.file_name ? `<span class="muted">${esc(e.details.file_name)}</span>` : "";
      return `<li><strong>${esc(EVENT_TEXT[e.action] || words(e.action))}</strong>${change}${file}
        ${e.reason ? `<span>${esc(e.reason)}</span>` : ""}<small>${who} · ${dateTime(e.created_at)}</small></li>`;
    }).join("")}</ul>`;
  }

  function statusDialog(b, next) {
    const titles = { active: "Reinstate business", restricted: "Restrict business", suspended: "Suspend business" };
    return UI.dialog({
      title: titles[next],
      body: `<p class="muted">${esc(STATUS_NOTE[next])} The owner is notified with your reason.</p>`,
      fields: [UI.reasonField("Reason (shown to the owner)", "Recorded in this business's trail and the audit log.")],
      confirm: titles[next],
      tone: next === "suspended" ? "danger" : next === "restricted" ? "warn" : "primary",
      onSubmit: (f) => GalaxyAdminAPI.send("POST", `/businesses/${b.id}/status`, { status: next, reason: f.reason })
    });
  }

  // ---------- Directory ----------
  async function renderDirectory(el, { query }) {
    const filters = {
      q: query.q || "", status: query.status || "all", verification: query.verification || "all",
      sort: query.sort || "updated", page: Number(query.page) || 1
    };
    el.innerHTML = `
      <form class="toolbar filters" id="bizFilters">
        <input type="search" name="q" value="${esc(filters.q)}" placeholder="Name, @owner, city or ID" aria-label="Search businesses">
        <select name="status" aria-label="Status">${opt([["all", "Any status"], ["active", "Active"], ["restricted", "Restricted"], ["suspended", "Suspended"], ["reported", "Has open reports"]], filters.status)}</select>
        <select name="verification" aria-label="Verification">${opt([["all", "Verified or not"], ["verified", "Verified"], ["unverified", "Not verified"], ["pending", "Request open"]], filters.verification)}</select>
        <select name="sort" aria-label="Sort">${opt([["updated", "Recently updated"], ["newest", "Newest first"], ["oldest", "Oldest first"], ["name", "Name A–Z"], ["reports", "Most reported"], ["rating", "Best rated"]], filters.sort)}</select>
        <button class="btn btn-ghost" type="button" id="exportBiz">Export CSV</button>
      </form>
      <div id="bizList">${UI.loading()}</div>`;
    const form = el.querySelector("#bizFilters");
    const apply = (page = 1) => {
      const values = Object.fromEntries(new FormData(form));
      Object.assign(filters, values, { page });
      Console.setQuery({
        ...values, status: values.status === "all" ? "" : values.status, verification: values.verification === "all" ? "" : values.verification,
        sort: values.sort === "updated" ? "" : values.sort, page: page > 1 ? page : ""
      });
      load();
    };
    form.addEventListener("submit", (e) => { e.preventDefault(); apply(); });
    form.q.addEventListener("input", UI.debounce(() => apply(), 350));
    form.querySelectorAll("select").forEach((s) => s.addEventListener("change", () => apply()));
    el.querySelector("#exportBiz").addEventListener("click", () =>
      UI.act(GalaxyAdminAPI.download("/businesses/export.csv", filters, "galaxy-businesses.csv"), "CSV downloaded").catch(() => {}));

    async function load() {
      const box = el.querySelector("#bizList");
      box.innerHTML = UI.loading();
      try {
        const data = await GalaxyAdminAPI.get("/businesses", { ...filters, limit: 25 });
        if (!data.businesses.length) {
          const filtered = filters.q || filters.status !== "all" || filters.verification !== "all";
          box.innerHTML = UI.empty(filtered ? "No businesses match these filters" : "No businesses yet", filtered ? "" : "Businesses listed on Galaxy Discover appear here.");
          return;
        }
        box.innerHTML = `<div class="table-wrap"><table class="table">
          <thead><tr><th>Business</th><th>Status</th><th class="hide-sm">Verification</th><th class="hide-sm">Reports</th><th class="hide-sm">Updated</th></tr></thead>
          <tbody>${data.businesses.map((b) => `<tr data-href="#businesses/${b.id}" tabindex="0">
            <td><div class="who">${avatar(b, 36)}<div><strong>${esc(b.name)}</strong><small>@${esc(b.username)}${place(b) ? ` · ${esc(place(b))}` : ""}${b.is_listed ? "" : " · unlisted"}</small></div></div></td>
            <td>${pill(b.status, STATUS[b.status])}</td>
            <td class="hide-sm">${b.is_verified ? verifiedPill(b) : b.open_request_status ? reqPill(b.open_request_status, data.labels.request) : `<span class="muted">Not verified</span>`}</td>
            <td class="hide-sm">${b.open_report_count ? pill("escalated", `${num(b.open_report_count)} open`) : `<span class="muted">—</span>`}</td>
            <td class="hide-sm">${ago(b.updated_at)}</td></tr>`).join("")}</tbody></table></div>
          ${UI.pagination(data.pagination, apply)}`;
        GalaxyUsersView.bindRows(box);
      } catch (error) {
        box.innerHTML = UI.failure(error, load);
      }
    }
    load();
  }

  // ---------- Business detail ----------
  async function renderBusiness(el, { id, can }) {
    const data = await GalaxyAdminAPI.get(`/businesses/${encodeURIComponent(id)}`);
    const b = data.business;
    document.getElementById("viewTitle").textContent = b.name;
    const openReq = data.requests.find((r) => ["pending", "in_review", "needs_info"].includes(r.status));
    const actions = [];
    if (can("businesses.suspend")) {
      if (b.status !== "restricted") actions.push(`<button class="btn btn-warn" data-status="restricted" type="button">${b.status === "suspended" ? "Lift to restricted" : "Restrict"}</button>`);
      if (b.status !== "suspended") actions.push(`<button class="btn btn-danger" data-status="suspended" type="button">Suspend</button>`);
      if (b.status !== "active") actions.push(`<button class="btn btn-primary" data-status="active" type="button">Reinstate</button>`);
    }
    if (can("businesses.verify") && b.is_verified) actions.push(`<button class="btn btn-ghost" id="revokeBtn" type="button">Remove verification</button>`);
    el.innerHTML = `
      <a class="back" href="#businesses">← All businesses</a>
      <div class="biz-detail">
        <section class="panel">
          <div class="who who-lg">${avatar(b, 56)}<div><strong>${esc(b.name)}</strong>
            <p>${can("users.read") ? `<a href="#users/${b.id}">@${esc(b.username)}</a>` : `@${esc(b.username)}`} · ${esc(words(b.category))}${place(b) ? ` · ${esc(place(b))}` : ""}</p></div></div>
          <div class="row-between status-row">${pill(b.status, STATUS[b.status])} ${verifiedPill(b)} ${b.is_listed ? "" : `<span class="pill pill-muted">Unlisted by owner</span>`}
            ${b.owner_active ? "" : `<span class="pill pill-danger">Owner account disabled</span>`}</div>
          ${b.status !== "active" && b.status_reason ? `<p class="callout callout-bad">${esc(STATUS[b.status])}: ${esc(b.status_reason)}<br><small class="muted">${esc(b.status_changed_by_name || "Administrator")} · ${dateTime(b.status_changed_at)}</small></p>` : ""}
          ${b.is_verified ? `<p class="callout callout-ok">Verified ${dateTime(b.verified_at)}${b.verified_by_name ? ` by ${esc(b.verified_by_name)}` : ""}</p>` : ""}
          ${b.description ? `<p>${esc(b.description)}</p>` : ""}
          <dl class="facts">
            ${b.phone ? `<dt>Phone</dt><dd>${esc(b.phone)}</dd>` : ""}
            ${b.whatsapp ? `<dt>WhatsApp</dt><dd>${esc(b.whatsapp)}</dd>` : ""}
            ${b.website ? `<dt>Website</dt><dd>${esc(b.website)}</dd>` : ""}
            ${b.address ? `<dt>Address</dt><dd>${esc(b.address)}</dd>` : ""}
            ${b.hours ? `<dt>Hours</dt><dd>${esc(b.hours)}</dd>` : ""}
            <dt>Listed since</dt><dd>${date(b.created_at)}</dd>
          </dl>
          <div class="mini-grid compact">
            <div class="mini"><span>Rating</span><strong>${b.review_count ? `★ ${b.rating} (${num(b.review_count)})` : "—"}</strong></div>
            <div class="mini"><span>Saved by</span><strong>${num(b.save_count)}</strong></div>
            <div class="mini"><span>Posts</span><strong>${num(b.post_count)}</strong></div>
            <div class="mini"><span>Open reports</span><strong>${num(b.open_report_count)}</strong></div>
          </div>
          ${actions.length ? `<div class="actions">${actions.join("")}</div>` : ""}
          <p class="footnote">ID <code>${esc(b.id)}</code></p>
        </section>
        <div class="biz-side">
          <section class="panel"><h2>Verification requests</h2>
            ${data.requests.length ? `<ul class="feed">${data.requests.map((r) => `<li>
              <a href="#verification/${r.id}"><strong>${esc(r.legal_name)}</strong></a>
              <span>${reqPill(r.status, data.labels.request)} <span class="muted">${num(r.document_count)} document${r.document_count === 1 ? "" : "s"}</span></span>
              ${r.decision_reason ? `<span>${esc(r.decision_reason)}</span>` : ""}
              <small>Sent ${dateTime(r.submitted_at)}</small></li>`).join("")}</ul>` : UI.empty("No verification requests", "The owner can request verification from Discover → My business.")}
            ${openReq ? `<a class="btn btn-primary" href="#verification/${openReq.id}">Review open request →</a>` : ""}
          </section>
          ${can("moderation.read") ? `<section class="panel"><h2>Reports</h2>${data.reports.length ? `<ul class="feed">${data.reports.map((r) => `<li>
            <a href="#moderation/${r.id}"><strong>${esc(words(r.reason))}</strong></a><span>${pill(r.status)} ${UI.priority(r.priority)}</span><small>${ago(r.created_at)}</small></li>`).join("")}</ul>` : UI.empty("No reports")}</section>` : ""}
          <section class="panel"><h2>Audit trail</h2><p class="muted small">Every status change, review decision and owner action for this business.</p>${trail(data.events)}</section>
        </div>
      </div>`;
    el.querySelectorAll("[data-status]").forEach((btn) => btn.addEventListener("click", async () => {
      if (await statusDialog(b, btn.dataset.status)) { UI.toast(`${b.name} is now ${STATUS[btn.dataset.status].toLowerCase()}`); Console.reload(); }
    }));
    el.querySelector("#revokeBtn")?.addEventListener("click", async () => {
      const done = await UI.dialog({
        title: "Remove verification",
        body: `<p class="muted">The verified badge disappears from ${esc(b.name)}. The owner is notified and can send a new request.</p>`,
        fields: [UI.reasonField("Reason (shown to the owner)")],
        confirm: "Remove verification", tone: "danger",
        onSubmit: (f) => GalaxyAdminAPI.send("POST", `/businesses/${b.id}/verification/revoke`, { reason: f.reason })
      });
      if (done) { UI.toast("Verification removed"); Console.reload(); }
    });
  }

  // ---------- Verification queue ----------
  async function renderQueue(el, { query, session }) {
    const filters = { status: query.status || "open_all", assigned: query.assigned || "", q: query.q || "", sort: query.sort || "oldest", page: Number(query.page) || 1 };
    el.innerHTML = `
      <form class="toolbar filters" id="vqFilters">
        <input type="search" name="q" value="${esc(filters.q)}" placeholder="Business, legal name or registration no." aria-label="Search requests">
        <select name="status" aria-label="Status">${opt([["open_all", "All open requests"], ["pending", "Waiting for review"], ["in_review", "In review"], ["needs_info", "Waiting for the owner"], ["approved", "Approved"], ["rejected", "Rejected"], ["withdrawn", "Withdrawn"], ["all", "Everything"]], filters.status)}</select>
        <select name="assigned" aria-label="Assigned">${opt([["", "Anyone"], ["me", "Assigned to me"], ["none", "Unassigned"]], filters.assigned)}</select>
        <select name="sort" aria-label="Sort">${opt([["oldest", "Oldest first"], ["newest", "Newest first"]], filters.sort)}</select>
      </form>
      <div id="vq">${UI.loading()}</div>`;
    const form = el.querySelector("#vqFilters");
    const apply = (page = 1) => {
      const values = Object.fromEntries(new FormData(form));
      Object.assign(filters, values, { page });
      Console.setQuery({ ...values, status: values.status === "open_all" ? "" : values.status, sort: values.sort === "oldest" ? "" : values.sort, page: page > 1 ? page : "" });
      load();
    };
    form.addEventListener("submit", (e) => { e.preventDefault(); apply(); });
    form.q.addEventListener("input", UI.debounce(() => apply(), 350));
    form.querySelectorAll("select").forEach((s) => s.addEventListener("change", () => apply()));

    async function load() {
      const box = el.querySelector("#vq");
      box.innerHTML = UI.loading();
      try {
        const data = await GalaxyAdminAPI.get("/business-verification/requests", { ...filters, limit: 25 });
        if (!data.requests.length) {
          box.innerHTML = UI.empty(filters.status === "open_all" && !filters.q && !filters.assigned ? "No requests waiting" : "No requests match these filters",
            filters.status === "open_all" ? "When a business owner asks to be verified, the request appears here." : "");
          return;
        }
        box.innerHTML = `<div class="table-wrap"><table class="table">
          <thead><tr><th>Business</th><th>Status</th><th class="hide-sm">Documents</th><th class="hide-sm">Assigned</th><th class="hide-sm">Waiting</th></tr></thead>
          <tbody>${data.requests.map((r) => `<tr data-href="#verification/${r.id}" tabindex="0">
            <td><div class="who">${avatar(r, 36)}<div><strong>${esc(r.business_name)}</strong><small>${esc(r.legal_name)} · @${esc(r.username)}</small></div></div></td>
            <td>${reqPill(r.status, data.labels)}${r.business_status !== "active" ? ` ${pill(r.business_status, STATUS[r.business_status])}` : ""}</td>
            <td class="hide-sm">${num(r.document_count)}${r.pending_document_count && ["pending", "in_review"].includes(r.status) ? ` <span class="muted">· ${num(r.pending_document_count)} to review</span>` : ""}</td>
            <td class="hide-sm">${r.assigned_to === session.admin.id ? "You" : esc(r.assignee_name || "—")}</td>
            <td class="hide-sm">${ago(r.submitted_at)}</td></tr>`).join("")}</tbody></table></div>
          ${UI.pagination(data.pagination, apply)}`;
        GalaxyUsersView.bindRows(box);
      } catch (error) {
        box.innerHTML = UI.failure(error, load);
      }
    }
    load();
  }

  // Opens a private document through the authenticated API in an in-page viewer.
  async function openDocument(doc) {
    const blob = await GalaxyAdminAPI.blob(`/business-verification/documents/${doc.id}/file`);
    const url = URL.createObjectURL(blob);
    const isImage = /^image\//.test(blob.type || doc.mime_type);
    // Galaxy checks each upload's signature, so a PDF here is a real PDF and
    // opens in the browser's own PDF viewer (which a sandboxed frame blocks).
    const pdf = new Blob([blob], { type: "application/pdf" });
    const pdfUrl = isImage ? url : URL.createObjectURL(pdf);
    const viewer = isImage
      ? `<img class="doc-view" src="${url}" alt="${esc(doc.file_name)}">`
      : `<iframe class="doc-view" src="${pdfUrl}" title="${esc(doc.file_name)}"></iframe>`;
    const done = UI.dialog({
      title: doc.file_name, wide: true, confirm: "",
      body: `${viewer}<p class="footnote">${esc(doc.mime_type)} · ${kb(doc.byte_size)} · opening this file was recorded in the audit log.
        <a href="${pdfUrl}" target="_blank" rel="noopener">Open in new tab</a> · <a href="${url}" download="${esc(doc.file_name)}">Download</a></p>`,
      cancelLabel: "Close"
    });
    done.finally(() => setTimeout(() => { URL.revokeObjectURL(url); if (pdfUrl !== url) URL.revokeObjectURL(pdfUrl); }, 60000));
    return done;
  }

  async function renderRequest(el, { id, can, session }) {
    const data = await GalaxyAdminAPI.get(`/business-verification/requests/${encodeURIComponent(id)}`);
    const r = data.request;
    const open = ["pending", "in_review", "needs_info"].includes(r.status);
    const canVerify = can("businesses.verify");
    const reviewable = canVerify && ["pending", "in_review"].includes(r.status);
    document.getElementById("viewTitle").textContent = `Verify ${r.business_name}`;
    const pending = data.documents.filter((d) => d.review_status === "pending").length;
    const accepted = data.documents.filter((d) => d.review_status === "accepted").length;
    const docLabel = (t) => data.doc_labels[t] || words(t);
    const approveBlock = pending ? `Review all ${data.documents.length} documents first (${pending} left).` : !accepted ? "Accept at least one document to approve." : "";
    el.innerHTML = `
      <a class="back" href="#verification">← Verification queue</a>
      <div class="biz-detail">
        <div class="biz-main">
          <section class="panel">
            <div class="row-between">${reqPill(r.status, data.labels)}<small class="muted">Sent ${dateTime(r.submitted_at)} · updated ${ago(r.updated_at)}</small></div>
            <div class="who who-lg">${avatar(r, 48)}<div><strong>${esc(r.business_name)}</strong>
              <p><a href="#businesses/${r.business_id}">Open business →</a> · @${esc(r.username)}${place(r) ? ` · ${esc(place(r))}` : ""}</p></div></div>
            ${r.business_status !== "active" ? `<p class="callout callout-bad">This business is ${esc(STATUS[r.business_status].toLowerCase())}.</p>` : ""}
            <dl class="facts">
              <dt>Legal name</dt><dd>${esc(r.legal_name)}</dd>
              <dt>Registration no.</dt><dd>${esc(r.registration_number || "—")}</dd>
              <dt>Country</dt><dd>${esc(r.registration_country || "—")}</dd>
              <dt>Assigned to</dt><dd>${r.assigned_to === session.admin.id ? "You" : esc(r.assignee_name || "Nobody yet")}</dd>
              ${r.reviewer_name ? `<dt>Decided by</dt><dd>${esc(r.reviewer_name)} · ${dateTime(r.reviewed_at)}</dd>` : ""}
            </dl>
            ${r.owner_note ? `<p class="callout"><strong>Owner's note:</strong> ${esc(r.owner_note)}</p>` : ""}
            ${r.info_request ? `<p class="callout"><strong>You asked:</strong> ${esc(r.info_request)}</p>` : ""}
            ${r.decision_reason && !open ? `<p class="callout ${r.status === "approved" ? "callout-ok" : "callout-bad"}"><strong>Decision:</strong> ${esc(r.decision_reason)}</p>` : ""}
            ${canVerify && open ? `<div class="actions">
              ${r.status === "pending" ? `<button class="btn btn-primary" id="startReview" type="button">Start review</button>` : ""}
              ${r.assigned_to !== session.admin.id ? `<button class="btn btn-ghost" id="takeReq" type="button">Assign to me</button>` : ""}
              ${reviewable ? `<button class="btn btn-ghost" id="needsInfo" type="button">Ask owner for more</button>
                <button class="btn btn-danger" id="rejectReq" type="button">Reject</button>
                <button class="btn btn-primary" id="approveReq" type="button" ${approveBlock ? "disabled" : ""}>Approve &amp; verify</button>` : ""}
            </div>${reviewable && approveBlock ? `<p class="footnote">${esc(approveBlock)}</p>` : ""}
              ${r.status === "needs_info" ? `<p class="footnote">Waiting for the owner. When they add documents or a note, the request comes back to the queue.</p>` : ""}` : ""}
          </section>
          <section class="panel"><h2>Documents</h2>
            ${!data.can_view_documents ? `<p class="callout">Your role can see this request but not open its documents. Business verification permission is needed.</p>` : ""}
            ${data.documents.length ? `<ul class="doc-list">${data.documents.map((d) => `<li data-doc="${d.id}">
              <div class="doc-head"><span class="doc-icon" aria-hidden="true">${/^image\//.test(d.mime_type) ? "🖼" : "📄"}</span>
                <div><strong>${esc(d.file_name)}</strong><small>${esc(docLabel(d.doc_type))} · ${kb(d.byte_size)} · uploaded ${dateTime(d.uploaded_at)}</small></div>
                ${docPill(d.review_status)}</div>
              ${d.review_note ? `<p class="doc-note">${esc(d.review_note)}${d.reviewer_name ? ` <small class="muted">— ${esc(d.reviewer_name)}</small>` : ""}</p>` : ""}
              <div class="actions">
                ${data.can_view_documents ? `<button class="btn btn-ghost" data-open type="button">Open</button>` : ""}
                ${reviewable && d.review_status !== "accepted" ? `<button class="btn btn-primary" data-review="accepted" type="button">Accept</button>` : ""}
                ${reviewable && d.review_status !== "rejected" ? `<button class="btn btn-warn" data-review="rejected" type="button">Reject</button>` : ""}
              </div></li>`).join("")}</ul>` : UI.empty("No documents")}
            ${r.status === "pending" && canVerify ? `<p class="footnote">Start the review to accept or reject documents.</p>` : ""}
          </section>
        </div>
        <div class="biz-side">
          <section class="panel"><h2>Request history</h2>${trail(data.events)}</section>
          ${data.earlier.length ? `<section class="panel"><h2>Earlier requests</h2><ul class="feed">${data.earlier.map((e) => `<li>
            <a href="#verification/${e.id}"><strong>${reqPill(e.status, data.labels)}</strong></a>${e.decision_reason ? `<span>${esc(e.decision_reason)}</span>` : ""}<small>${dateTime(e.submitted_at)}</small></li>`).join("")}</ul></section>` : ""}
        </div>
      </div>`;

    const reload = () => { GalaxyAdminAPI.clearCache(); Console.reload(); };
    el.querySelector("#startReview")?.addEventListener("click", () =>
      UI.act(GalaxyAdminAPI.send("PATCH", `/business-verification/requests/${r.id}`, { status: "in_review" }), "Review started").then(reload).catch(() => {}));
    el.querySelector("#takeReq")?.addEventListener("click", () =>
      UI.act(GalaxyAdminAPI.send("PATCH", `/business-verification/requests/${r.id}`, { assigned_to: session.admin.id }), "Assigned to you").then(reload).catch(() => {}));
    el.querySelectorAll("[data-doc]").forEach((li) => {
      const doc = data.documents.find((d) => d.id === li.dataset.doc);
      li.querySelector("[data-open]")?.addEventListener("click", (e) => {
        e.currentTarget.disabled = true;
        const btn = e.currentTarget;
        openDocument(doc).catch((error) => UI.toast(error.message, "error")).finally(() => { btn.disabled = false; });
      });
      li.querySelectorAll("[data-review]").forEach((btn) => btn.addEventListener("click", async () => {
        const decision = btn.dataset.review;
        const done = await UI.dialog({
          title: decision === "accepted" ? "Accept document" : "Reject document",
          body: `<p class="muted">${esc(doc.file_name)} · ${esc(docLabel(doc.doc_type))}</p>`,
          fields: [{ name: "note", label: decision === "accepted" ? "Note (optional)" : "What's wrong with it? (shown to the owner)", type: "textarea", required: decision === "rejected", minLength: decision === "rejected" ? 3 : undefined, max: 500 }],
          confirm: decision === "accepted" ? "Accept" : "Reject document", tone: decision === "accepted" ? "primary" : "warn",
          onSubmit: (f) => GalaxyAdminAPI.send("POST", `/business-verification/documents/${doc.id}/review`, { decision, note: f.note })
        });
        if (done) { UI.toast(decision === "accepted" ? "Document accepted" : "Document rejected"); reload(); }
      }));
    });
    const decide = (decision, opts) => async () => {
      const done = await UI.dialog({
        ...opts,
        onSubmit: (f) => GalaxyAdminAPI.send("POST", `/business-verification/requests/${r.id}/decision`, { decision, reason: f.reason })
      });
      if (done) { UI.toast(opts.success); reload(); }
    };
    el.querySelector("#approveReq")?.addEventListener("click", decide("approve", {
      title: "Approve and verify", confirm: "Verify business", tone: "primary", success: `${r.business_name} is verified`,
      body: `<p class="muted">${esc(r.business_name)} gets the verified badge on Discover and the owner is notified.</p>`,
      fields: [{ name: "reason", label: "Note for the record (optional)", type: "textarea", hint: "For example, which registry you checked. The owner can see this in their verification history.", max: 500 }]
    }));
    el.querySelector("#rejectReq")?.addEventListener("click", decide("reject", {
      title: "Reject request", confirm: "Reject request", tone: "danger", success: "Request rejected",
      body: `<p class="muted">The owner sees your reason and can send a new request.</p>`,
      fields: [UI.reasonField("Reason (shown to the owner)", "Recorded in the request history and audit log.")]
    }));
    el.querySelector("#needsInfo")?.addEventListener("click", decide("needs_info", {
      title: "Ask the owner for more", confirm: "Send to owner", tone: "primary", success: "Sent to the owner",
      body: `<p class="muted">The request pauses until the owner replies. Rejected documents and their notes are shown to them.</p>`,
      fields: [{ name: "reason", label: "What do you need?", type: "textarea", required: true, minLength: 5, max: 500, placeholder: "For example: a clear photo of the owner's national ID" }]
    }));
  }

  Console.register("businesses", {
    title: "Businesses",
    subtitle: "Discover listings, status and verification",
    permission: "businesses.read",
    render: (el, ctx) => (ctx.id ? renderBusiness(el, ctx) : renderDirectory(el, ctx))
  });
  Console.register("verification", {
    title: "Business verification",
    subtitle: "Review owners' documents and verify businesses",
    permission: "businesses.read",
    render: (el, ctx) => (ctx.id ? renderRequest(el, ctx) : renderQueue(el, ctx))
  });
})();
