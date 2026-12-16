import { coverMarkup, hydrateCovers } from "./coverFor.js?v=stu11-r7";
import { portalStatus } from "./portal-status.js?v=r2";
import { formatCourseDate } from "./courseDates.js";
import { statusChipShort, statusChipKind } from "./courseStatusLabel.js?v=r2";
import { icon } from "./ghz-icons.js";
import { attendancePct, formatGrade } from "./gradeCalc.js?v=r4qg";

const asArray = (x) => Array.isArray(x) ? x : [];
const esc = (s) => String(s ?? "").replace(/&/g,"&"+"amp;").replace(/</g,"&"+"lt;").replace(/"/g,"&"+"quot;");

const state = { tab: "active", q: "" };
// Last non-empty data, so a later partial update never wipes progress that was already shown.
const lastData = {};
function keep(key, val) {
  const empty = val == null || (Array.isArray(val) ? !val.length : (typeof val === "object" ? !Object.keys(val).length : false));
  if (!empty) { lastData[key] = val; return val; }
  return lastData[key] !== undefined ? lastData[key] : val;
}

function initials(title) {
  const t = String(title ?? "").trim();
  const parts = t.split(/\s+/).filter(Boolean);
  if (!parts.length) return "C";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function trainerName(c) {
  if (Array.isArray(c.trainerNames) && c.trainerNames.length) return c.trainerNames.filter(Boolean).join(", ");
  return c.trainerName || c.instructor || "";
}

function trainerInitials(name) {
  const t = String(name || "").trim();
  const parts = t.split(/\s+/).filter(Boolean);
  if (!parts.length) return "T";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function ymdOf(raw) {
  const s = String(raw || "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : "";
}

function doneMs(c) {
  const t = (v) => { try { if (!v) return 0; if (v.toMillis) return v.toMillis(); if (v.toDate) return v.toDate().getTime(); if (typeof v.seconds === "number") return v.seconds * 1000; const n = new Date(v).getTime(); return isNaN(n) ? 0 : n; } catch (_) { return 0; } };
  return t(c && c.completedAt) || t(c && c.endDate) || t(c && c.startDate) || 0;
}
const newestDoneFirst = (a, b) => doneMs(b) - doneMs(a) || String(a.title || "").localeCompare(String(b.title || ""));
function localPartsMs(dateStr, timeStr) {
  const d = ymdOf(dateStr);
  const m = d.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return NaN;
  const t = String(timeStr || "00:00").trim();
  const parts = (t.length >= 5 ? t : "00:00").split(":");
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(parts[0]) || 0, Number(parts[1]) || 0, 0).getTime();
}

function colonTime(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (/^\d{1,2}:\d{2}/.test(s)) {
    const [h, m] = s.split(":");
    return String(Number(h) || 0).padStart(2, "0") + ":" + String(m).slice(0, 2).padStart(2, "0");
  }
  return s;
}

function fmtClock(t) {
  const s = colonTime(t);
  if (!s || !/^\d{2}:\d{2}/.test(s)) return s;
  const h = Number(s.slice(0, 2));
  const m = s.slice(3, 5);
  const ap = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return h12 + ":" + m + " " + ap;
}

function friendlyDay(ymd) {
  const m = String(ymd || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return "";
  const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const that = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
  const diff = Math.round((that - today) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  return dt.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

function nextSession(c, sessions) {
  const list = asArray(sessions).filter((s) => (s?.courseId ?? "") === (c?.id ?? "") && String(s?.status || "") !== "Cancelled");
  const now = Date.now();
  const upcoming = list
    .map((s) => ({ s, t: localPartsMs(s.date, s.startTime || s.time) }))
    .filter((x) => Number.isFinite(x.t) && x.t >= now - 30 * 60000)
    .sort((a, b) => a.t - b.t);
  return upcoming[0] || null;
}

function hwCounts(c, assigns, subs) {
  const all = asArray(assigns).filter((a) => (a?.courseId ?? "") === (c?.id ?? "") && String(a.status || "Published") === "Published");
  const map = subs && typeof subs === "object" && !Array.isArray(subs) ? subs : {};
  const list = Array.isArray(subs) ? subs : Object.values(map);
  const done = all.filter((a) => map[a.id] || list.some((s) => s.assignmentId === a.id)).length;
  return { done, total: all.length };
}

function quizLine(c, quizzes, attempts) {
  const qz = asArray(quizzes).filter((q) => (q?.courseId ?? "") === (c?.id ?? "") && String(q.status || "Published") === "Published");
  if (!qz.length) return "—";
  const taken = new Set(asArray(attempts).map((a) => a.quizId));
  const open = qz.filter((q) => !taken.has(q.id));
  if (!open.length) return qz.length + "/" + qz.length;
  const next = open.slice().sort((a, b) => String(a.dueDate || "").localeCompare(String(b.dueDate || "")))[0];
  return next?.title ? String(next.title).slice(0, 18) : open.length + " open";
}

function attPctFor(c, attendance, sessions, uid) {
  try {
    const att = asArray(attendance).filter((a) => (a?.courseId ?? "") === (c?.id ?? ""));
    const sess = asArray(sessions).filter((s) => (s?.courseId ?? "") === (c?.id ?? ""));
    const g = attendancePct("", uid, { attendance: att, sessions: sess });
    if (g && g.pct != null) return Math.round(g.pct);
  } catch (_) {}
  return null;
}

function sessionProgress(c, sessions, completed) {
  if (completed) return 100;
  const list = asArray(sessions).filter((s) => (s?.courseId ?? "") === (c?.id ?? "") && String(s?.status || "") !== "Cancelled");
  if (!list.length) return null;
  const now = Date.now();
  const held = list.filter((s) => {
    const t = localPartsMs(s.date, s.endTime || s.startTime || s.time || "23:59");
    return Number.isFinite(t) && t <= now;
  }).length;
  return Math.round((held / list.length) * 100);
}

function ringSvg(pct) {
  if (pct == null) return "";
  const p = Math.max(0, Math.min(100, Number(pct) || 0));
  const r = 18;
  const c = 2 * Math.PI * r;
  const dash = (p / 100) * c;
  return `<svg class="mc2-ring" width="44" height="44" viewBox="0 0 44 44" aria-label="${p}% complete"><circle cx="22" cy="22" r="22" fill="rgba(11,27,51,0.6)"/><circle cx="22" cy="22" r="${r}" fill="none" stroke="rgba(255,255,255,0.25)" stroke-width="4"/><circle cx="22" cy="22" r="${r}" fill="none" stroke="#22D3EE" stroke-width="4" stroke-linecap="round" stroke-dasharray="${dash} ${c}" transform="rotate(-90 22 22)"/><text x="22" y="26" text-anchor="middle" fill="#fff" font-size="12" font-weight="700">${p}%</text></svg>`;
}

function passInfo(c, results) {
  const r = results && c?.id ? results[c.id] : null;
  if (!r) return { loading: true, pending: false, passed: false, avg: null };
  if (r.unpublished) return { loading: false, pending: true, passed: false, avg: null };
  if (r.error || r.pending || r.loading) return { loading: true, pending: false, passed: false, avg: r.avg ?? null };
  return { loading: false, pending: false, passed: r.passed === true, avg: r.avg };
}

function coverBlock(c) {
  return coverMarkup(c, "mc2-coverart");
}

function icoCal() {
  return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>`;
}
function icoClock() {
  return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v6l4 2"/></svg>`;
}
function icoBook() {
  return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 016.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/></svg>`;
}
function icoCheck() {
  return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 12l2 2 4-4"/><circle cx="12" cy="12" r="9"/></svg>`;
}
function icoSched() {
  return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>`;
}
function icoMat() {
  return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/></svg>`;
}

function stripHtml(c, opts, done) {
  if (done) {
    const pi = passInfo(c, opts.results);
    if (pi.loading) {
      return `<div class="mc2-strip">${icoCal()}<span>Final result · </span><span class="mc2-sknum" aria-hidden="true"></span></div>`;
    }
    if (pi.pending || pi.avg == null) {
      return `<div class="mc2-strip">${icoCal()}<span>Final result · —</span><span class="mc2-res pend">Pending</span></div>`;
    }
    const grade = formatGrade(pi.avg);
    const chip = pi.passed ? `<span class="mc2-res ok">Passed</span>` : `<span class="mc2-res no">Failed</span>`;
    return `<div class="mc2-strip">${icoCal()}<span>Final result · ${esc(grade)}/100 ${pi.passed ? "Passed" : "Failed"}</span>${chip}</div>`;
  }
  const st = String(c.status || "");
  if (st === "Coming soon") {
    const start = formatCourseDate(c.startDate) || "";
    return `<div class="mc2-strip" title="Beirut time">${icoCal()}<span>${start ? "Starts " + esc(start) : "No upcoming class"}</span></div>`;
  }
  const nx = nextSession(c, opts.sessions);
  if (!nx) return `<div class="mc2-strip" title="Beirut time">${icoCal()}<span>No upcoming class</span></div>`;
  const day = friendlyDay(ymdOf(nx.s.date));
  const t0 = fmtClock(nx.s.startTime || nx.s.time);
  const t1 = fmtClock(nx.s.endTime);
  const when = t0 && t1 ? day + ", " + t0.replace(" AM", "").replace(" PM", "") + "–" + t1 : day + (t0 ? ", " + t0 : "");
  return `<div class="mc2-strip" title="Beirut time">${icoCal()}<span>Next class · ${esc(when)}</span></div>`;
}

const AV = ["#0EA5E9", "#2563EB", "#7C3AED", "#0D9488", "#DB2777"];
function trainerList(c) {
  const raw = Array.isArray(c?.trainerNames) && c.trainerNames.length ? c.trainerNames : [c?.trainerName || c?.instructor];
  const seen = new Set();
  return raw.map((n) => String(n || "").trim()).filter((n) => { const k = n.toLowerCase(); if (!n || seen.has(k)) return false; seen.add(k); return true; });
}
function usDay(ymd) {
  const m = String(ymd || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return "";
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}
function shortDate(ymd, withYear) {
  const m = String(ymd || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return "";
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12).toLocaleDateString("en-US", withYear ? { month: "short", day: "numeric", year: "numeric" } : { month: "short", day: "numeric" });
}
function scheduleLine(c) {
  const days = String(c?.days || "").split(/[\s,·/]+/).filter(Boolean).map((d) => d.slice(0, 1).toUpperCase() + d.slice(1, 3).toLowerCase()).join(" & ");
  const t = String(c?.sessionTime || "").split(/\s*[-–]\s*/);
  const time = t[0] ? fmtClock(t[0]) + (t[1] ? "–" + fmtClock(t[1]) : "") : "";
  return [days, time].filter(Boolean).join(" · ");
}
function courseSessions(c, sessions) {
  return asArray(sessions).filter((s) => (s?.courseId ?? "") === (c?.id ?? "") && String(s?.status || "") !== "Cancelled")
    .map((s) => ({ s, t: localPartsMs(s.date, s.startTime || s.time) })).filter((x) => Number.isFinite(x.t)).sort((x, y) => x.t - y.t);
}

function cardHtml(c, opts) {
  const officiallyDone = String(c.status || "") === "Completed";
  const title = c?.title ?? "Course";
  const lv = String(c?.level || "").trim();
  const tr = trainerList(c);
  const now = Date.now();
  const list = courseSessions(c, opts.sessions);
  const held = list.filter((x) => { const end = localPartsMs(x.s.date, x.s.endTime || x.s.startTime || "23:59"); return Number.isFinite(end) && end <= now; }).length;
  const nx = list.find((x) => x.t >= now - 30 * 60000);
  const att = opts.progressReady ? attPctFor(c, opts.attendance, opts.sessions, opts.uid) : null;
  const trHtml = tr.length ? `<div class="smc-tr"><span class="smc-avs">${tr.slice(0, 3).map((n, i) => `<i style="background:${AV[i % AV.length]}">${esc(trainerInitials(n))}</i>`).join("")}</span><span>${esc(tr.join(", "))}</span></div>` : "";
  const cover = coverBlock(c);
  if (officiallyDone) {
    const pi = passInfo(c, opts.results);
    const certDoc = asArray(opts.certs).find((x) => x.courseId === c.id || x.id === ((opts.uid || "") + "_" + c.id));
    const certOk = certDoc && !(String(certDoc.status) === "revoked" || certDoc.revoked === true);
    const res = pi.loading ? "" : (pi.pending || pi.avg == null ? `<span class="smc-res wait">RESULT PENDING</span>` : (pi.passed ? `<span class="smc-res ok">PASSED</span>` : `<span class="smc-res bad">FAILED</span>`));
    const first = list[0], last = list[list.length - 1];
    const startY = ymdOf(c.startDate) || (first ? ymdOf(first.s.date) : "");
    const endY = ymdOf(c.endDate || c.end) || (last ? ymdOf(last.s.date) : "");
    const range = startY && endY ? shortDate(startY) + " – " + shortDate(endY, true) : (startY ? "Started " + shortDate(startY, true) : "");
    const passMark = Number.isFinite(Number(opts.results?.[c.id]?.pass)) ? Number(opts.results[c.id].pass) : null;
    const score = pi.loading ? `<span class="smc-sk"></span>` : (pi.avg == null ? "—" : `<b class="${pi.passed ? "ok" : "bad"}">${esc(formatGrade(pi.avg))}</b> <small>/ 100</small>`);
    return `<article class="smc-c">
      <div class="smc-im">${cover}<span class="smc-pill done">● Completed</span>${res}</div>
      <div class="smc-b">
        ${lv ? `<span class="smc-lvl">${esc(lv)}</span>` : ""}
        <h3>${esc(title)}</h3>
        <div class="smc-meta">
          ${range ? `<div><span class="smc-i">📅</span>${esc(range)}${list.length ? ` <span class="smc-mut">· ${list.length} sessions</span>` : ""}</div>` : ""}
          ${att != null ? `<div><span class="smc-i">✅</span>Attendance ${att}%</div>` : ""}
        </div>
        ${trHtml}
        <div class="smc-score"><span>Final average${passMark != null ? " · pass mark " + esc(formatGrade(passMark)) : ""}</span><span>${score}</span></div>
      </div>
      <div class="smc-foot"><span></span><div class="smc-acts">
        ${certOk ? `<button type="button" class="smc-ghost" data-mc2-result="${esc(c.id)}">View grades</button><a class="smc-btn" href="./student.html#certificates">🎓 Certificate</a>` : `<button type="button" class="smc-btn" data-mc2-result="${esc(c.id)}">View grades</button>`}
      </div></div>
    </article>`;
  }
  // Active course — wide card
  const started = list.length ? held > 0 || (nx && nx !== list[0]) : false;
  const startY = ymdOf(c.startDate) || (list[0] ? ymdOf(list[0].s.date) : "");
  const startMs = startY ? localPartsMs(startY, "00:00") : NaN;
  const daysTo = Number.isFinite(startMs) ? Math.ceil((startMs - now) / 86400000) : null;
  const upcoming = !started && daysTo != null && daysTo > 0;
  const pill = upcoming ? `<span class="smc-pill open">● Starts in ${daysTo} day${daysTo === 1 ? "" : "s"}</span>` : `<span class="smc-pill on">● Ongoing</span>`;
  const pct = list.length ? Math.round((held / list.length) * 100) : null;
  const prog = list.length
    ? `<div class="smc-prog2"><div class="smc-prow"><span>Course progress</span><b>${pct}%</b></div><span class="smc-bar"><i style="width:${Math.max(pct, held ? 3 : 0)}%"></i></span><small>${held} of ${list.length} sessions completed</small></div>`
    : `<div class="smc-prog2"><small>Sessions will appear once they are scheduled.</small></div>`;
  const nextTxt = nx ? `${usDay(ymdOf(nx.s.date))}${nx.s.startTime || nx.s.time ? " · " + fmtClock(nx.s.startTime || nx.s.time) : ""}` : (startY && upcoming ? usDay(startY) : "No upcoming class");
  const sched = scheduleLine(c);
  const fact = (ico, label, val, cls) => `<div class="smc-fact${cls ? " " + cls : ""}"><span class="smc-fi">${ico}</span><span><small>${esc(label)}</small><b>${esc(val)}</b></span></div>`;
  const tags = [];
  if (opts.progressReady) {
    const subs = opts.subs && typeof opts.subs === "object" ? opts.subs : {};
    const subList = Array.isArray(subs) ? subs : Object.values(subs);
    const todayY = new Date().toISOString().slice(0, 10);
    const hwOpen = asArray(opts.assigns).filter((a) => a.courseId === c.id && String(a.status || "Published") === "Published" && !(subs[a.id] || subList.some((x) => x.assignmentId === a.id)) && (!ymdOf(a.dueDate) || ymdOf(a.dueDate) >= todayY))
      .sort((x, y) => String(ymdOf(x.dueDate) || "9").localeCompare(String(ymdOf(y.dueDate) || "9")));
    if (hwOpen.length) { const d = ymdOf(hwOpen[0].dueDate); tags.push(`<button type="button" class="smc-td hw" data-mc2-go="homework">${icoMat()}${hwOpen.length} homework due${d ? " " + esc(usDay(d).split(",")[0]) : ""}</button>`); }
    const taken = new Set(asArray(opts.attempts).map((x) => x.quizId));
    const qzOpen = asArray(opts.quizzes).filter((q) => q.courseId === c.id && String(q.status || "Published") === "Published" && !taken.has(q.id) && (!ymdOf(q.closeDate || q.dueDate) || ymdOf(q.closeDate || q.dueDate) >= todayY));
    if (qzOpen.length) { const d = ymdOf(qzOpen[0].closeDate || qzOpen[0].dueDate); tags.push(`<button type="button" class="smc-td qz" data-mc2-go="quizzes">${icoCheck()}${qzOpen.length} quiz${qzOpen.length > 1 ? "zes" : ""} open${d ? " · closes " + esc(usDay(d).split(",")[0]) : ""}</button>`); }
  }
  const attTxt = att != null ? att + "%" : "—";
  const attCls = att == null ? "" : (att >= 80 ? "ok" : att >= 60 ? "mid" : "bad");
  return `<article class="smc-c smc-wide">
    <div class="smc-im">${cover}${pill}</div>
    <div class="smc-b">
      <div class="smc-toprow">${lv ? `<span class="smc-lvl">${esc(lv)}</span>` : "<span></span>"}${tr.length ? `<div class="smc-tr"><span class="smc-avs">${tr.slice(0, 3).map((n, i) => `<i style="background:${AV[i % AV.length]}">${esc(trainerInitials(n))}</i>`).join("")}</span><span>${esc(tr.join(", "))}</span></div>` : ""}</div>
      <h3>${esc(title)}</h3>
      ${prog}
      <div class="smc-facts">
        ${fact(icoCal(), nx && held ? "Next class" : (upcoming || !held ? "First class" : "Next class"), nextTxt)}
        ${fact(icoCheck(), "Attendance", attTxt, attCls)}
      </div>
      ${tags.length ? `<div class="smc-tags">${tags.join("")}</div>` : ""}
      <div class="smc-foot">
        <div class="smc-links"><button type="button" class="smc-lk" data-mc2-mat="${esc(c.id)}">${icoMat()}Materials</button></div>
        <button type="button" class="smc-btn" data-mc2-open="${esc(c.id)}">Open course <span aria-hidden="true">→</span></button>
      </div>
    </div>
  </article>`;
}
function upNextHtml(active, opts) {
  const now = Date.now();
  let best = null;
  active.forEach((c) => {
    const nx = courseSessions(c, opts.sessions).find((x) => x.t >= now - 30 * 60000);
    if (nx && (!best || nx.t < best.t)) best = { c, t: nx.t, s: nx.s };
  });
  if (!best) return "";
  const diff = best.t - now;
  const mins = Math.round(diff / 60000);
  const when = diff <= 0 ? "Happening now" : (mins < 60 ? "In " + mins + " min" : (mins < 24 * 60 ? "In " + Math.round(mins / 60) + " h" : "In " + Math.ceil(mins / 1440) + " day" + (Math.ceil(mins / 1440) === 1 ? "" : "s")));
  const time = [fmtClock(best.s.startTime || best.s.time), best.s.endTime ? fmtClock(best.s.endTime) : ""].filter(Boolean).join(" – ");
  return `<div class="smc-next">
    <div class="smc-next-ico">${icoCal()}</div>
    <div class="smc-next-t"><small>Up next · ${esc(when)}</small><b>${esc(best.c.title || "Course")}</b><span>${esc(usDay(ymdOf(best.s.date)))}${time ? " · " + esc(time) + " (Beirut)" : ""}${best.s.title && !/^session$/i.test(best.s.title) ? " · " + esc(best.s.title) : ""}</span></div>
    <button type="button" class="smc-btn smc-btn-w" data-mc2-open="${esc(best.c.id)}">Open course →</button>
  </div>`;
}
function ensureCss() {
  if (document.getElementById("smc-css")) return;
  const l = document.createElement("link"); l.id = "smc-css"; l.rel = "stylesheet"; l.href = "./StudentMyCourses.css?v=r4"; document.head.appendChild(l);
}

export function renderMyCoursesV2(opts) {
  const host = opts?.host;
  if (!host) return false;
  const phone = typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches;
  const t0 = phone ? performance.now() : 0;
  try {
    ensureCss();
    if (opts.loading) {
      if (host.querySelector(".smc-c, .smc-empty")) return true; // keep what is already on screen
      host.__smcHtml = "";
      host.innerHTML = `<div class="smc"><div class="smc-head"><div><h2>My courses</h2><p>Your learning journey at GHz Academy.</p></div></div><div class="smc-grid"><div class="smc-skc"></div><div class="smc-skc"></div></div></div>`;
      return true;
    }
    const courses = asArray(opts.courses);
    const q = String(state.q || "").trim().toLowerCase();
    const match = (c) => !q || String(c?.title || "").toLowerCase().includes(q) || trainerList(c).join(" ").toLowerCase().includes(q);
    const active = courses.filter((c) => portalStatus(c).group === "active");
    const done = courses.filter((c) => portalStatus(c).group === "completed").sort(newestDoneFirst);
    const tab = state.tab === "completed" ? "completed" : "active";
    const list = (tab === "completed" ? done : active).filter(match);
    const extra = {
      sessions: asArray(keep("sessions", asArray(opts.sessions))),
      assigns: asArray(keep("assigns", asArray(opts.assigns))),
      subs: keep("subs", opts.subs ?? {}),
      attendance: asArray(keep("attendance", asArray(opts.attendance))),
      results: keep("results", opts.results ?? {}),
      quizzes: asArray(keep("quizzes", asArray(opts.quizzes))),
      attempts: asArray(keep("attempts", asArray(opts.attempts))),
      certs: asArray(keep("certs", asArray(opts.certs))),
      uid: keep("uid", opts.uid || "")
    };
    extra.progressReady = opts.progressReady === true || lastData.progressReady === true || (extra.sessions.length + extra.assigns.length + extra.attendance.length) > 0;
    if (extra.progressReady) lastData.progressReady = true;
    const empty = q
      ? `<div class="smc-empty"><p>No courses match “${esc(state.q)}”.</p></div>`
      : (tab === "completed"
        ? `<div class="smc-empty"><p>No completed courses yet</p><span>Finished courses, results and certificates will show here.</span></div>`
        : `<div class="smc-empty"><p>You're not enrolled in an active course yet</p><button class="smc-btn" type="button" data-mc2-browse>Browse courses</button></div>`);
    const hadFocus = document.activeElement && document.activeElement.matches && document.activeElement.matches("[data-smc-q]");
    const html = `<div class="smc${opts.stale ? " is-stale" : ""}">
      <div class="smc-head">
        <div><h2>My courses</h2><p>${opts.stale ? "Updating courses…" : "Your learning journey at GHz Academy."}</p></div>
        <label class="smc-search"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input type="search" placeholder="Search my courses…" aria-label="Search my courses" data-smc-q value="${esc(state.q || "")}" /></label>
      </div>
      <div class="smc-tabs" role="tablist">
        <button type="button" role="tab" class="smc-tab${tab==="active"?" on":""}" data-mc2-tab="active">Active<b>${active.length}</b></button>
        <button type="button" role="tab" class="smc-tab${tab==="completed"?" on":""}" data-mc2-tab="completed">Completed<b>${done.length}</b></button>
      </div>
      ${tab === "active" && !q ? upNextHtml(active, extra) : ""}
      ${list.length ? `<div class="${tab === "active" ? "smc-list" : "smc-grid"}">${list.map((c) => cardHtml(c, extra)).join("")}</div>` : empty}
    </div>`;
    if (host.__smcHtml === html && host.querySelector(".smc")) { opts.onReady?.(); return true; }
    // keep already-loaded course photos so they don't flash on every update
    const oldCovers = new Map();
    host.querySelectorAll("[data-cover-id][data-cover-hydrated='1']").forEach((n) => { if (!oldCovers.has(n.getAttribute("data-cover-id"))) oldCovers.set(n.getAttribute("data-cover-id"), n); });
    host.__smcHtml = html;
    host.innerHTML = html;
    host.querySelectorAll("[data-cover-id]").forEach((n) => {
      const old = oldCovers.get(n.getAttribute("data-cover-id"));
      if (old) { oldCovers.delete(n.getAttribute("data-cover-id")); n.replaceWith(old); }
    });
    const qi = host.querySelector("[data-smc-q]");
    if (qi) {
      qi.addEventListener("input", () => { state.q = qi.value; renderMyCoursesV2(opts); });
      if (hadFocus) { qi.focus(); try { qi.setSelectionRange(qi.value.length, qi.value.length); } catch (_) {} }
    }

    host.onclick = (e) => {
      const t = e.target?.closest?.("[data-mc2-tab],[data-mc2-open],[data-mc2-browse],[data-mc2-result],[data-mc2-sched],[data-mc2-mat],[data-mc2-go]");
      if (!t) return;
      if (t.hasAttribute("data-mc2-go")) { location.hash = t.getAttribute("data-mc2-go"); return; }
      if (t.hasAttribute("data-mc2-tab")) {
        state.tab = t.getAttribute("data-mc2-tab") === "completed" ? "completed" : "active";
        renderMyCoursesV2(opts);
        return;
      }
      if (t.hasAttribute("data-mc2-browse")) { opts.onBrowse?.(); return; }
      if (t.hasAttribute("data-mc2-result")) { opts.onResult?.(t.getAttribute("data-mc2-result")); return; }
      if (t.hasAttribute("data-mc2-sched")) { location.hash = "schedule"; return; }
      if (t.hasAttribute("data-mc2-mat")) {
        const id = t.getAttribute("data-mc2-mat");
        location.hash = "course/" + id + "/materials";
        return;
      }
      const id = t.getAttribute("data-mc2-open");
      if (id) opts.onOpen?.(id);
    };
    hydrateCovers(host, { thumb: true, eager: 3 });
    if (phone) {
      try {
        console.log("[ghz-perf] page my-courses first-card", Math.round(performance.now() - t0) + "ms", list.length);
        console.log("[ghz-perf] page my-courses all-cards", Math.round(performance.now() - t0) + "ms");
      } catch {}
    }
    opts.onReady?.();
    return true;
  } catch (e) {
    const code = (e?.code || "error") + ": " + (e?.message || e);
    host.innerHTML = `<div class="mc2-fail"><p>Could not load courses (${esc(code)})</p><button class="btn btn-sm" type="button" data-retry>Try again</button></div>`;
    host.onclick = (ev) => { if (ev.target?.closest?.("[data-retry]")) renderMyCoursesV2(opts); };
    return false;
  }
}
