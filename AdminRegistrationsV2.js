import { createElement as e, useEffect, useMemo, useState, Component } from "https://esm.sh/react@18.3.1";
import { createRoot } from "https://esm.sh/react-dom@18.3.1/client";
import { AdminPdfButton, fmtPdfDate } from "./AdminPdfExport.js?v=r9";
import { ConfirmDialog } from "./ConfirmDialog.js";
import { REJECT_REASONS } from "./reg-reasons.js";

function showSecErr(host, err, retry) {
  if (!host) return;
  const msg = String((err && (err.message || err.code)) || err || "error");
  host.innerHTML = '<div style="margin:16px;padding:16px;background:#fff;border:1px solid #E5EAF1;border-radius:14px;max-width:480px;font-family:system-ui,sans-serif"><p style="margin:0 0 8px;font-weight:650">This section could not load</p><p style="margin:0 0 12px;color:#64748B;font-size:14px"></p><button type="button" style="height:36px;padding:0 14px;border:0;border-radius:10px;background:#2563EB;color:#fff;font-weight:600;cursor:pointer">Retry</button></div>';
  const p = host.querySelector("p:nth-of-type(2)");
  if (p) p.textContent = msg;
  const b = host.querySelector("button");
  if (b) b.onclick = () => { try { retry(); } catch (e2) { showSecErr(host, e2, retry); } };
}

class Boundary extends Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err) { console.error("AdminRegistrationsV2", err); }
  render() {
    if (this.state.err) {
      return e("div", { className: "admin-regs arv2" },
        e("p", { className: "arv2-err" }, "Registrations could not load"),);
    }
    return this.props.children;
  }
}

const EDGE = ["#2563EB", "#16A34A", "#D97706", "#7C3AED", "#0EA5E9", "#EC4899"];
const hue = (id) => { let h = 0; String(id || "").split("").forEach((c) => { h = (h * 31 + c.charCodeAt(0)) >>> 0; }); return EDGE[h % EDGE.length]; };
const initials = (n) => String(n || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
const avBg = (n) => { let h = 0; String(n || "").split("").forEach((c) => { h = (h * 17 + c.charCodeAt(0)) % 360; }); return `linear-gradient(135deg,hsl(${h},62%,42%),hsl(${(h+40)%360},70%,56%))`; };
function tsMs(v) { try { if (!v) return 0; if (v.toMillis) return v.toMillis(); if (v.toDate) return v.toDate().getTime(); const t = new Date(v).getTime(); return isNaN(t) ? 0 : t; } catch { return 0; } }
function ago(ms) {
  if (!ms) return "—";
  const s = Math.max(0, Date.now() - ms);
  if (s < 60000) return "now";
  if (s < 3600000) return Math.round(s / 60000) + "m";
  if (s < 86400000) return Math.round(s / 3600000) + "h";
  return Math.round(s / 86400000) + "d";
}
function fullDate(ms) { return ms ? new Date(ms).toLocaleString() : "—"; }
function fmtStamp(v) {
  const ms = tsMs(v);
  if (!ms) return "—";
  const p = dateParts(ms);
  return p.d + (p.t ? " " + p.t : "");
}
function isDateOnly(v) {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v.trim());
}
function unpackPay(r) {
  const raw = String(r?.paymentRef || "").trim();
  let conf = raw, ghz = String(r?.paymentReference || "").trim(), sender = String(r?.paymentSender || "").trim(), note = String(r?.paymentNote || "").trim(), mid = String(r?.paymentMethodId || "").trim(), at = "";
  if (raw.startsWith("{") && raw.endsWith("}")) {
    try {
      const o = JSON.parse(raw);
      if (o && typeof o === "object") {
        conf = String(o.conf || o.paymentRef || "");
        ghz = String(o.ghz || o.paymentReference || ghz);
        sender = String(o.sender || o.paymentSender || sender);
        note = String(o.note || o.paymentNote || note);
        mid = String(o.mid || o.paymentMethodId || mid);
        at = String(o.at || "");
      }
    } catch (_) {}
  }
  return { conf, ghz, sender, note, mid, at };
}
function submittedLabel(r) {
  if (r?.paymentSubmittedAt) return fmtStamp(r.paymentSubmittedAt);
  const packed = unpackPay(r).at;
  if (packed) return fmtStamp(packed);
  const d = r?.paymentDate;
  if (!d) return "—";
  if (isDateOnly(d)) {
    const [y, m, day] = d.trim().split("-");
    return day + "/" + m + "/" + y;
  }
  return fmtStamp(d);
}
function dateParts(ms) {
  if (!ms) return { d: "—", t: "" };
  const d = new Date(ms);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return { d: dd + "/" + mm + "/" + yyyy, t: hh + ":" + mi };
}
function labelOf(st) {
  return ({ pending_payment: "Awaiting payment", payment_submitted: "Needs review", paid: "Paid", enrolled: "Confirmed", confirmed: "Confirmed", cancelled: "Cancelled", rejected: "Rejected", expired: "Expired", refunded: "Refunded" })[st] || st;
}
function activityMs(r) {
  const p = unpackPay(r);
  return tsMs(r.paymentSubmittedAt) || tsMs(p.at) || tsMs(r.updatedAt) || tsMs(r.createdAt);
}
function methodMeta(r) {
  const p = unpackPay(r);
  const id = String(p.mid || r.paymentMethodId || "").toLowerCase();
  const lab = String(r.paymentMethod || "");
  const byId = { wu: { src: "./pay-wu.png", name: "Western Union" }, whish: { src: "./pay-whish.png", name: "Whish Money" }, omt: { src: "./pay-omt.png", name: "OMT" }, payoneer: { src: "./pay-payoneer.png", name: "Payoneer" }, card: { src: "./pay-visa.png", name: "Card" } };
  if (byId[id]) return byId[id];
  const l = lab.toLowerCase();
  if (/western|wu/.test(l)) return byId.wu;
  if (/whish/.test(l)) return byId.whish;
  if (/omt/.test(l)) return byId.omt;
  if (/payoneer/.test(l)) return byId.payoneer;
  return { src: "", name: lab || "—" };
}
function csvEscape(v) { return '"' + String(v ?? "").replace(/"/g, '""') + '"'; }
function pillClass(st) {
  if (st === "payment_submitted") return "review";
  if (st === "pending_payment") return "wait";
  if (st === "enrolled" || st === "confirmed") return "ok";
  if (st === "rejected") return "rej";
  return "gray";
}
function bucket(st) {
  if (st === "payment_submitted") return "review";
  if (st === "pending_payment") return "wait";
  if (st === "enrolled" || st === "confirmed") return "ok";
  if (st === "cancelled" || st === "rejected") return "cancel";
  return "other";
}
function issueLabel(it) {
  const p = String(it.problem || "");
  if (it.kind === "missing" || /no enrollment/i.test(p)) return { text: "Confirmed but no enrollment", cls: "blue" };
  if (/rejected/i.test(p)) return { text: "Still enrolled after rejected", cls: "amber" };
  if (/cancelled/i.test(p)) return { text: "Still enrolled after cancelled", cls: "amber" };
  return { text: p || "Still enrolled after rejected", cls: "amber" };
}

function Page({ regs, courses, error, loading, onRetry, onConfirm, onReject, onCancel, onRefresh, onAudit, onFix }) {
  regs = Array.isArray(regs) ? regs : [];
  courses = Array.isArray(courses) ? courses : [];
  const [tab, setTab] = useState("all");
  const [cid, setCid] = useState("");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(null);
  const [ask, setAsk] = useState(null);
  const [audit, setAudit] = useState(null);
  const [picked, setPicked] = useState({});
  const [busy, setBusy] = useState(false);
  const [fixedN, setFixedN] = useState(0);
  const [rejectWhy, setRejectWhy] = useState("");
  const [rejectOther, setRejectOther] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const n = regs.find((x) => x.id === open.id);
    if (n) setOpen(n);
  }, [regs]);

  useEffect(() => {
    const quiet = () => onRefresh?.();
    const id = setInterval(quiet, 90000);
    window.addEventListener("focus", quiet);
    const onFilter = (ev) => {
      const name = String(ev.detail?.q || "").trim();
      const courseId = String(ev.detail?.courseId || "").trim();
      if (name) setQ(name);
      if (courseId) setCid(courseId);
    };
    window.addEventListener("ghz-filter-regs", onFilter);
    return () => { clearInterval(id); window.removeEventListener("focus", quiet); window.removeEventListener("ghz-filter-regs", onFilter); };
  }, [onRefresh]);

  const counts = useMemo(() => {
    const review = regs.filter((r) => bucket(r.status) === "review").length;
    const wait = regs.filter((r) => bucket(r.status) === "wait").length;
    const ok = regs.filter((r) => bucket(r.status) === "ok").length;
    const cancel = regs.filter((r) => bucket(r.status) === "cancel" || bucket(r.status) === "other").length;
    return { review, wait, ok, cancel, all: review + wait + ok + cancel };
  }, [regs]);

  const courseTitle = (r) => r.courseTitle || (courses.find((c) => c.id === r.courseId) || {}).title || "Course";

  const [meth, setMeth] = useState("");
  const [when, setWhen] = useState("");
  const [sel, setSel] = useState({});
  const [bulkBusy, setBulkBusy] = useState("");
  const methods = useMemo(() => [...new Set(regs.map((r) => methodMeta(r).name).filter((x) => x && x !== "—"))].sort(), [regs]);
  const courseOf = (id) => courses.find((c) => c.id === id) || {};
  const rows = useMemo(() => {
    const qq = q.trim().toLowerCase();
    const now = Date.now();
    const since = when === "7" ? now - 7 * 86400000 : when === "30" ? now - 30 * 86400000 : when === "month" ? new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime() : 0;
    const list = regs.filter((r) => {
      if (tab !== "all" && (tab === "cancel" ? (bucket(r.status) !== "cancel" && bucket(r.status) !== "other") : bucket(r.status) !== tab)) return false;
      if (cid && r.courseId !== cid) return false;
      if (meth && methodMeta(r).name !== meth) return false;
      if (since && activityMs(r) < since) return false;
      if (!qq) return true;
      const p = unpackPay(r);
      return [r.studentName, r.studentEmail, r.studentId, r.courseTitle, p.ghz, p.conf, p.sender, r.receiptNo, r.phone].join(" ").toLowerCase().includes(qq);
    });
    return [...list].sort((a, b) => {
      const ra = bucket(a.status) === "review" ? 0 : 1, rb = bucket(b.status) === "review" ? 0 : 1;
      if (ra !== rb) return ra - rb;
      if (ra === 0) return activityMs(a) - activityMs(b);
      const cmp = activityMs(b) - activityMs(a);
      return cmp !== 0 ? cmp : String(a.id || "").localeCompare(String(b.id || ""));
    });
  }, [regs, tab, cid, q, meth, when, courses]);
  const money = (n, cur) => Number(n || 0).toLocaleString("en-US") + " " + (cur || "USD");
  const sum = (list) => list.reduce((t, r) => t + (Number(r.amount) || 0), 0);
  const revList = regs.filter((r) => bucket(r.status) === "review");
  const waitList = regs.filter((r) => bucket(r.status) === "wait");
  const okList = regs.filter((r) => bucket(r.status) === "ok");
  const oldest = revList.length ? Math.min(...revList.map(activityMs).filter(Boolean)) : 0;
  const selIds = Object.keys(sel).filter((k) => sel[k] && regs.some((r) => r.id === k && bucket(r.status) === "review"));
  const selRows = regs.filter((r) => selIds.includes(r.id));
  const timing = (r) => {
    const c = courseOf(r.courseId); const st = String(c.status || "");
    if (st === "Completed") return "Completed";
    const m = String(c.startDate || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) { const d = Math.round((new Date(+m[1], +m[2] - 1, +m[3]) - new Date(new Date().toDateString())) / 86400000); if (d > 1) return "Starts in " + d + " days"; if (d === 1) return "Starts tomorrow"; if (d === 0) return "Starts today"; }
    return st === "Open" || st === "Closed" ? "Ongoing" : st === "Coming soon" ? "Scheduled" : "";
  };
  const agoTxt = (ms) => { if (!ms) return "—"; const s2 = Date.now() - ms; if (s2 < 3600000) return Math.max(1, Math.round(s2 / 60000)) + " min ago"; if (s2 < 86400000) return Math.round(s2 / 3600000) + " h ago"; const d = Math.round(s2 / 86400000); if (d === 1) return "yesterday"; if (d < 7) return d + " days ago"; return new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short" }); };
  const openReview = (r) => { if (window.__ghzAdminTools?.openReview) window.__ghzAdminTools.openReview(r?.id); else if (r) setOpen(r); };
  const remind = (r) => {
    const amt = money(r.amount, r.currency);
    const msg = "Hello " + (r.studentName || "").split(" ")[0] + ", this is GHz Academy. Your registration for " + courseTitle(r) + " is waiting for payment (" + amt + "). You can complete it from My registrations: https://www.ghzacademy.com/student.html#regsv2";
    const ph = String(r.phone || "").replace(/[^\d]/g, "");
    if (ph.length >= 8) window.open("https://wa.me/" + ph + "?text=" + encodeURIComponent(msg), "_blank", "noopener");
    else if (r.studentEmail) location.href = "mailto:" + r.studentEmail + "?subject=" + encodeURIComponent("Your GHz Academy registration") + "&body=" + encodeURIComponent(msg);
  };
  const approveSelected = async () => {
    if (!selRows.length || !window.__ghzRegActions?.confirm) return;
    let n = 0;
    for (const r of selRows) { setBulkBusy("Approving " + (n + 1) + " of " + selRows.length + "…"); if (await window.__ghzRegActions.confirm(r, { quiet: true, noReload: true })) n++; }
    setBulkBusy(""); setSel({});
    window.__ghzRegActions.toast?.(n + " payment" + (n === 1 ? "" : "s") + " approved.");
    try { window.__ghzAdminTools?.invalidate(); window.dispatchEvent(new CustomEvent("ghz-admin-changed")); } catch (_) {}
    onRefresh?.();
  };

  const stOf = (r) => String(r.status || "");
  const isOk = (r) => stOf(r) === "enrolled" || stOf(r) === "confirmed";
  const isClosed = (r) => stOf(r) === "cancelled" || stOf(r) === "rejected";
  const acts = (r, stop) => {
    if (stOf(r) === "payment_submitted") {
      return e("div", { className: "arv2-acts", onClick: stop },
        e("button", { type: "button", className: "arv2-ok", title: "Open the payment review", onClick: () => { if (window.__ghzAdminTools?.openReview) window.__ghzAdminTools.openReview(r.id); else onConfirm(r); } }, "Review"),
        e("button", { type: "button", className: "arv2-no", onClick: () => { setOpen(r); setRejectWhy(REJECT_REASONS[0].label); } }, "Reject")
      );
    }
    if (isOk(r)) {
      return e("div", { className: "arv2-acts", onClick: stop },
        e("button", { type: "button", className: "arv2-no arv2-actw", onClick: () => setAsk(r) }, "Cancel")
      );
    }
    if (isClosed(r)) {
      return e("div", { className: "arv2-acts", onClick: stop },
        e("button", { type: "button", className: "arv2-ok arv2-actw", onClick: () => onConfirm(r) }, "Re-confirm")
      );
    }
    return e("div", { className: "arv2-acts", onClick: stop }, e("button", { type: "button", className: "arv2-view", onClick: () => setOpen(r) }, "View"));
  };

  if (error) {
    return e("div", { className: "admin-regs arv2" }, e("p", { className: "arv2-err" }, String(error)), e("button", { type: "button", className: "arv2-ok", onClick: onRetry }, "Try again"),);
  }
  const TABS = [["all", "All", counts.all], ["review", "Needs review", counts.review], ["wait", "Awaiting payment", counts.wait], ["ok", "Confirmed", counts.ok], ["cancel", "Rejected / cancelled", counts.cancel]];
  const runAudit = async () => { setBusy(true); const list = await onAudit?.(); setBusy(false); setAudit(Array.isArray(list) ? list : []); setPicked({}); setFixedN(0); };
  const action = (r) => {
    const b = bucket(r.status);
    if (b === "review") return e("button", { type: "button", className: "arx-btn ok", onClick: () => openReview(r) }, "Review");
    if (b === "wait") return e("button", { type: "button", className: "arx-btn", onClick: () => remind(r), title: "Send a payment reminder by WhatsApp or email" }, "Remind");
    if (b === "ok") return e("a", { className: "arx-btn", href: "./receipt.html#" + encodeURIComponent(r.id), target: "_blank", rel: "noopener" }, "Receipt");
    if (b === "cancel") return e("button", { type: "button", className: "arx-btn", onClick: () => onConfirm(r) }, "Re-confirm");
    return e("button", { type: "button", className: "arx-btn", onClick: () => setOpen(r) }, "Details");
  };
  const grouped = tab === "all" && revList.length > 0;
  const firstOther = grouped ? rows.findIndex((r) => bucket(r.status) !== "review") : -1;
  const nRevShown = grouped ? rows.filter((r) => bucket(r.status) === "review").length : 0;
  const tile = (k, cls, big, label, note) => e("button", { type: "button", key: k, className: "arx-kpi" + (cls ? " " + cls : "") + (tab === k ? " on" : ""), onClick: () => setTab(k) }, e("b", null, big), e("span", null, label), note ? e("em", null, note) : null);
  const rowEl = (r) => {
    const b = bucket(r.status);
    const p = unpackPay(r);
    const mm = methodMeta(r);
    const ref = b === "ok" && r.receiptNo ? r.receiptNo : (p.ghz || p.conf);
    const canSel = b === "review";
    return e("div", { role: "row", className: "arx-row" + (b === "review" ? " rv" : "") + (sel[r.id] ? " picked" : ""), key: r.id, onClick: () => setOpen(r) },
      e("div", { className: "arx-c arx-cb", role: "cell", onClick: (ev) => ev.stopPropagation() },
        canSel ? e("input", { type: "checkbox", checked: !!sel[r.id], "aria-label": "Select " + (r.studentName || "registration"), onChange: (ev) => setSel((x) => ({ ...x, [r.id]: ev.target.checked })) }) : null),
      e("div", { className: "arx-c arx-who", role: "cell" },
        e("span", { className: "arx-av", style: { background: avBg(r.studentName) } }, initials(r.studentName || r.studentEmail)),
        e("span", { className: "arx-who-t" }, e("b", { title: r.studentName || "" }, r.studentName || "Student"), e("small", { title: r.studentEmail || "" }, r.studentId || r.studentEmail || ""))),
      e("div", { className: "arx-c arx-course", role: "cell" }, e("span", { title: courseTitle(r) }, courseTitle(r)), timing(r) ? e("small", null, timing(r)) : null),
      e("div", { className: "arx-c arx-amt", role: "cell" }, money(r.amount, r.currency)),
      e("div", { className: "arx-c arx-pay", role: "cell" },
        b === "wait" ? e("span", { className: "arx-mut" }, "Not paid yet") :
        b === "cancel" && (r.rejectNote || r.rejectReason) ? [e("span", { key: "m" }, mm.name), e("small", { key: "n" }, "“" + (r.rejectNote || r.rejectReason) + "”")] :
        [e("span", { key: "m" }, mm.name), ref ? e("small", { key: "r", className: "arx-mono" }, ref) : null]),
      e("div", { className: "arx-c", role: "cell" }, e("span", { className: "arx-pill " + b }, labelOf(r.status))),
      e("div", { className: "arx-c arx-when", role: "cell", title: submittedLabel(r) }, agoTxt(activityMs(r))),
      e("div", { className: "arx-c arx-act", role: "cell", onClick: (ev) => ev.stopPropagation() }, action(r),
        e("button", { type: "button", className: "arx-btn arx-more", "aria-label": "Details", title: "Details", onClick: () => setOpen(r) }, "⋯"))
    );
  };

  return e("div", { className: "admin-regs arv2 arx" },
    e("div", { className: "arx-head" },
      e("div", null, e("h2", null, "Registrations"), e("p", null, "Payments and enrollments for every course")),
      e("div", { className: "arx-hacts" },
        e("button", { type: "button", className: "arx-btn lg", onClick: runAudit, disabled: busy }, busy ? "Checking…" : "Check enrollments"),
        e(AdminPdfButton, { page: "Registrations", getData: () => ({
          page: "Registrations",
          filters: "Status: " + (TABS.find((t) => t[0] === tab) || [])[1] + (cid ? " · Course: " + (courseOf(cid).title || cid) : "") + (meth ? " · Method: " + meth : "") + (q ? " · Search: " + q : ""),
          summary: "Total " + rows.length + " · Confirmed " + counts.ok + " · Pending " + (counts.review + counts.wait),
          columns: [{ key: "student", label: "Student" }, { key: "email", label: "Email" }, { key: "course", label: "Course" }, { key: "amount", label: "Amount" }, { key: "status", label: "Status" }, { key: "method", label: "Payment method" }, { key: "date", label: "Date" }],
          rows: rows.map((r) => ({ student: r.studentName || "Student", email: r.studentEmail || "—", course: courseTitle(r), amount: (r.amount || 0) + " " + (r.currency || ""), status: labelOf(r.status), method: r.paymentMethod || "—", date: submittedLabel(r) }))
        }) }),
        counts.review > 0 ? e("button", { type: "button", className: "arv2-review arx-revbtn", onClick: () => openReview(null) }, "Review payments (" + counts.review + ")") : null
      )
    ),
    e("div", { className: "arx-kpis" },
      tile("review", counts.review ? "amber" : "", String(counts.review), "Waiting for review", counts.review ? money(sum(revList)) + " · oldest " + agoTxt(oldest) : "All clear"),
      tile("wait", "", String(counts.wait), "Awaiting payment", counts.wait ? money(sum(waitList)) + " expected" : "None"),
      tile("ok", "", money(sum(okList)), "Confirmed revenue", counts.ok + " enrollment" + (counts.ok === 1 ? "" : "s")),
      tile("cancel", "", String(counts.cancel), "Rejected / cancelled", "All time")
    ),
    e("div", { className: "arx-tabs", role: "tablist" }, TABS.map(([k, lab, n]) => e("button", { type: "button", key: k, role: "tab", "aria-selected": tab === k, className: "arx-tab" + (tab === k ? " on" : ""), onClick: () => setTab(k) }, lab, e("em", null, n)))),
    e("div", { className: "arx-filters" },
      e("label", { className: "arx-search" }, e("svg", { viewBox: "0 0 24 24", width: 16, height: 16, fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", "aria-hidden": "true" }, e("circle", { cx: 11, cy: 11, r: 7 }), e("path", { d: "m20 20-3.5-3.5" })),
        e("input", { value: q, onChange: (ev) => setQ(ev.target.value), placeholder: "Search student, email, ID, transfer code or receipt", "aria-label": "Search registrations" })),
      e("select", { className: "arx-sel", value: cid, onChange: (ev) => setCid(ev.target.value), "aria-label": "Course" }, e("option", { value: "" }, "All courses"), courses.map((c) => e("option", { key: c.id, value: c.id }, c.title))),
      e("select", { className: "arx-sel", value: meth, onChange: (ev) => setMeth(ev.target.value), "aria-label": "Payment method" }, e("option", { value: "" }, "All methods"), methods.map((m) => e("option", { key: m, value: m }, m))),
      e("select", { className: "arx-sel", value: when, onChange: (ev) => setWhen(ev.target.value), "aria-label": "Date" }, e("option", { value: "" }, "Any date"), e("option", { value: "7" }, "Last 7 days"), e("option", { value: "30" }, "Last 30 days"), e("option", { value: "month" }, "This month"))
    ),
    selRows.length ? e("div", { className: "arx-bulk" },
      e("b", null, selRows.length + " selected"), e("span", null, "· " + money(sum(selRows))),
      e("span", { className: "arx-bulk-a" },
        e("button", { type: "button", className: "arx-btn ok", disabled: !!bulkBusy, onClick: approveSelected }, bulkBusy || ("Approve " + selRows.length)),
        e("button", { type: "button", className: "arx-btn ghost-d", disabled: !!bulkBusy, onClick: () => setSel({}) }, "Clear"))
    ) : null,
    e("div", { className: "arx-table", role: "table", "aria-label": "Registrations" },
      e("div", { className: "arx-th", role: "row" },
        e("div", { className: "arx-cb", role: "columnheader" }, revList.length && (tab === "all" || tab === "review") ? e("input", { type: "checkbox", "aria-label": "Select all payments waiting for review", checked: rows.filter((r) => bucket(r.status) === "review").length > 0 && rows.filter((r) => bucket(r.status) === "review").every((r) => sel[r.id]), onChange: (ev) => { const on = ev.target.checked; const n = {}; rows.filter((r) => bucket(r.status) === "review").forEach((r) => { n[r.id] = on; }); setSel(n); } }) : null),
        ["Student", "Course", "Amount", "Payment", "Status", "Sent", ""].map((h, i) => e("div", { key: i, role: "columnheader", className: i === 2 ? "arx-amt" : "" }, h))),
      loading ? [1, 2, 3].map((i) => e("div", { className: "arx-row arx-skrow", key: i }, e("div", { className: "arv2-sk" }))) :
      !regs.length ? e("div", { className: "arx-empty" }, e("p", null, "No registrations yet")) :
      !rows.length ? e("div", { className: "arx-empty" }, e("p", null, "No registrations match"), e("button", { type: "button", className: "arx-btn", onClick: () => { setTab("all"); setCid(""); setQ(""); setMeth(""); setWhen(""); } }, "Clear filters")) :
      rows.map((r, i) => [
        grouped && i === 0 && nRevShown ? e("div", { className: "arx-grp rv", key: "g1" }, "Needs review · " + nRevShown) : null,
        grouped && i === firstOther ? e("div", { className: "arx-grp", key: "g2" }, "Everything else · " + (rows.length - nRevShown)) : null,
        rowEl(r)
      ])
    ),
    open ? e("div", { className: "arv2-dim", onClick: () => { setOpen(null); setRejectWhy(""); setRejectOther(""); } }) : null,
    open ? (() => {
      const pay = unpackPay(open);
      const amt = (open.amount || 0) + " " + (open.currency || "USD");
      const row = (lab, val, extra) => e("div", { className: "arv2-kv" }, e("span", { className: "arv2-k" }, lab), e("span", { className: extra || "arv2-v" }, val || "—"));
      const ghz = pay.ghz || "—";
      return e("aside", { className: "arv2-draw", role: "dialog", "aria-label": "Registration details" },
        e("header", { className: "arv2-dhead" },
          e("div", { className: "arv2-av", style: { background: avBg(open.studentName) } }, initials(open.studentName || open.studentEmail)),
          e("div", { className: "arv2-dwho" },
            e("h3", null, open.studentName || "Student"),
            e("span", { className: "arv2-st " + pillClass(open.status) }, labelOf(open.status))
          ),
          e("button", { type: "button", className: "arv2-x", "aria-label": "Close", onClick: () => { setOpen(null); setRejectWhy(""); } }, "×"),
          e("div", { className: "arv2-hacts" },
          stOf(open) === "payment_submitted" ? e("button", { type: "button", className: "arv2-ok arv2-confirm", onClick: () => onConfirm(open) }, "Confirm payment") : null,
          stOf(open) === "payment_submitted" ? e("button", { type: "button", className: "arv2-no", onClick: async () => {
            if (!rejectWhy) { setRejectWhy(REJECT_REASONS[0].label); return; }
            const rr = REJECT_REASONS.find((x) => x.label === rejectWhy) || { message: "" };
            const extra = rejectOther.trim();
            if (!rr.message && !extra) { setRejectOther(""); document.querySelector(".arv2-tarea")?.focus(); return; }
            const note = [rr.message, extra].filter(Boolean).join(" ");
            await onReject(open, note);
            setRejectWhy(""); setRejectOther(""); setOpen(null);
          } }, rejectWhy ? "Save rejection" : "Reject") : null,
          isOk(open) ? e("button", { type: "button", className: "arv2-no", onClick: () => setAsk(open) }, "Cancel registration") : null,
          isClosed(open) ? e("button", { type: "button", className: "arv2-ok arv2-confirm", onClick: () => onConfirm(open) }, "Re-confirm") : null
          )
        ),
        e("div", { className: "arv2-dbody" },
          rejectWhy !== "" || stOf(open) === "payment_submitted" ? (rejectWhy !== "" ? e("div", { className: "arv2-rejbox" },
            e("p", { className: "arv2-g" }, "Why are you rejecting this payment?"),
            REJECT_REASONS.map((rr) =>
              e("label", { key: rr.label, className: "arv2-rlab" + (rejectWhy === rr.label ? " on" : "") },
                e("input", { type: "radio", name: "arv2rej", checked: rejectWhy === rr.label, onChange: () => setRejectWhy(rr.label) }),
                e("span", null, e("b", null, rr.label), rr.message ? e("small", null, rr.message) : e("small", null, "Write your own message below"))
              )
            ),
            e("textarea", { className: "arv2-tarea", value: rejectOther, onChange: (ev) => setRejectOther(ev.target.value), placeholder: rejectWhy === "Other" ? "Write the message the student will see" : "Optional: add details for the student (e.g. the amount you received)" }),
            e("p", { className: "arv2-rhint" }, "The student sees the reason and your note on their registration and in their notification.")
          ) : null) : null,
          e("p", { className: "arv2-g" }, "Payment"),
          row("Course", courseTitle(open)),
          row("Amount", amt),
          row("Payment method", open.paymentMethod || "—"),
          e("div", { className: "arv2-kv" },
            e("span", { className: "arv2-k" }, "Reference"),
            e("span", { className: "arv2-v arv2-mono" }, ghz,
              ghz !== "—" ? e("button", { type: "button", className: "arv2-copy", onClick: async (ev) => {
                ev.stopPropagation();
                try { await navigator.clipboard.writeText(ghz); setCopied(true); setTimeout(() => setCopied(false), 1400); } catch (_) {}
              } }, copied ? "Copied" : "Copy") : null
            )
          ),
          row("Confirmation number", pay.conf, "arv2-v arv2-mono"),
          row("Sender name", pay.sender),
          row("Student note", pay.note),
          row("Submitted at", submittedLabel(open)),
          e("p", { className: "arv2-g" }, "Student"),
          row("Student", (open.studentName || "Student") + (open.studentEmail ? " · " + open.studentEmail : "")),
          row("Registered at", fmtStamp(open.createdAt)),
        )
      );
    })() : null,
    e(ConfirmDialog, {
      open: !!ask,
      title: "Cancel this registration?",
      message: "The student will lose access to " + (ask ? courseTitle(ask) : "this course") + ". Their homework, quiz and attendance records are kept.",
      name: ask?.studentName,
      tone: "danger",
      confirmLabel: "Cancel registration",
      onCancel: () => setAsk(null),
      onConfirm: async () => { await onCancel(ask); setAsk(null); setOpen(null); }
    }),
    audit ? e("div", { className: "arv2-dim", onClick: () => setAudit(null) }) : null,
    audit ? e("div", { className: "arv2-check", role: "dialog", "aria-labelledby": "arv2-chk-title" },
      e("h3", { id: "arv2-chk-title" }, "Enrollment check"),
      e("p", { className: "arv2-chk-sub" }, "Enrollments that do not match their registration"),
      fixedN ? e("p", { className: "arv2-chk-ok" }, "Fixed " + fixedN + (fixedN === 1 ? " issue." : " issues.")) : null,
      !audit.length ? e("div", { className: "arv2-sync" }, e("span", { className: "arv2-tick" }, "✓"), e("p", null, "Everything is in sync")) : e("div", null,
        e("label", { className: "arv2-selall" },
          e("span", { className: "arv2-round" + (audit.length && audit.every((_, i) => picked[i]) ? " on" : "") }),
          e("input", { type: "checkbox", checked: audit.length > 0 && audit.every((_, i) => picked[i]), onChange: (ev) => {
            const on = ev.target.checked;
            const next = {};
            audit.forEach((_, i) => { next[i] = on; });
            setPicked(next);
          } }),
          "Select all"
        ),
        audit.map((it, i) => {
          const lab = issueLabel(it);
          return e("label", { key: i, className: "arv2-chk-row" },
            e("span", { className: "arv2-round" + (picked[i] ? " on" : "") }),
            e("input", { type: "checkbox", checked: !!picked[i], onChange: (ev) => setPicked((p) => ({ ...p, [i]: ev.target.checked })) }),
            e("div", { className: "arv2-av", style: { background: avBg(it.studentName) } }, initials(it.studentName)),
            e("span", { className: "arv2-chk-name" }, it.studentName || "Student"),
            e("span", { className: "arv2-chk-course" }, it.courseTitle || it.courseId || "Course"),
            e("span", { className: "arv2-prob " + lab.cls }, lab.text)
          );
        })
      ),
      e("div", { className: "arv2-chk-foot" },
        e("button", { type: "button", className: "arv2-view", onClick: () => setAudit(null) }, "Cancel"),
        e("button", {
          type: "button",
          className: "arv2-fixbtn",
          disabled: !audit.filter((_, i) => picked[i]).length,
          onClick: async () => {
            const sel = audit.filter((_, i) => picked[i]);
            if (!sel.length) return;
            await onFix(sel);
            setFixedN(sel.length);
            setBusy(true);
            const list = await onAudit?.();
            setBusy(false);
            setAudit(Array.isArray(list) ? list : []);
            setPicked({});
          }
        }, "Fix selected (" + audit.filter((_, i) => picked[i]).length + ")")
      )
    ) : null,);
}

let root;
export function renderAdminRegistrationsV2(host, opts = {}) {
  if (!host) return false;
  try {
    if (!root) root = createRoot(host);
    root.render(e(Boundary, null, e(Page, opts || {})));
    return true;
  } catch (err) {
    console.error("AdminRegistrationsV2", err);
    showSecErr(host, err, () => renderAdminRegistrationsV2(host, opts));
    return false;
  }
}
