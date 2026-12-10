import { formatSchedule } from "./DeliveryDays.js";
import { canRegisterForCourse } from "./courseStatusLabel.js?v=r2";
import { coverMarkup, hydrateCovers } from "./coverFor.js?v=stu11-r7";

const esc = (s) => String(s ?? "").replace(/&/g,"&"+"amp;").replace(/</g,"&"+"lt;").replace(/"/g,"&"+"quot;");

const state = { tab: "all", q: "", loading: false };

function kindOf(status) {
  const s = String(status ?? "");
  if (s === "enrolled" || s === "confirmed" || s === "paid") return "enrolled";
  if (s === "payment_submitted") return "review";
  if (s === "pending_payment" || s === "expired") return "pending";
  if (s === "rejected") return "rejected";
  if (s === "cancelled" || s === "refunded") return "cancelled";
  return "cancelled";
}

function chipLabel(kind) {
  if (kind === "enrolled") return "Enrolled";
  if (kind === "review") return "In review";
  if (kind === "pending") return "Awaiting payment";
  if (kind === "rejected") return "Rejected";
  return "Cancelled";
}

function tsVal(v) {
  try {
    if (!v) return 0;
    if (typeof v.toMillis === "function") return v.toMillis();
    if (typeof v.toDate === "function") return v.toDate().getTime();
    const n = new Date(v).getTime();
    return Number.isFinite(n) ? n : 0;
  } catch { return 0; }
}

function unpackPay(r) {
  const raw = String(r?.paymentRef || "").trim();
  let conf = raw, ghz = String(r?.paymentReference || r?.transferRef || "").trim(), mid = String(r?.paymentMethodId || "").trim(), at = "";
  if (raw.startsWith("{") && raw.endsWith("}")) {
    try {
      const o = JSON.parse(raw);
      if (o && typeof o === "object") {
        conf = String(o.conf || "");
        ghz = String(o.ghz || ghz);
        mid = String(o.mid || mid);
        at = String(o.at || "");
      }
    } catch (_) {}
  }
  return { conf, ghz, mid, at };
}

function activityMs(r) {
  const p = unpackPay(r);
  return tsVal(r?.paymentSubmittedAt) || tsVal(p.at) || tsVal(r?.updatedAt) || tsVal(r?.createdAt);
}

function isDateOnly(v) {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v.trim());
}
function dateParts(r) {
  const p = (n) => String(n).padStart(2, "0");
  const fmt = (ms, withTime) => {
    if (!ms) return { d: "—", t: "" };
    const d = new Date(ms);
    return { d: p(d.getDate()) + "/" + p(d.getMonth() + 1) + "/" + d.getFullYear(), t: withTime ? p(d.getHours()) + ":" + p(d.getMinutes()) : "" };
  };
  if (r?.paymentSubmittedAt) return fmt(tsVal(r.paymentSubmittedAt), true);
  const packed = unpackPay(r).at;
  if (packed && !isDateOnly(packed)) return fmt(tsVal(packed), true);
  const d = r?.paymentDate;
  if (d && isDateOnly(d)) {
    const [y, m, day] = d.trim().split("-");
    return { d: day + "/" + m + "/" + y, t: "" };
  }
  if (d && tsVal(d)) return fmt(tsVal(d), !isDateOnly(d));
  return fmt(tsVal(r?.updatedAt) || tsVal(r?.createdAt), !!tsVal(r?.updatedAt));
}

function priceTag(r) {
  const n = Number(r?.amount);
  if (!Number.isFinite(n) || n <= 0) return "Free";
  const cur = String(r?.currency || "USD").trim() || "USD";
  return n + " " + cur;
}

function courseOf(r, catalog) {
  const list = Array.isArray(catalog) ? catalog : [];
  return list.find((c) => (c?.id ?? "") === (r?.courseId ?? "")) || null;
}

// Show the course's current name: a registration keeps the title it was made with, so a renamed course would look stale.
function liveTitle(r, catalog, live) {
  return (live && live[r?.courseId]) || courseOf(r, catalog)?.title || r?.courseTitle || "Course";
}

function methodMeta(r) {
  const p = unpackPay(r);
  const id = String(p.mid || "").toLowerCase();
  const lab = String(r?.paymentMethod || "");
  const byId = { wu: { src: "./pay-wu.png", name: "Western Union" }, whish: { src: "./pay-whish.png", name: "Whish Money" }, omt: { src: "./pay-omt.png", name: "OMT" }, payoneer: { src: "./pay-payoneer.png", name: "Payoneer" } };
  if (byId[id]) return byId[id];
  const l = lab.toLowerCase();
  if (/western|wu/.test(l)) return byId.wu;
  if (/whish/.test(l)) return byId.whish;
  if (/omt/.test(l)) return byId.omt;
  if (/payoneer/.test(l)) return byId.payoneer;
  return { src: "", name: lab || "—" };
}

function reasonText(r) {
  const s = String(r?.rejectNote || r?.rejectReason || r?.reason || "").trim();
  if (!s || /^rejected$/i.test(s)) return "";
  return s;
}

function actions(r, kind, course, opts) {
  const id = esc(r?.id ?? "");
  if (kind === "pending") {
    return `<button class="srg-btn pri" type="button" data-mr2-resume="${id}">${priceTag(r) === "Free" ? "Submit registration" : "Complete payment"}</button>
      <button class="srg-btn ghost danger" type="button" data-mr2-cancel="${id}">Cancel registration</button>`;
  }
  if (kind === "review") {
    return `<span class="srg-wait"><i></i>${priceTag(r) === "Free" ? "Awaiting academy confirmation" : "Awaiting confirmation"}</span>
      <button class="srg-btn ghost danger" type="button" data-mr2-cancel="${id}">Cancel registration</button>`;
  }
  if (kind === "enrolled") {
    const cid = encodeURIComponent(String(r?.courseId ?? ""));
    return `<a class="srg-btn pri" href="./student.html#course/${cid}">Open course</a><a class="srg-btn ghost" href="./receipt.html#${id}" target="_blank" rel="noopener">Receipt</a>`;
  }
  if (kind === "cancelled" || kind === "rejected") {
    const bits = [];
    if (kind === "rejected") bits.push(`<button class="srg-btn pri" type="button" data-mr2-resume="${id}">Resubmit payment</button>`);
    if (canRegisterForCourse(course || {}) && opts.emailVerified) bits.push(`<button class="srg-btn ghost" type="button" data-mr2-reopen="${id}">Register again</button>`);
    bits.push(`<button class="srg-btn link danger" type="button" data-mr2-delete="${id}">Remove</button>`);
    return bits.join("");
  }
  return "";
}

function schedLine(course) {
  const sch = course ? formatSchedule(course) : { daysLine: "", timeLine: "" };
  const days = String(sch.daysLine || "").replace(/ \u00b7 /g, ", ");
  let time = String(sch.timeLine || "").replace(/\s*Beirut time\s*/gi, "").trim();
  return [days, time].filter(Boolean).join(" · ");
}

function ensureCss() {
  if (document.getElementById("srg-css")) return;
  const l = document.createElement("link"); l.id = "srg-css"; l.rel = "stylesheet"; l.href = "./StudentRegistrations.css?v=r2"; document.head.appendChild(l);
}
function stepsHtml(kind, free) {
  // Registered → Payment submitted → Enrolled (free courses skip payment)
  const steps = free ? ["Registered", "Academy review", "Enrolled"] : ["Registered", "Payment submitted", "Enrolled"];
  let done = 1;
  if (kind === "review") done = free ? 1 : 2;
  if (kind === "enrolled") done = steps.length;
  const bad = kind === "rejected" || kind === "cancelled";
  return `<ol class="srg-steps${bad ? " bad" : ""}">${steps.map((st, i) => {
    const cls = bad ? (i === 0 ? "ok" : (i === 1 ? "x" : "")) : (i < done ? "ok" : (i === done ? "cur" : ""));
    const lab = bad && i === 1 ? (kind === "rejected" ? "Payment rejected" : "Cancelled") : st;
    return `<li class="${cls}"><i>${cls === "ok" ? "✓" : cls === "x" ? "✕" : i + 1}</i><span>${esc(lab)}</span></li>`;
  }).join("")}</ol>`;
}
function rowHtml(r, opts) {
  const kind = kindOf(r?.status);
  const course = courseOf(r, opts.catalog);
  const title = liveTitle(r, opts.catalog, opts.live);
  const pay = unpackPay(r);
  const mm = methodMeta(r);
  const when = dateParts(r);
  const why = kind === "rejected" ? reasonText(r) : "";
  const free = priceTag(r) === "Free";
  const cover = coverMarkup(course || { id: r?.courseId, title }, "srg-thumb");
  const sched = schedLine(course);
  const hint = kind === "pending" ? (free ? "Submit your registration so the academy can confirm your seat." : "Complete your payment to secure your seat.")
    : kind === "review" ? (free ? "We received your registration. The academy will review it and confirm your seat." : "We received your payment details. The academy will confirm your seat shortly.")
    : kind === "rejected" ? "Your payment could not be confirmed. Please check the details and resubmit."
    : kind === "cancelled" ? "This registration was cancelled." : "";
  const submittedLabel = kind === "enrolled" || kind === "review" ? "Submitted" : "Registered";
  return `<article class="srg-tk ${kind}">
    <div class="srg-tk-main">
      <div class="srg-tk-cv">${cover}</div>
      <div class="srg-tk-body">
        <div class="srg-tk-tl"><span class="srg-pill ${kind}"><i></i>${esc(chipLabel(kind))}</span>${sched ? `<span class="srg-sub">${esc(sched)}</span>` : ""}</div>
        <h3>${esc(title)}</h3>
        ${stepsHtml(kind, free)}
        <div class="srg-facts">
          ${free ? `<span><small>Payment</small><b>No payment needed</b></span>` : (mm.name && mm.name !== "—" ? `<span><small>Method</small><b class="srg-meth">${mm.src ? `<img src="${esc(mm.src)}" alt="" height="16">` : ""}${esc(mm.name)}</b></span>` : "")}
          ${!free && pay.ghz ? `<span><small>Reference</small><b class="srg-ref">${esc(pay.ghz)}<button type="button" class="srg-copy" data-copy="${esc(pay.ghz)}" aria-label="Copy reference">Copy</button></b></span>` : ""}
          <span><small>${submittedLabel}</small><b>${esc(when.d)}${when.t ? ` <em>${esc(when.t)}</em>` : ""}</b></span>
        </div>
        ${hint || why ? `<p class="srg-note ${kind}">${why ? `<b>Reason:</b> ${esc(why)}` : esc(hint)}</p>` : ""}
      </div>
    </div>
    <div class="srg-tk-stub">
      <small>${free ? "Course fee" : "Amount"}</small>
      <b class="srg-amt">${esc(priceTag(r))}</b>
      <div class="srg-acts">${actions(r, kind, course, opts)}</div>
    </div>
  </article>`;
}

function inTab(r, tab) {
  const k = kindOf(r?.status);
  if (tab === "all") return true;
  if (tab === "pending") return k === "pending";
  if (tab === "review") return k === "review";
  if (tab === "enrolled") return k === "enrolled";
  if (tab === "closed") return k === "cancelled" || k === "rejected";
  return true;
}

// In review first, then action needed, enrolled, and cancelled/rejected; newest first within each group.
const KIND_RANK = { review: 0, pending: 1, enrolled: 2, rejected: 3, cancelled: 4 };
function sortRegs(list) {
  return [...list].sort((a, b) => {
    const ra = KIND_RANK[kindOf(a.status)] ?? 5, rb = KIND_RANK[kindOf(b.status)] ?? 5;
    if (ra !== rb) return ra - rb;
    const cmp = activityMs(b) - activityMs(a);
    if (cmp !== 0) return cmp;
    return String(a.id || "").localeCompare(String(b.id || ""));
  });
}

export function renderMyRegistrationsV2(opts) {
  const host = opts?.host;
  if (!host) return false;
  try {
    const regs = Array.isArray(opts.regs) ? opts.regs : [];
    const catalog = Array.isArray(opts.catalog) ? opts.catalog : [];
    const nEn = regs.filter((r) => kindOf(r.status) === "enrolled").length;
    const nPend = regs.filter((r) => kindOf(r.status) === "pending").length;
    const nRev = regs.filter((r) => kindOf(r.status) === "review").length;
    const nClosed = regs.filter((r) => {
      const k = kindOf(r.status);
      return k === "cancelled" || k === "rejected";
    }).length;
    const tab = ["all","pending","review","enrolled","closed"].includes(state.tab) ? state.tab : "all";
    const qq = String(state.q || "").trim().toLowerCase();
    const list = sortRegs(regs.filter((r) => {
      if (!inTab(r, tab)) return false;
      if (!qq) return true;
      const p = unpackPay(r);
      return [liveTitle(r, catalog, opts.liveTitles), r.courseTitle, p.ghz, r.paymentMethod].join(" ").toLowerCase().includes(qq);
    }));

    ensureCss();
    const phone = typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches;
    const t0 = phone ? performance.now() : 0;
    if (opts.loading) {
      host.innerHTML = `<div class="mr2-wrap srg"><div class="srg-head"><div><h2>My registrations</h2><p>Track your course registrations and payments.</p></div></div><div class="srg-sk"></div><div class="srg-sk"></div></div>`;
      if (phone) { try { console.log("[ghz-perf] page regs skeleton", Math.round(performance.now() - t0) + "ms"); } catch {} }
      return true;
    }

    const empty = qq || tab !== "all"
      ? `<div class="srg-empty"><div>🔍</div><p>No registrations here</p><button class="srg-btn ghost" type="button" data-mr2-tab="all">Show all</button></div>`
      : `<div class="srg-empty"><div>📋</div><p>No registrations yet</p><span>Find a course that fits you and register in a few steps.</span><button class="srg-btn pri" type="button" data-mr2-browse>Browse courses</button></div>`;
    const tabBtn = (id, label, n) => `<button type="button" class="srg-tab${tab === id ? " on" : ""}" data-mr2-tab="${id}">${label}<b${id === "pending" && n ? ' class="hot"' : ""}>${n}</b></button>`;
    const hadFocus = document.activeElement?.matches?.("[data-mr2-q]");
    host.innerHTML = `<div class="mr2-wrap srg">
      <div class="srg-head"><div><h2>My registrations</h2><p>Track your course registrations and payments.</p></div>
        <label class="srg-in"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input type="search" placeholder="Search course or reference…" aria-label="Search registrations" value="${esc(state.q)}" data-mr2-q /></label></div>
      <div class="srg-kpis">
        <div class="srg-kpi rev"><i>⏳</i><span><b>${nRev}</b><small>In review</small></span></div>
        <div class="srg-kpi pend${nPend ? " hot" : ""}"><i>💳</i><span><b>${nPend}</b><small>Action needed</small></span></div>
        <div class="srg-kpi en"><i>🎓</i><span><b>${nEn}</b><small>Enrolled</small></span></div>
        <div class="srg-kpi cl"><i>🗂</i><span><b>${nClosed}</b><small>Cancelled / rejected</small></span></div>
      </div>
      <div class="srg-tabs" role="tablist">
        ${tabBtn("all", "All", regs.length)}${tabBtn("review", "In review", nRev)}${tabBtn("pending", "Action needed", nPend)}${tabBtn("enrolled", "Enrolled", nEn)}${tabBtn("closed", "Closed", nClosed)}
      </div>
      ${list.length ? `<div class="srg-list">${list.map((r) => rowHtml(r, { catalog, live: opts.liveTitles, emailVerified: !!opts.emailVerified })).join("")}</div>` : empty}
    </div>`;
    if (hadFocus) { const qi = host.querySelector("[data-mr2-q]"); if (qi) { qi.focus(); try { qi.setSelectionRange(qi.value.length, qi.value.length); } catch (_) {} } }
    try { hydrateCovers(host); } catch (_) {}
    if (phone) { try { console.log("[ghz-perf] page regs first-card", Math.round(performance.now() - t0) + "ms", list.length); console.log("[ghz-perf] page regs all-cards", Math.round(performance.now() - t0) + "ms"); } catch {} }

    host.querySelector("[data-mr2-q]")?.addEventListener("input", (ev) => {
      state.q = ev.target.value;
      renderMyRegistrationsV2(opts);
    });

    host.onclick = (e) => {
      const copy = e.target?.closest?.("[data-copy]");
      if (copy) {
        e.preventDefault();
        const prev = copy.textContent;
        try { navigator.clipboard.writeText(copy.getAttribute("data-copy") || ""); copy.textContent = "Copied"; setTimeout(() => { copy.textContent = prev; }, 2000); } catch (_) {}
        return;
      }
      const t = e.target?.closest?.("[data-mr2-tab],[data-mr2-browse],[data-mr2-paid],[data-mr2-resume],[data-mr2-receipt],[data-mr2-cancel],[data-mr2-reopen],[data-mr2-delete]");
      if (!t) return;
      if (t.hasAttribute("data-mr2-tab")) {
        state.tab = t.getAttribute("data-mr2-tab") || "all";
        renderMyRegistrationsV2(opts);
        return;
      }
      if (t.hasAttribute("data-mr2-browse")) { opts.onBrowse?.(); return; }
      if (t.hasAttribute("data-mr2-paid")) { opts.onPaid?.(t.getAttribute("data-mr2-paid"), t); return; }
      if (t.hasAttribute("data-mr2-resume")) { opts.onResume?.(t.getAttribute("data-mr2-resume"), t); return; }
      if (t.hasAttribute("data-mr2-receipt")) { opts.onReceipt?.(t.getAttribute("data-mr2-receipt"), t); return; }
      if (t.hasAttribute("data-mr2-cancel")) { opts.onCancel?.(t.getAttribute("data-mr2-cancel"), t); return; }
      if (t.hasAttribute("data-mr2-reopen")) { opts.onReopen?.(t.getAttribute("data-mr2-reopen"), t); return; }
      if (t.hasAttribute("data-mr2-delete")) { opts.onDelete?.(t.getAttribute("data-mr2-delete"), t); return; }
    };
    opts.onReady?.();
    return true;
  } catch (e) {
    const code = (e?.code || "error") + ": " + (e?.message || e);
    host.innerHTML = `<div class="mr2-fail"><p>Could not load registrations (${esc(code)})</p><button class="btn btn-sm" type="button" data-classic>Use classic view</button></div>`;
    host.onclick = (ev) => { if (ev.target?.closest?.("[data-classic]")) opts.onClassic?.(); };
    return false;
  }
}
