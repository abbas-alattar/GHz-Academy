import { createElement as e, useEffect, useLayoutEffect, useMemo, useRef, useState, Component } from "https://esm.sh/react@18.3.1";
import { createRoot } from "https://esm.sh/react-dom@18.3.1/client";
import { createPortal } from "https://esm.sh/react-dom@18.3.1";
import { AdminPdfButton, fmtPdfDate } from "./AdminPdfExport.js?v=r9";
import { ConfirmDialog } from "./ConfirmDialog.js";
import { statusLabel, statusChipKind, statusChipShort, adminCourseTabLabel, matchesAdminCourseTab, registrationOpenLabel, canRegisterForCourse } from "./courseStatusLabel.js?v=r2";
import { coverMarkup, hydrateCovers } from "./coverFor.js?v=stu11-r7";
import { icon } from "./ghz-icons.js";

function showSecErr(host, err, retry) {
  if (!host) return;
  const msg = String((err && (err.message || err.code)) || err || "error");
  host.innerHTML = '<div style="margin:16px;padding:16px;background:#fff;border:1px solid #E5EAF1;border-radius:14px;max-width:480px;font-family:system-ui,sans-serif"><p style="margin:0 0 8px;font-weight:650">This section could not load</p><p style="margin:0 0 12px;color:#64748B;font-size:14px"></p><button type="button" style="height:36px;padding:0 14px;border:0;border-radius:10px;background:#2563EB;color:#fff;font-weight:600;cursor:pointer">Retry</button></div>';
  const p = host.querySelector("p:nth-of-type(2)");
  if (p) p.textContent = msg;
  const b = host.querySelector("button");
  if (b) b.onclick = () => { try { retry(); } catch (e2) { showSecErr(host, e2, retry); } };
}

const EDGE = ["#2563EB", "#16A34A", "#D97706", "#7C3AED", "#0EA5E9", "#EC4899"];
const hue = (id) => {
  let h = 0;
  String(id || "").split("").forEach((c) => { h = (h * 31 + c.charCodeAt(0)) >>> 0; });
  return EDGE[h % EDGE.length];
};
const initials = (n) => String(n || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
const avBg = (n) => {
  let h = 0; String(n || "").split("").forEach((c) => { h = (h * 17 + c.charCodeAt(0)) % 360; });
  return `linear-gradient(135deg, hsl(${h},62%,42%), hsl(${(h + 40) % 360},70%,56%))`;
};
function stClass(s) {
  if (s === "Open") return "open";
  if (s === "Coming soon") return "soon";
  if (s === "Closed") return "closed";
  if (s === "Completed") return "completed";
  if (s === "Archived") return "archived";
  if (s === "Draft") return "draft";
  return "draft";
}
const MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
function parseYmd(s) {
  const m = String(s || "").trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return { y: +m[1], mo: +m[2], d: +m[3] };
  const t = Date.parse(s);
  if (!Number.isFinite(t)) return null;
  const dt = new Date(t);
  return { y: dt.getFullYear(), mo: dt.getMonth() + 1, d: dt.getDate() };
}
function shortDay(p) { return p ? (p.d + " " + MON[p.mo - 1]) : ""; }
function fmtRange(start, end) {
  const a = parseYmd(start), b = parseYmd(end);
  if (!a && !b) return "";
  if (a && !b) return shortDay(a) + " " + a.y;
  if (!a && b) return shortDay(b) + " " + b.y;
  if (a.y === b.y) return shortDay(a) + " → " + shortDay(b) + " " + a.y;
  return shortDay(a) + " " + a.y + " → " + shortDay(b) + " " + b.y;
}
function delivery(c) {
  const days = Array.isArray(c.days) ? c.days.filter(Boolean) : [];
  const t = String(c.sessionTime || "").trim();
  const start = String(c.startDate || "").trim();
  const end = String(c.endDate || "").trim();
  const hasSched = days.length || t || start || end;
  if (!hasSched) return { dayLine: "Not set", range: "", tip: "Beirut time", line: "Not set" };
  const dayLine = days.length ? (days.join(" · ") + (t ? " · " + t : "")) : (t || "Not set");
  const range = fmtRange(start, end);
  return { dayLine, range, tip: "Beirut time", line: dayLine + (range ? " · " + range : "") };
}
function trainerBits(c, users) {
  const ids = c.trainerIds || (c.trainerId ? [c.trainerId] : []);
  const stored = Array.isArray(c.trainerNames) ? c.trainerNames : [];
  const names = ids.map((id, i) => {
    const s = String(stored[i] || "").trim();
    if (s) return s;
    return (users.find((u) => u.id === id || u.uid === id) || {}).name || "";
  }).filter(Boolean);
  const shown = names.slice(0, 2);
  const extra = Math.max(0, names.length - 2);
  return {
    names, shown,
    label: shown.join(", ") || "Unassigned",
    extra,
    all: names.join(", ") || "Unassigned",
    empty: !names.length
  };
}

class Boundary extends Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err) { console.error("AdminCoursesV2", err); }
  render() {
    if (this.state.err) {
      const err = this.state.err;
      const msg = String(err?.message || err?.code || err || "error");
      const path = err?.path ? String(err.path) : "courses";
      return e("div", { className: "admin-courses acv2" },
        e("p", { className: "acv2-err" }, "Courses could not load"),
        e("p", { style: { color: "#94A3B8", fontSize: 12, margin: "0 0 12px" } }, msg + " · " + path),
        e("button", { type: "button", className: "acv2-ok", onClick: () => { this.setState({ err: null }); this.props.onRetry?.(); } }, "Retry")
      );
    }
    return this.props.children;
  }
}

function icoPlus() {
  return e("svg", { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "#FFFFFF", strokeWidth: "2" },
    e("path", { d: "M12 5v14M5 12h14", strokeLinecap: "round" }));
}

function peopleIco() {
  return e("svg", { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", "aria-hidden": "true" },
    e("path", { d: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2", strokeLinecap: "round" }),
    e("circle", { cx: "9", cy: "7", r: "4" }),
    e("path", { d: "M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75", strokeLinecap: "round" }));
}
/* ---------- Option A: course cards ---------- */
const DAY = 86400000;
function todayMs() { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); }
function ymdMs(s) { const p = parseYmd(s); return p ? new Date(p.y, p.mo - 1, p.d).getTime() : NaN; }
function tsMs(v) { try { if (!v) return 0; if (v.toMillis) return v.toMillis(); if (v.toDate) return v.toDate().getTime(); if (typeof v.seconds === "number") return v.seconds * 1000; const t = new Date(v).getTime(); return isNaN(t) ? 0 : t; } catch { return 0; } }
function prettyTime(t) {
  const raw = String(t || "");
  const m = raw.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?\s*[-–]\s*(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (!m) return raw.replace(/,?\s*Beirut time/i, "").trim();
  const h24 = (h, ap) => { h = +h; if (ap) { ap = ap.toUpperCase(); if (ap === "PM" && h < 12) h += 12; if (ap === "AM" && h === 12) h = 0; } return h; };
  const f = (h, mi) => ((h % 12) || 12) + (mi !== "00" ? ":" + mi : "") + (h < 12 ? " AM" : " PM");
  const a = f(h24(m[1], m[3]), m[2]), b = f(h24(m[4], m[6]), m[5]);
  return (a.slice(-2) === b.slice(-2) ? a.slice(0, -3) : a) + "–" + b;
}
function setupOf(c) {
  const items = [
    ["Title and description", !!String(c.title || "").trim() && !!String(c.short || "").trim()],
    ["Trainer", !!(c.trainerIds || (c.trainerId ? [c.trainerId] : [])).length],
    ["Start date", !!String(c.startDate || "").trim()],
    ["Days and time", (Array.isArray(c.days) && c.days.length > 0) && !!String(c.sessionTime || "").trim()],
    ["Price", c.price !== undefined && c.price !== null && String(c.price) !== "" && Number(c.price) >= 0]
  ];
  return { done: items.filter((x) => x[1]).length, total: items.length, missing: items.filter((x) => !x[1]).map((x) => x[0]) };
}
function badgeOf(c) {
  const st = c.status || "", lab = statusLabel(c), t0 = todayMs();
  const s = ymdMs(c.startDate), en = ymdMs(c.endDate);
  if (st === "Draft") return { text: "Draft", k: "dr" };
  if (st === "Completed") return { text: "Completed", k: "cp" };
  if (st === "Archived") return { text: "Archived", k: "dr" };
  if (lab.indexOf("Scheduled") === 0) {
    if (!Number.isFinite(s)) return { text: "Scheduled · start date not set", k: "sc" };
    const d = Math.round((s - t0) / DAY);
    return { text: "Scheduled · " + (d <= 0 ? "starts today" : d === 1 ? "starts tomorrow" : "starts in " + d + " days"), k: "sc" };
  }
  let txt = "Ongoing";
  if (Number.isFinite(s) && s <= t0) {
    const wk = Math.floor((t0 - s) / (7 * DAY)) + 1;
    const of = Number.isFinite(en) && en > s ? Math.max(wk, Math.ceil((en - s + DAY) / (7 * DAY))) : 0;
    txt += " · week " + wk + (of ? " of " + of : "");
  }
  if (st === "Closed") txt += " · registration closed";
  return { text: txt, k: "on" };
}
function nextSession(sessions, c) {
  const t0 = todayMs();
  const up = (sessions || []).filter((x) => x.courseId === c.id && String(x.status || "") !== "Cancelled")
    .map((x) => ({ ...x, ms: ymdMs(x.date || x.sessionDate) })).filter((x) => Number.isFinite(x.ms) && x.ms >= t0).sort((a, b) => a.ms - b.ms)[0];
  if (!up) return "";
  const d = Math.round((up.ms - t0) / DAY);
  const when = d === 0 ? "today" : d === 1 ? "tomorrow" : new Date(up.ms).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  return "next session " + when;
}
const money = (n) => Number(n || 0).toLocaleString("en-US");
const svg = (d, s = 16) => e("svg", { width: s, height: s, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" }, e("path", { d }));
const IC = {
  cal: "M3 5h18v16H3z M3 10h18 M8 3v4 M16 3v4", warn: "M12 3l10 18H2z M12 10v5 M12 18h.01", book: "M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z",
  users: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z", cash: "M2 6h20v12H2z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z", flag: "M4 22V4h12l-2 4 2 4H4",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z M20 20l-3.5-3.5", plus: "M12 5v14 M5 12h14"
};

function Card({ c, users, n, ex, actions, hi }) {
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0 });
  const moreRef = useRef(null), menuRef = useRef(null), cardRef = useRef(null);
  useLayoutEffect(() => {
    if (!open) return;
    const r = moreRef.current?.getBoundingClientRect(); if (!r) return;
    const W = 210, H = (menuRef.current && menuRef.current.offsetHeight) || 260, pad = 8;
    let top = r.bottom + 4, left = r.right - W;
    if (top + H > window.innerHeight - pad) top = r.top - H - 4;
    setMenuPos({ top: Math.max(pad, top), left: Math.min(Math.max(pad, left), window.innerWidth - W - pad) });
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const onKey = (ev) => { if (ev.key === "Escape") close(); };
    const onDown = (ev) => { if (moreRef.current?.contains(ev.target) || menuRef.current?.contains(ev.target)) return; close(); };
    window.addEventListener("keydown", onKey); window.addEventListener("mousedown", onDown); window.addEventListener("scroll", close, true); window.addEventListener("hashchange", close);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("mousedown", onDown); window.removeEventListener("scroll", close, true); window.removeEventListener("hashchange", close); };
  }, [open]);
  useEffect(() => { if (hi && cardRef.current) cardRef.current.scrollIntoView({ block: "center", behavior: "smooth" }); }, [hi]);

  const st = c.status || "";
  const tr = trainerBits(c, users);
  const b = badgeOf(c);
  const setup = setupOf(c);
  const regs = (ex.registrations || []).filter((r) => r.courseId === c.id);
  const review = regs.filter((r) => r.status === "payment_submitted");
  const paid = regs.filter((r) => r.status === "enrolled" || r.status === "confirmed").reduce((s2, r) => s2 + (Number(r.amount) || 0), 0);
  const students = n == null ? (ex.enrollments || []).filter((x) => x.courseId === c.id).length : n;
  const ses = (ex.sessions || []).filter((x) => x.courseId === c.id);
  const certs = (ex.certificates || []).filter((x) => x.courseId === c.id && (x.status || "issued") === "issued").length;
  const grades = (ex.gradeScores || []).filter((g) => g.courseId === c.id).map((g) => Number(g.average ?? g.total)).filter((x) => Number.isFinite(x));
  const avg = grades.length ? Math.round(grades.reduce((a, x) => a + x, 0) / grades.length) : null;
  const live = st === "Open" || st === "Closed" || st === "Coming soon";
  const days = Array.isArray(c.days) ? c.days.filter(Boolean).join(" · ") : "";
  const when = [days, prettyTime(c.sessionTime)].filter(Boolean).join(" · ");
  const nx = live ? nextSession(ex.sessions, c) : "";
  let schedLine = "";
  if (st === "Completed") schedLine = "Finished" + (tsMs(c.completedAt) ? " " + Math.max(0, Math.round((Date.now() - tsMs(c.completedAt)) / DAY)) + " days ago" : "") + (avg != null ? " · average grade " + avg + "%" : "");
  else if (st === "Draft") schedLine = "Not visible to students";
  else schedLine = [when || "Days and time not set", live ? (nx || (ses.length ? "" : "no sessions yet")) : ""].filter(Boolean).join(" · ");
  const openReview = () => { const tools = window.__ghzAdminTools; if (tools?.openReview) tools.openReview(review[0]?.id); else location.hash = "#registrations"; };
  const goCerts = () => { try { window.__ghzShowView?.("certificates"); window.dispatchEvent(new CustomEvent("ghz-open-cert", { detail: { courseId: c.id, q: "" } })); } catch (_) {} };
  const goGrades = () => { try { window.__ghzShowView?.("grades"); } catch (_) {} };

  // Buttons: a few visible ones + the next step highlighted
  const btn = (label, fn, cls) => e("button", { type: "button", key: label, className: "acc-btn" + (cls ? " " + cls : ""), onClick: fn }, label);
  let left = [], next = null;
  if (st === "Draft") { left = [btn(setup.done === setup.total ? "Edit" : "Continue setup", () => actions.edit(c))]; }
  else if (st === "Coming soon" || (st === "Open" && b.k === "sc")) {
    left = [btn("Edit", () => actions.edit(c)), btn("Content", () => actions.content(c))];
    if (tr.empty) next = btn("Assign trainer", () => actions.edit(c), "warn");
    else if (review.length) next = btn("Review " + review.length, openReview, "ok");
    else if (!ses.length) next = btn("Add sessions", () => actions.content(c), "pri");
  } else if (st === "Open" || st === "Closed") {
    left = [btn("Edit", () => actions.edit(c)), btn("Content", () => actions.content(c)), btn("Roster", () => actions.roster(c))];
    if (review.length) next = btn("Review " + review.length, openReview, "ok");
  } else if (st === "Completed") {
    left = [btn("Grades", goGrades), btn("Roster", () => actions.roster(c))];
    if (students > certs) next = btn("Issue certificates", goCerts, "ok");
  } else if (st === "Archived") { next = btn("Restore", () => actions.restore(c), "pri"); }

  if (next && left.length > 2) left = left.slice(0, 2);
  const mi = (label, fn, cls, dis) => e("button", { type: "button", role: "menuitem", key: label, className: cls || "", disabled: !!dis, onClick: () => { setOpen(false); fn(); } }, label);
  const menu = [
    mi("Edit", () => actions.edit(c)), mi("Course content", () => actions.content(c)), mi("Roster", () => actions.roster(c)), mi("Grade distribution", () => actions.gd(c)),
    st === "Completed" ? mi("Grades", goGrades) : null,
    st === "Coming soon" ? mi("Start course now (Ongoing)", () => actions.publish(c)) : null,
    (st === "Open" || st === "Closed") ? mi(st === "Open" ? "Close registration" : "Open registration", () => actions.setReg?.(c, st === "Open" ? "Closed" : "Open")) : null,
    (st === "Open" || st === "Closed") ? mi("Mark completed", () => actions.complete(c)) : null,
    st === "Completed" ? mi("Reopen course", () => actions.reopen(c)) : null,
    st === "Archived" ? mi("Restore", () => actions.restore(c)) : mi("Archive", () => actions.askArchive(c), "amber"),
    mi("Delete", () => actions.askDel(c), "red")
  ].filter(Boolean);

  const lvl = String(c.level || "").trim();
  const sub = st === "Draft" ? "Draft · not visible to students" : [lvl, c.duration && !/announced/i.test(c.duration) ? c.duration : ""].filter(Boolean).join(" · ");
  const schedMain = st === "Completed" ? (tsMs(c.completedAt) ? "Finished " + Math.max(0, Math.round((Date.now() - tsMs(c.completedAt)) / DAY)) + " days ago" : "Finished") : (when || "Not set");
  const schedSub = st === "Completed" ? (avg != null ? "Average grade " + avg + "%" : "") : live ? (nx || (ses.length ? "" : "No sessions yet")) : (c.startDate ? "Starts " + shortDay(parseYmd(c.startDate)) : "");
  return e("div", { ref: cardRef, role: "row", className: "act-row s-" + b.k + (hi ? " act-hi" : "") + (st === "Archived" ? " act-arch" : "") },
    e("div", { className: "act-c act-course", role: "cell" },
      e("button", { type: "button", className: "act-title", onClick: () => actions.edit(c), title: c.title || "Untitled" }, c.title || "Untitled"),
      e("span", { className: "act-sub" },
        e("span", null, sub || "—"),
        (st === "Draft" || (live && setup.done < setup.total))
          ? e("span", { className: "act-setup-tag", title: "Missing: " + setup.missing.join(", "), onClick: () => actions.edit(c) }, "Setup " + setup.done + "/" + setup.total)
          : null)
    ),
    e("div", { className: "act-c act-trc", role: "cell" },
      tr.empty
        ? e("span", { className: "act-warn" }, svg(IC.warn, 14), "No trainer")
        : e("ul", { className: "act-trs" }, tr.names.map((nm) => e("li", { key: nm, className: "act-tr" }, e("span", { className: "act-av", style: { background: avBg(nm) } }, initials(nm)), e("span", { className: "act-trn" }, nm))))
    ),
    e("div", { className: "act-c act-stc", role: "cell" },
      e("span", { className: "act-badge " + b.k }, b.text.split(" · ")[0]),
      b.text.indexOf(" · ") > 0 ? e("small", null, b.text.split(" · ").slice(1).join(" · ").replace(/^./, (m) => m.toUpperCase())) : null),
    e("div", { className: "act-c act-sched", role: "cell" },
      st === "Completed" || !when ? e("span", null, schedMain) : e("span", null, days || "Days not set", prettyTime(c.sessionTime) ? e("b", { className: "act-time" }, prettyTime(c.sessionTime)) : null),
      schedSub ? e("small", { className: /No sessions/.test(schedSub) ? "warn" : "" }, schedSub) : null
    ),
    e("div", { className: "act-c act-num", role: "cell", "data-l": "Students" }, st === "Draft" ? "—" : String(students || 0)),
    e("div", { className: "act-c act-num", role: "cell", "data-l": "Paid" }, st === "Draft" ? "—" : money(paid), st !== "Draft" ? e("small", null, " USD") : null),
    e("div", { className: "act-c act-next", role: "cell" },
      next || (st === "Draft" ? btn(setup.done === setup.total ? "Edit" : "Continue setup", () => actions.edit(c)) : btn("Edit", () => actions.edit(c), "ghost"))
    ),
    e("div", { className: "act-c act-menu", role: "cell", onClick: (ev) => ev.stopPropagation() },
      e("button", { type: "button", className: "acc-btn acc-more", ref: moreRef, "aria-label": "More actions", "aria-haspopup": "menu", "aria-expanded": open, onClick: () => setOpen((o) => !o) }, "⋯"),
      open ? createPortal(e("div", { className: "acv2-menu acv2-menu-portal", role: "menu", ref: menuRef, style: { position: "fixed", top: menuPos.top, left: menuPos.left, zIndex: 10050, width: 210 } }, ...menu), document.body) : null
    )
  );
}

const COURSE_TABS = ["All", "Ongoing", "Scheduled", "Draft", "Completed", "Archived"];
const TAB_LABEL = { All: "All", Ongoing: "Ongoing", Scheduled: "Scheduled", Draft: "Drafts", Completed: "Completed", Archived: "Archived" };
function readCourseTab() {
  try {
    let t = sessionStorage.getItem("ghz-courses-tab");
    if (t === "Open" || t === "Closed" || t === "Active") t = "Ongoing";
    if (t === "Coming soon") t = "Scheduled";
    if (COURSE_TABS.includes(t)) return t;
  } catch (_) {}
  return "All";
}
function rankOf(c) {
  const b = badgeOf(c).k, st = c.status || "";
  if (st === "Archived") return 5;
  if (st === "Completed") return 4;
  if (st === "Draft") return 3;
  return b === "on" ? 0 : 1;
}
function Page({ courses, users, counts, error, loading, onRetry, onAdd, onThumbs, onOptimize, actions }) {
  courses = Array.isArray(courses) ? courses : [];
  users = Array.isArray(users) ? users : [];
  counts = counts && typeof counts === "object" ? counts : {};
  actions = actions && typeof actions === "object" ? actions : {};
  const [tab, setTab] = useState(readCourseTab);
  const [q, setQ] = useState("");
  const [hi, setHi] = useState("");
  const [dlg, setDlg] = useState(null);
  const [tools, setTools] = useState(false);
  const [ex, setEx] = useState({});
  const pickTab = (t) => { setTab(t); try { sessionStorage.setItem("ghz-courses-tab", t); } catch (_) {} };
  useEffect(() => {
    let live = true;
    const pull = () => import("./AdminTools.js?v=4rj").then((m) => m.getData()).then((d) => { if (live) setEx(d || {}); }).catch(() => {});
    pull();
    window.addEventListener("ghz-admin-changed", pull);
    return () => { live = false; window.removeEventListener("ghz-admin-changed", pull); };
  }, [courses]);
  useEffect(() => {
    const onHi = (ev) => { setHi(String(ev.detail?.id || "")); const t = readCourseTab(); setTab(ev.detail?.id ? "All" : t); };
    window.addEventListener("ghz-highlight-course", onHi);
    return () => window.removeEventListener("ghz-highlight-course", onHi);
  }, []);
  useEffect(() => {
    if (!tools) return;
    const close = (ev) => { if (!ev.target.closest?.(".acc-tools")) setTools(false); };
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [tools]);
  const wrapped = {
    ...actions,
    askArchive: (c) => setDlg({ title: "Archive this course?", message: "It will move to Archived and stay out of the live catalogue.", name: c.title, tone: "caution", confirmLabel: "Archive", onConfirm: async () => { await actions.archive(c); setDlg(null); } }),
    askDel: (c) => setDlg({ title: "Delete this course?", message: "This cannot be undone.", name: c.title, tone: "danger", confirmLabel: "Delete", onConfirm: async () => { await actions.del(c); setDlg(null); } })
  };
  const inTab = (c, t) => t === "All" ? true : t === "Draft" ? c.status === "Draft" : matchesAdminCourseTab(c, t);
  const nOf = (t) => courses.filter((c) => inTab(c, t)).length;
  const rows = useMemo(() => {
    const qq = q.trim().toLowerCase();
    return courses.filter((c) => inTab(c, tab) && (!qq || String(c.title || "").toLowerCase().includes(qq) || trainerBits(c, users).all.toLowerCase().includes(qq)))
      .sort((a, b) => rankOf(a) - rankOf(b) || (a.status === "Completed" && b.status === "Completed" ? (tsMs(b.completedAt) || ymdMs(b.endDate) || ymdMs(b.startDate) || 0) - (tsMs(a.completedAt) || ymdMs(a.endDate) || ymdMs(a.startDate) || 0) : 0) || (ymdMs(a.startDate) || 9e15) - (ymdMs(b.startDate) || 9e15) || String(a.title || "").localeCompare(String(b.title || "")));
  }, [courses, users, tab, q]);

  // Summary tiles
  const liveC = courses.filter((c) => c.status === "Open" || c.status === "Closed" || c.status === "Coming soon");
  const enrolled = courses.filter((c) => c.status !== "Archived").reduce((s2, c) => s2 + (Number(counts[c.id]) || 0), 0);
  const revenue = (ex.registrations || []).filter((r) => r.status === "enrolled" || r.status === "confirmed").reduce((s2, r) => s2 + (Number(r.amount) || 0), 0);
  const attention = liveC.filter((c) => {
    const noTr = !(c.trainerIds || (c.trainerId ? [c.trainerId] : [])).length;
    const rev = (ex.registrations || []).some((r) => r.courseId === c.id && r.status === "payment_submitted");
    const s0 = ymdMs(c.startDate), d = Number.isFinite(s0) ? (s0 - todayMs()) / DAY : 99;
    const noSes = d >= 0 && d <= 14 && !(ex.sessions || []).some((x) => x.courseId === c.id);
    return noTr || rev || noSes;
  }).length;

  if (error) {
    return e("div", { className: "admin-courses acv2" }, e("p", { className: "acv2-err" }, String(error)), e("button", { type: "button", className: "acv2-add", onClick: onRetry }, "Try again"));
  }
  const tile = (icon, tone, v, l) => e("div", { className: "acc-kpi", key: l }, e("span", { className: "acc-kpi-ic " + tone }, svg(icon, 18)), e("div", null, e("b", null, v), e("span", null, l)));
  return e("div", { className: "admin-courses acv2 acc" },
    e("div", { className: "acc-head" },
      e("div", null, e("h2", null, "Courses"), e("p", null, courses.length + " course" + (courses.length === 1 ? "" : "s") + (attention ? " · " + attention + " need" + (attention === 1 ? "s" : "") + " attention" : " · everything on track"))),
      e("div", { className: "acc-hacts" },
        e(AdminPdfButton, { page: "Courses", getData: () => ({
          page: "Courses", filters: "Status: " + TAB_LABEL[tab] + (q ? " · Search: " + q : ""), summary: "Total " + rows.length,
          columns: [{ key: "title", label: "Title" }, { key: "trainer", label: "Trainer" }, { key: "level", label: "Level" }, { key: "status", label: "Status" }, { key: "start", label: "Start date" }, { key: "delivery", label: "Delivery" }, { key: "students", label: "Students" }],
          rows: rows.map((c) => ({ title: c.title, trainer: trainerBits(c, users).label, level: c.level || "—", status: statusLabel(c), start: fmtPdfDate(c.startDate) === "—" ? (c.startDate || "—") : c.startDate, delivery: delivery(c).line, students: String(counts[c.id] ?? "—") }))
        }) }),
        e("div", { className: "acc-tools" },
          e("button", { type: "button", className: "acc-btn lg", "aria-haspopup": "menu", "aria-expanded": tools, onClick: () => setTools((v) => !v) }, "⋯ Tools"),
          tools ? e("div", { className: "acv2-menu acc-tools-menu", role: "menu" },
            e("button", { type: "button", role: "menuitem", onClick: () => { setTools(false); onThumbs?.(); } }, "Generate thumbnails"),
            onOptimize ? e("button", { type: "button", role: "menuitem", onClick: () => { setTools(false); onOptimize(); } }, "Optimize courses") : null) : null
        ),
        e("button", { type: "button", className: "acv2-add acc-new", onClick: onAdd }, svg(IC.plus, 16), "New course")
      )
    ),
    e("div", { className: "acc-kpis" },
      tile(IC.book, "green", String(liveC.length), "Live courses"),
      tile(IC.users, "blue", String(enrolled), "Students enrolled"),
      tile(IC.cash, "amber", money(revenue) + " USD", "Confirmed revenue"),
      tile(IC.flag, attention ? "red" : "green", String(attention), attention ? "Need attention" : "Need attention · none")
    ),
    e("div", { className: "acc-bar" },
      e("div", { className: "acc-tabs", role: "tablist" }, COURSE_TABS.map((t) => e("button", { type: "button", key: t, role: "tab", "aria-selected": tab === t, className: "acc-tab" + (tab === t ? " on" : ""), onClick: () => pickTab(t) }, TAB_LABEL[t], e("em", null, nOf(t))))),
      e("label", { className: "acc-search" }, svg(IC.search, 16), e("input", { placeholder: "Search title or trainer", value: q, onChange: (ev) => setQ(ev.target.value), "aria-label": "Search courses" }))
    ),
    e("div", { className: "act-table", role: "table", "aria-label": "Courses" },
      e("div", { className: "act-head", role: "row" }, ["Course", "Trainers", "Status", "Schedule", "Students", "Paid", "Next step", ""].map((h, i) => e("div", { key: i, role: "columnheader", className: i === 4 || i === 5 ? "act-num" : "" }, h))),
      !courses.length && loading
        ? [1, 2, 3, 4].map((i) => e("div", { className: "act-row act-skrow", key: i }, e("div", { className: "act-sk" })))
        : rows.length
          ? rows.map((c) => e(Card, { key: c.id, c, users, n: counts[c.id], ex, actions: wrapped, hi: hi === c.id }))
          : e("div", { className: "acc-empty act-empty" },
              e("p", null, q.trim() ? "No courses match your search" : "No " + TAB_LABEL[tab].toLowerCase() + " courses"),
              e("button", { type: "button", className: "acc-btn", onClick: () => { pickTab("All"); setQ(""); } }, q.trim() ? "Clear search" : "View all courses"))
    ),
    e(ConfirmDialog, { open: !!dlg, title: dlg?.title, message: dlg?.message, name: dlg?.name, tone: dlg?.tone, confirmLabel: dlg?.confirmLabel, onCancel: () => setDlg(null), onConfirm: dlg?.onConfirm })
  );
}

let root;
export function bootAdminCoursesV2(host, opts = {}) {
  if (!host) return false;
  try {
    if (!root) root = createRoot(host);
    root.render(e(Boundary, { onRetry: () => bootAdminCoursesV2(host, opts) }, e(Page, opts || {})));
    return true;
  } catch (err) { console.error("AdminCoursesV2 boot", err); showSecErr(host, err, () => bootAdminCoursesV2(host, opts)); return false; }
}
export function renderAdminCoursesV2(host, opts = {}) {
  return bootAdminCoursesV2(host, opts || {});
}
