// Shared UI helpers for every Control Center screen.
const UI = (() => {
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (value) => (value === null || value === undefined ? "—" : Number(value).toLocaleString());
  const date = (value) => (value ? new Date(value).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "—");
  const dateTime = (value) => (value ? new Date(value).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");
  function ago(value) {
    if (!value) return "—";
    const seconds = Math.round((Date.now() - new Date(value).getTime()) / 1000);
    if (seconds < 60) return "just now";
    const steps = [[60, "minute"], [24, "hour"], [30, "day"], [12, "month"]];
    let amount = seconds / 60;
    for (const [size, unit] of steps) {
      if (amount < size) return `${Math.floor(amount)} ${unit}${Math.floor(amount) === 1 ? "" : "s"} ago`;
      amount /= size;
    }
    return `${Math.floor(amount)} year${Math.floor(amount) === 1 ? "" : "s"} ago`;
  }
  const money = (amount, currency) => {
    try { return new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 0 }).format(amount); }
    catch { return `${num(amount)} ${currency}`; }
  };
  const short = (id) => (id ? `${String(id).slice(0, 8)}` : "—");
  const words = (value) => String(value || "").replace(/[._]/g, " ").replace(/^\w/, (c) => c.toUpperCase());

  const STATUS_TONES = {
    active: "ok", resolved: "ok", success: "ok", up: "ok", verified: "ok",
    restricted: "warn", reviewing: "info", awaiting_info: "warn", escalated: "danger", open: "info",
    suspended: "danger", removed: "danger", denied: "danger", failed: "danger", down: "danger",
    closed: "muted", dismissed: "muted"
  };
  const pill = (value, label) => `<span class="pill pill-${STATUS_TONES[value] || "muted"}">${esc(label || words(value))}</span>`;
  const PRIORITY_TONES = { urgent: "danger", high: "warn", normal: "info", low: "muted" };
  const priority = (value) => `<span class="pill pill-${PRIORITY_TONES[value] || "muted"}">${esc(words(value))}</span>`;

  function toast(message, tone = "ok") {
    const stack = document.getElementById("toasts");
    const item = document.createElement("div");
    item.className = `toast toast-${tone}`;
    item.textContent = message;
    stack.appendChild(item);
    setTimeout(() => item.classList.add("leaving"), 4200);
    setTimeout(() => item.remove(), 4600);
  }

  const loading = (text = "Loading…") => `<div class="state state-loading"><span class="spinner" aria-hidden="true"></span>${esc(text)}</div>`;
  const empty = (title, hint = "") => `<div class="state state-empty"><strong>${esc(title)}</strong>${hint ? `<p>${esc(hint)}</p>` : ""}</div>`;
  function failure(error, retry) {
    const id = `retry-${Math.random().toString(36).slice(2)}`;
    setTimeout(() => document.getElementById(id)?.addEventListener("click", retry));
    const forbidden = error.status === 403;
    return `<div class="state state-error"><strong>${forbidden ? "You don't have access to this" : "Couldn't load this"}</strong>
      <p>${esc(error.message)}</p>${retry && !forbidden ? `<button class="btn" id="${id}" type="button">Try again</button>` : ""}</div>`;
  }

  // A modal with optional fields. Resolves with the field values, or null.
  function dialog({ title, body = "", fields = [], confirm = "Confirm", tone = "primary", wide = false, cancelLabel = "Cancel", onSubmit }) {
    const el = document.getElementById("dialog");
    el.className = `dialog${wide ? " dialog-wide" : ""}`;
    const fieldHtml = fields.map((f) => {
      const id = `f-${f.name}`;
      const required = f.required ? "required" : "";
      const hint = f.hint ? `<small class="hint">${esc(f.hint)}</small>` : "";
      if (f.type === "select") {
        return `<label for="${id}">${esc(f.label)}</label><select id="${id}" name="${f.name}" ${required}>
          ${f.options.map((o) => `<option value="${esc(o.value)}" ${o.value === f.value ? "selected" : ""}>${esc(o.label)}</option>`).join("")}</select>${hint}`;
      }
      if (f.type === "checkboxes") {
        return `<fieldset><legend>${esc(f.label)}</legend><div class="checks">${f.options.map((o) => `
          <label class="check"><input type="checkbox" name="${f.name}" value="${esc(o.value)}" ${f.value?.includes(o.value) ? "checked" : ""} ${o.disabled ? "disabled" : ""}>
          <span><strong>${esc(o.label)}</strong>${o.hint ? `<small>${esc(o.hint)}</small>` : ""}</span></label>`).join("")}</div></fieldset>${hint}`;
      }
      if (f.type === "checkbox") {
        return `<label class="check"><input type="checkbox" name="${f.name}" ${f.value ? "checked" : ""}><span>${esc(f.label)}</span></label>${hint}`;
      }
      if (f.type === "textarea") {
        return `<label for="${id}">${esc(f.label)}</label><textarea id="${id}" name="${f.name}" rows="${f.rows || 3}" maxlength="${f.max || 500}" ${required} placeholder="${esc(f.placeholder || "")}">${esc(f.value || "")}</textarea>${hint}`;
      }
      return `<label for="${id}">${esc(f.label)}</label><input id="${id}" name="${f.name}" type="${f.type || "text"}" value="${esc(f.value ?? "")}"
        ${f.min !== undefined ? `min="${f.min}"` : ""} ${f.max !== undefined && f.type === "number" ? `max="${f.max}"` : ""}
        ${f.maxLength ? `maxlength="${f.maxLength}"` : ""} ${f.autocomplete ? `autocomplete="${f.autocomplete}"` : ""} ${required} placeholder="${esc(f.placeholder || "")}">${hint}`;
    }).join("");
    el.innerHTML = `<form method="dialog" class="dialog-form" novalidate>
        <header><h2>${esc(title)}</h2><button type="button" class="icon-button" data-close aria-label="Close">✕</button></header>
        <div class="dialog-body">${body}${fieldHtml}<p class="form-error" role="alert"></p></div>
        <footer><button type="button" class="btn btn-ghost" data-close>${esc(cancelLabel)}</button>
        ${confirm ? `<button type="submit" class="btn btn-${tone}">${esc(confirm)}</button>` : ""}</footer>
      </form>`;
    return new Promise((resolve) => {
      const form = el.querySelector("form");
      const errorEl = el.querySelector(".form-error");
      const close = (value) => { el.close(); resolve(value); };
      el.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", () => close(null)));
      el.addEventListener("cancel", () => resolve(null), { once: true });
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const values = {};
        for (const f of fields) {
          if (f.type === "checkboxes") values[f.name] = [...form.querySelectorAll(`input[name="${f.name}"]:checked`)].map((i) => i.value);
          else if (f.type === "checkbox") values[f.name] = form.querySelector(`input[name="${f.name}"]`).checked;
          else values[f.name] = form.elements[f.name].value.trim();
          if (f.required && (Array.isArray(values[f.name]) ? !values[f.name].length : !values[f.name])) {
            errorEl.textContent = `${f.label} is required.`;
            form.elements[f.name]?.focus?.();
            return;
          }
          if (f.minLength && values[f.name].length < f.minLength) {
            errorEl.textContent = `${f.label} needs at least ${f.minLength} characters.`;
            return;
          }
        }
        if (!onSubmit) return close(values);
        const submit = form.querySelector("[type=submit]");
        submit.disabled = true;
        errorEl.textContent = "";
        try {
          const result = await onSubmit(values);
          close(result === undefined ? values : result);
        } catch (error) {
          errorEl.textContent = error.message;
          submit.disabled = false;
        }
      });
      el.showModal();
      (el.querySelector("input:not([type=checkbox]), select, textarea") || el.querySelector("[type=submit]"))?.focus();
    });
  }

  const reasonField = (label = "Reason", hint = "Recorded in the audit log and shown in the case history.") =>
    ({ name: "reason", label, type: "textarea", required: true, minLength: 3, hint });

  function pagination(p, onPage) {
    if (!p || p.totalPages <= 1) return p ? `<p class="table-count">${num(p.total)} result${p.total === 1 ? "" : "s"}</p>` : "";
    const id = `pg-${Math.random().toString(36).slice(2)}`;
    setTimeout(() => {
      document.querySelectorAll(`#${id} [data-page]`).forEach((b) => b.addEventListener("click", () => onPage(Number(b.dataset.page))));
    });
    return `<nav class="pager" id="${id}" aria-label="Pages">
      <span>${num(p.total)} results · page ${p.page} of ${p.totalPages}</span>
      <button class="btn btn-ghost" type="button" data-page="${p.page - 1}" ${p.page <= 1 ? "disabled" : ""}>← Previous</button>
      <button class="btn btn-ghost" type="button" data-page="${p.page + 1}" ${p.page >= p.totalPages ? "disabled" : ""}>Next →</button></nav>`;
  }

  // Simple bar chart from [{date,total}].
  function bars(series, { label = "", height = 120 } = {}) {
    if (!series?.length) return empty("No data for this period");
    const max = Math.max(1, ...series.map((d) => Number(d.total) || 0));
    const total = series.reduce((sum, d) => sum + (Number(d.total) || 0), 0);
    return `<div class="bars" style="--h:${height}px" role="img" aria-label="${esc(label)}: ${num(total)} in total">
      ${series.map((d) => `<span class="bar" style="--v:${(Number(d.total) || 0) / max}" title="${esc(date(d.date))}: ${num(d.total)}"></span>`).join("")}
      </div><div class="bars-axis"><span>${esc(date(series[0].date))}</span><span>${esc(date(series[series.length - 1].date))}</span></div>`;
  }

  const debounce = (fn, ms = 300) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

  async function act(promise, success) {
    try {
      const result = await promise;
      if (success) toast(success);
      return result;
    } catch (error) {
      toast(error.message, "error");
      throw error;
    }
  }

  return { esc, num, date, dateTime, ago, money, short, words, pill, priority, toast, loading, empty, failure, dialog, reasonField, pagination, bars, debounce, act };
})();
