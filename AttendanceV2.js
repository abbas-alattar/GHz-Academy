import { attendancePct } from "./gradeCalc.js?v=r4qg";
const asArray = (x) => Array.isArray(x) ? x : [];

const esc = (s) => String(s ?? "").replace(/&/g,"&"+"amp;").replace(/</g,"&"+"lt;").replace(/"/g,"&"+"quot;");
const state = { open: {}, popup: "", page: "inprog" };

function printIcon() {
  return `<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" d="M7 8V4h10v4M7 16H5a2 2 0 0 1-2-2v-4h18v4a2 2 0 0 1-2 2h-2"/><rect x="7" y="14" width="10" height="6" rx="1" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
}
function logoAbs() {
  try { return new URL("./logo.png", window.location.href).href; }
  catch { return "./logo.png"; }
}
function classTitle(s) {
  const t = String(s?.title ?? s?.topic ?? s?.name ?? "").trim();
  if (!t || /^session$/i.test(t) || t === "—") return "Class session";
  return t;
}
function validDate(s) {
  const d = String(s?.date ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const dt = new Date(d + "T12:00:00");
  return !Number.isNaN(dt.getTime());
}
function dateLabel(s) {
  if (!validDate(s)) return "Date not set";
  try {
    const dt = new Date(s.date + "T12:00:00");
    const wd = dt.toLocaleDateString("en-GB", { weekday: "short" });
    const day = dt.getDate();
    const mo = dt.toLocaleDateString("en-GB", { month: "short" });
    return wd + " " + day + " " + mo + " " + dt.getFullYear();
  } catch { return "Date not set"; }
}
function markLabel(mark) {
  if (mark === "present") return "Present";
  if (mark === "late") return "Late";
  if (mark === "absent") return "Absent";
  if (mark === "excused") return "Excused";
  return "Not marked";
}
function chevron(open) {
  return open
    ? `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 15l6-6 6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`
    : `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 9l6 6 6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
}
function timeLabel(s) {
  const a = String(s?.startTime ?? s?.time ?? "").trim();
  const b = String(s?.endTime ?? "").trim();
  if (a && b) return a + " – " + b;
  if (a) return a;
  return "Time TBA";
}
function recFor(session, recs) {
  return (recs || []).find((a) => String(a?.sessionId ?? "") === String(session?.id ?? "")) || null;
}
function markOf(rec) {
  return String(rec?.status ?? rec?.mark ?? "").toLowerCase();
}
function counts(recs) {
  const list = recs || [];
  return {
    present: list.filter((r) => markOf(r) === "present").length,
    late: list.filter((r) => markOf(r) === "late").length,
    absent: list.filter((r) => markOf(r) === "absent").length,
    excused: list.filter((r) => markOf(r) === "excused").length
  };
}
function pctColor(n) {
  if (n == null) return "#64748B";
  if (n >= 80) return "#16A34A";
  if (n >= 60) return "#D97706";
  return "#DC2626";
}
function sqColor(mark) {
  if (mark === "present") return "#16A34A";
  if (mark === "late") return "#D97706";
  if (mark === "absent") return "#DC2626";
  if (mark === "excused") return "#64748B";
  return "#E5EAF1";
}
function pill(mark) {
  if (mark === "present") return `<span class="av2-pill ok">Present</span>`;
  if (mark === "late") return `<span class="av2-pill late">Late</span>`;
  if (mark === "absent") return `<span class="av2-pill abs">Absent</span>`;
  if (mark === "excused") return `<span class="av2-pill ex">Excused</span>`;
  return `<span class="av2-pill nm">Not marked</span>`;
}
function printDate() {
  try { return new Date().toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }); }
  catch { return String(new Date()); }
}

function rowsForCourse(course) {
  const sessions = Array.isArray(course.sessions) ? course.sessions.slice() : [];
  const dated = sessions.filter(validDate).sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.startTime||"").localeCompare(String(a.startTime||"")));
  const nodate = sessions.filter((s) => !validDate(s));
  return { dated, nodate };
}



function recsOf(list) {
  return (list || []).flatMap((c) => c.recs || []);
}
function packStats(uid, list) {
  const recs = recsOf(list);
  const tot = counts(recs);
  const overall = attendancePct("", uid, { attendance: recs }).pct;
  return { tot, overall, recs };
}
function prSessions(course) {
  const recs = course.recs || [];
  const sessions = (Array.isArray(course.sessions) ? course.sessions : []).filter((x) => String(x?.status || "") !== "Cancelled");
  const chrono = sessions.filter(validDate).sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.startTime || "").localeCompare(String(b.startTime || "")));
  const now = Date.now();
  const endMs = (x) => { const t = String(x.endTime || x.startTime || "23:59").slice(0, 5); return new Date(x.date + "T" + (/^\d{2}:\d{2}$/.test(t) ? t : "23:59") + ":00").getTime(); };
  const held = chrono.filter((x) => endMs(x) <= now || recFor(x, recs));
  return { recs, sessions, chrono, held, upcoming: chrono.length - held.length };
}
function prStatus(pct) {
  if (pct == null) return ["Not marked yet", "nm"];
  if (pct >= 80) return ["Good attendance", "ok"];
  if (pct >= 60) return ["Needs attention", "late"];
  return ["Low attendance", "abs"];
}
function prTrainers(c) {
  const t = Array.isArray(c?.trainerNames) && c.trainerNames.length ? c.trainerNames : [c?.trainerName || c?.instructor].filter(Boolean);
  return t.join(", ");
}
function prDay(x) { try { return new Date(x.date + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short" }); } catch { return ""; } }
function prDays(list) {
  const order = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
  const set = new Set((list || []).map(prDay).filter(Boolean));
  return order.filter((d) => set.has(d)).join(" & ");
}
function prDate(x) { try { return new Date(x.date + "T12:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }); } catch { return ""; } }
function prStat(mark) {
  const m = { present: "Present", late: "Late", absent: "Absent", excused: "Excused" }[mark];
  return m ? `<span class="st ${mark}"><i></i>${m}</span>` : `<span class="st nm"><i></i>Not marked</span>`;
}
function prPct(p) { return p == null ? "—" : (Math.round(p * 10) / 10).toFixed(Number.isInteger(Math.round(p * 10) / 10) ? 0 : 1) + "%"; }
function printCourse(course, uid) {
  const { recs, sessions, chrono, held, upcoming } = prSessions(course);
  const pct = attendancePct(course.id, uid, { attendance: recs, sessions }).pct;
  const c = counts(recs);
  const st = prStatus(pct);
  const tr = prTrainers(course);
  const actualDays = prDays(chrono);
  const t0 = chrono[0] ? time12(chrono[0]) : "";
  const dayN = actualDays ? actualDays.split(" & ").length : 0;
  const wk = chrono.length ? [dayN && dayN <= 3 ? actualDays : "", t0].filter(Boolean).join(", ") : weeklyLine(course);
  const markedN = held.filter((x) => markOf(recFor(x, recs))).length;
  const period = chrono.length ? prDate(chrono[0]) + " – " + prDate(chrono[chrono.length - 1]) : "";
  const meta = [tr && "Trainer" + (tr.includes(",") ? "s" : "") + ": " + tr, period && "Period: " + period, wk && "Schedule: " + wk].filter(Boolean).map(esc).join('<span class="sep">|</span>');
  const rows = held.map((x, i) => {
    const rec = recFor(x, recs);
    const note = String(rec?.note ?? "").trim();
    const title = classTitle(x);
    return `<tr><td class="c">${i + 1}</td><td class="nw"><b class="dd">${esc(prDay(x))}</b> ${esc(prDate(x))}</td><td class="nw">${esc(time12(x))}</td><td>${title === "Class session" ? '<span class="mut">—</span>' : esc(title)}</td><td>${prStat(markOf(rec))}</td><td>${note ? esc(note) : '<span class="mut">—</span>'}</td></tr>`;
  }).join("");
  return `<section class="crs">
    <div class="cbar"><h3>${esc(course.title || "Course")}</h3><div class="cres"><b>${prPct(pct)}</b><span class="tag ${st[1]}">${st[0]}</span></div></div>
    ${meta ? `<p class="meta">${meta}</p>` : ""}
    <table class="tbl">
      <colgroup><col style="width:6%"><col style="width:22%"><col style="width:22%"><col style="width:18%"><col style="width:15%"><col style="width:17%"></colgroup>
      <thead><tr><th class="c">#</th><th>Date</th><th>Time (Beirut)</th><th>Topic</th><th>Status</th><th>Note</th></tr></thead>
      <tbody>${rows || `<tr><td colspan="6" class="none">No sessions held yet${chrono.length ? " · first class on " + esc(prDate(chrono[0])) : ""}.</td></tr>`}</tbody>
      <tfoot><tr><td colspan="6"><span>Sessions held <b>${held.length}</b> of ${chrono.length}${upcoming > 0 ? ` <em>(${upcoming} upcoming)</em>` : ""}</span><span>Marked <b>${markedN}</b> of ${held.length}</span><span>Present <b>${c.present}</b></span><span>Late <b>${c.late}</b></span><span>Absent <b>${c.absent}</b></span><span>Excused <b>${c.excused}</b></span><span class="r">Attendance <b>${prPct(pct)}</b></span></td></tr></tfoot>
    </table>
  </section>`;
}
let LOGO_DATA = "";
try {
  fetch(new URL("./report-logo.png", window.location.href).href).then((r) => r.ok ? r.blob() : null).then((b) => {
    if (!b) return;
    const fr = new FileReader(); fr.onload = () => { LOGO_DATA = String(fr.result || ""); }; fr.readAsDataURL(b);
  }).catch(() => {});
} catch (_) {}
function reportLogo() {
  if (LOGO_DATA) return LOGO_DATA;
  try { return new URL("./report-logo.png", window.location.href).href; } catch { return "./report-logo.png"; }
}
function printDoc(opts, scope) {
  const student = opts.student || {};
  const when = printDate();
  const uid = opts.uid;
  const all = Array.isArray(opts.courses) ? opts.courses : [];
  const sc = scope || { kind: "active" };
  let list, title;
  if (sc.kind === "course") { list = all.filter((c) => c.id === sc.id); title = "Course attendance report"; }
  else if (sc.kind === "done") { list = all.filter((c) => String(c.status) === "Completed"); title = "Completed courses"; }
  else { list = all.filter((c) => String(c.status) !== "Completed"); title = "Active courses"; }
  list = list.slice().sort((a, b) => String(a.title || "").localeCompare(String(b.title || "")));
  const subtitle = sc.kind === "course" ? (list[0]?.title || "Course") : title;
  const tot = packStats(uid, list);
  const held = list.reduce((n, c) => n + prSessions(c).held.length, 0);
  const st = prStatus(tot.overall);
  const ref = "ATT-" + new Date().toISOString().slice(0, 10).replace(/-/g, "") + "-" + String(uid || "").slice(0, 5).toUpperCase();
  const body = list.map((c) => printCourse(c, uid)).join("");
  const sumRow = `<table class="sum">
      <thead><tr>${sc.kind === "course" ? "" : "<th>Courses</th>"}<th>Sessions held</th><th>Present</th><th>Late</th><th>Absent</th><th>Excused</th><th>Attendance</th><th>Status</th></tr></thead>
      <tbody><tr>${sc.kind === "course" ? "" : `<td>${list.length}</td>`}<td>${held}</td><td class="ok">${tot.tot.present}</td><td class="late">${tot.tot.late}</td><td class="abs">${tot.tot.absent}</td><td class="ex">${tot.tot.excused}</td><td class="big">${prPct(tot.overall)}</td><td><span class="tag ${st[1]}">${st[0]}</span></td></tr></tbody></table>`;

  return `<!DOCTYPE html><html><head><meta charset="UTF-8"/><title>Attendance – ${esc(subtitle)} – ${esc(student.name || "Student")}</title>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600;700&family=Space+Grotesk:wght@600;700&display=swap" rel="stylesheet" />
<style>
  @page { size: A4 portrait; margin: 12mm 12mm 14mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { margin: 0; font-family: "IBM Plex Sans", "Segoe UI", Arial, sans-serif; font-size: 9.5pt; color: #0F172A; background: #fff; }
  .page { max-width: 186mm; margin: 0 auto; }
  .hd { display: flex; justify-content: space-between; align-items: center; background: #0F2747; padding: 12px 18px; }
  .hd img { height: 34px; width: auto; display: block; }
  .hd .r { text-align: right; color: #fff; }
  .hd .r strong { display: block; font: 700 13pt "Space Grotesk", sans-serif; letter-spacing: .3px; }
  .hd .r small { color: #7DD3FC; font-size: 9pt; font-weight: 600; }
  .accent { height: 3px; background: #2EC8FF; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; }
  .info td { border: 1px solid #D5DDE8; padding: 6px 10px; width: 25%; vertical-align: top; }
  .info span { display: block; font-size: 7.5pt; color: #64748B; text-transform: uppercase; letter-spacing: .07em; font-weight: 600; margin-bottom: 1px; }
  .info b { font-size: 10pt; color: #0F2747; font-weight: 600; word-break: break-word; }
  h2.ttl { font: 700 11pt "Space Grotesk", sans-serif; color: #0F2747; margin: 16px 0 6px; text-transform: uppercase; letter-spacing: .06em; }
  .sum th { background: #F1F5F9; color: #334155; font-size: 8pt; font-weight: 600; text-transform: uppercase; letter-spacing: .05em; padding: 6px 8px; border: 1px solid #D5DDE8; text-align: center; }
  .sum td { border: 1px solid #D5DDE8; padding: 8px; text-align: center; font: 600 12pt "Space Grotesk", sans-serif; color: #0F2747; }
  .sum td.ok { color: #15803D; } .sum td.late { color: #B45309; } .sum td.abs { color: #B91C1C; } .sum td.ex { color: #475569; } .sum td.big { font-size: 14pt; }
  .tag { display: inline-block; font: 600 8pt "IBM Plex Sans", sans-serif; padding: 2px 8px; border-radius: 4px; white-space: nowrap; }
  .tag.ok { background: #DCFCE7; color: #15803D; } .tag.late { background: #FEF3C7; color: #B45309; } .tag.abs { background: #FEE2E2; color: #B91C1C; } .tag.nm { background: #F1F5F9; color: #64748B; }
  .crs { margin: 0 0 14px; break-inside: avoid; page-break-inside: avoid; }
  .cbar { display: flex; justify-content: space-between; align-items: center; gap: 12px; border-left: 4px solid #2563EB; background: #F8FAFC; padding: 7px 10px; }
  .cbar h3 { margin: 0; font: 700 11pt "Space Grotesk", sans-serif; color: #0F2747; }
  .cres { display: flex; align-items: center; gap: 8px; white-space: nowrap; } .cres b { font: 700 12pt "Space Grotesk", sans-serif; color: #0F2747; }
  .meta { margin: 5px 0 6px; color: #475569; font-size: 8.5pt; } .meta .sep { color: #CBD5E1; margin: 0 8px; }
  .tbl { table-layout: fixed; border: 1px solid #D5DDE8; }
  .tbl th { background: #0F2747; color: #fff; font-size: 8pt; font-weight: 600; text-transform: uppercase; letter-spacing: .05em; text-align: left; padding: 6px 8px; }
  .tbl td { padding: 6px 8px; border-top: 1px solid #E5EAF1; vertical-align: middle; overflow-wrap: break-word; }
  .tbl td.nw { white-space: nowrap; }
  .tbl .dd { display: inline-block; min-width: 30px; color: #0F2747; }
  .tbl tbody tr:nth-child(even) td { background: #F8FAFC; }
  .tbl .c { text-align: center; } .tbl td.c { color: #64748B; }
  .tbl td.none { text-align: center; color: #64748B; font-style: italic; padding: 12px; }
  .mut { color: #94A3B8; }
  .st { display: inline-flex; align-items: center; gap: 5px; font-weight: 600; white-space: nowrap; }
  .st i { width: 7px; height: 7px; border-radius: 50%; display: inline-block; }
  .st.present { color: #15803D; } .st.present i { background: #16A34A; }
  .st.late { color: #B45309; } .st.late i { background: #D97706; }
  .st.absent { color: #B91C1C; } .st.absent i { background: #DC2626; }
  .st.excused { color: #475569; } .st.excused i { background: #64748B; }
  .st.nm { color: #94A3B8; } .st.nm i { background: #CBD5E1; }
  .tbl tfoot td { background: #EEF3FA; border-top: 1.5px solid #0F2747; font-size: 8.5pt; color: #334155; padding: 7px 8px; }
  .tbl tfoot td span { margin-right: 14px; white-space: nowrap; } .tbl tfoot td span.r { float: right; margin-right: 0; } .tbl tfoot b { color: #0F2747; } .tbl tfoot em { color: #64748B; font-style: normal; }
  .empty { color: #64748B; font-style: italic; margin: 12px 0; }
  .notes { margin-top: 10px; color: #64748B; font-size: 8pt; line-height: 1.5; }
  .ft { margin-top: 12px; padding-top: 6px; border-top: 1px solid #D5DDE8; display: flex; justify-content: space-between; color: #94A3B8; font-size: 7.5pt; }
  @media screen { body { background: #E2E8F0; } .page { background: #fff; padding: 12mm; margin: 16px auto; box-shadow: 0 6px 24px rgba(15,39,71,.15); } }
</style></head><body><div class="page">
  <div class="hd"><img id="av2logo" src="${esc(reportLogo())}" alt="GHz Academy" /><div class="r"><strong>ATTENDANCE REPORT</strong><small>${esc(subtitle)}</small></div></div>
  <div class="accent"></div>
  <table class="info"><tr>
    <td><span>Student</span><b>${esc(student.name || "Student")}</b></td>
    <td><span>Email</span><b>${esc(student.email || "—")}</b></td>
    <td><span>Date issued</span><b>${esc(when)}</b></td>
    <td><span>Reference</span><b>${esc(ref)}</b></td>
  </tr></table>
  <h2 class="ttl">Summary</h2>
  ${sumRow}
  <h2 class="ttl">${sc.kind === "course" ? "Session record" : "Attendance by course"}</h2>
  ${body || `<p class="empty">No ${sc.kind === "done" ? "completed" : "active"} courses to show.</p>`}
  <p class="notes">Attendance = (Present + Late) ÷ marked sessions. Excused sessions are not counted. Only sessions that have taken place are listed; cancelled sessions are excluded.</p>
  <div class="ft"><span>GHz Academy · www.ghzacademy.com</span><span>Generated ${esc(when)} · For information purposes</span></div>
  </div>
  <script>
    function go(){ try { window.print(); } catch(e) {} }
    function wait(){
      var img = document.getElementById("av2logo");
      var fonts = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
      var pic = (!img || img.complete) ? Promise.resolve() : new Promise(function(r){ img.onload = r; img.onerror = r; });
      Promise.all([fonts, pic]).then(function(){ setTimeout(go, 150); });
    }
    window.onload = wait;
  <\/script>
</body></html>`;
}

function openPrint(opts, scope) {
  const html = printDoc(opts, scope);
  const w = window.open("", "_blank");
  if (!w) {
    state.popup = "Allow popups to print your attendance";
    renderAttendanceV2(opts);
    return;
  }
  state.popup = "";
  w.document.open();
  w.document.write(html);
  w.document.close();
}

// ---- Modern layout ("sat"): tabs, overall ring, per-course cards with session strip ----
function ensureCss() {
  if (document.getElementById("sat-css")) return;
  const l = document.createElement("link"); l.id = "sat-css"; l.rel = "stylesheet"; l.href = "./StudentAttendance.css?v=r2"; document.head.appendChild(l);
}
function usDay(s) {
  if (!validDate(s)) return "Date not set";
  return new Date(s.date + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}
function clock12(t) {
  const m = String(t || "").trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return String(t || "").trim();
  const h = Number(m[1]);
  return ((h % 12) || 12) + ":" + m[2] + " " + (h < 12 ? "AM" : "PM");
}
function time12(s) {
  const a = clock12(s?.startTime ?? s?.time), b = clock12(s?.endTime);
  return a && b ? a + " – " + b : (a || "Time TBA");
}
function weeklyLine(c) {
  const days = String(c?.days || "").split(/[\s,·/]+/).filter(Boolean).map((d) => d.slice(0, 1).toUpperCase() + d.slice(1, 3).toLowerCase());
  const t = String(c?.sessionTime || "").split(/\s*[-–]\s*/);
  const time = t[0] ? clock12(t[0]) + (t[1] ? "–" + clock12(t[1]) : "") : "";
  return [days.join(" & "), time].filter(Boolean).join(", ");
}
function ringHtml(pct, size, cls) {
  const p = pct == null ? 0 : Math.max(0, Math.min(100, pct));
  const col = pct == null ? "#E2E8F0" : pctColor(pct);
  return `<span class="${cls}" style="background:conic-gradient(${col} 0 ${p}%,#EEF2F7 0)"><b>${pct == null ? "—" : Math.round(pct) + "%"}</b></span>`;
}
function satCard(course, uid, isDone) {
  const recs = course.recs || [];
  const sessions = (Array.isArray(course.sessions) ? course.sessions : []).filter((x) => String(x?.status || "") !== "Cancelled");
  const pct = attendancePct(course.id, uid, { attendance: recs, sessions }).pct;
  const chrono = sessions.filter(validDate).sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.startTime || "").localeCompare(String(b.startTime || "")));
  const now = Date.now();
  const endMs = (x) => { const t = String(x.endTime || x.startTime || "23:59").slice(0, 5); return new Date(x.date + "T" + (/^\d{2}:\d{2}$/.test(t) ? t : "23:59") + ":00").getTime(); };
  const held = chrono.filter((x) => endMs(x) <= now || recFor(x, recs));
  const next = chrono.find((x) => endMs(x) > now && !recFor(x, recs));
  const key = course.id;
  const hasMarks = recs.some((r) => markOf(r));
  const open = state.open[key] != null ? !!state.open[key] : (!isDone && hasMarks);
  let tag = "";
  if (!chrono.length || (!held.length && !hasMarks)) tag = `<span class="sat-tag u">${chrono.length ? "Not started" : "No sessions yet"}</span>`;
  else if (pct == null) tag = `<span class="sat-tag u">Not marked yet</span>`;
  else if (pct >= 80) tag = `<span class="sat-tag ok">${isDone ? "Good attendance" : "On track"}</span>`;
  else if (pct >= 60) tag = `<span class="sat-tag mid">Needs attention</span>`;
  else tag = `<span class="sat-tag bad">Low attendance</span>`;
  const wk = weeklyLine(course);
  const sub = !chrono.length ? "Sessions not scheduled yet"
    : (!held.length ? "Starts " + usDay(chrono[0]) + " · 0 of " + chrono.length + " sessions held"
      : held.length + " of " + chrono.length + " sessions held") + (wk ? " · " + wk : "");
  const strip = chrono.map((x, i) => {
    const mark = markOf(recFor(x, recs));
    const past = endMs(x) <= now;
    const cls = mark ? mark : (past ? "nm" : "up");
    return `<span class="sat-sq ${cls}" title="${esc("Session " + (i + 1) + " · " + usDay(x) + " · " + (mark ? markLabel(mark) : (past ? "Not marked" : "Upcoming")))}">${i + 1}</span>`;
  }).join("");
  const rows = held.slice().reverse().map((x) => {
    const rec = recFor(x, recs);
    const mark = markOf(rec);
    const note = String(rec?.note ?? "").trim();
    const i = chrono.indexOf(x) + 1;
    return `<tr><td>Session ${i}${classTitle(x) !== "Class session" ? `<small>${esc(classTitle(x))}</small>` : ""}</td><td>${esc(usDay(x))}</td><td class="m">${esc(time12(x))}</td><td>${mark ? `<span class="sat-st ${mark}">${esc(markLabel(mark))}</span>` : `<span class="sat-st nm">Not marked</span>`}${note ? `<small class="sat-note">${esc(note)}</small>` : ""}</td></tr>`;
  }).join("");
  const nextIdx = next ? chrono.indexOf(next) + 1 : 0;
  return `<section class="sat-cc${open ? " is-open" : ""}">
    <button type="button" class="sat-ch" data-av2-tog="${esc(key)}" aria-expanded="${open}">
      ${ringHtml(hasMarks ? pct : null, 52, "sat-mr")}
      <span class="sat-ct"><b>${esc(course.title || "Course")}</b><small>${esc(sub)}</small></span>
      <span class="sat-cr">${tag}<span class="sat-chev" aria-hidden="true">${open ? "▾" : "▸"}</span></span>
    </button>
    <div class="sat-crow">${chrono.length ? `<div class="sat-strip">${strip}</div>` : "<span></span>"}<button type="button" class="sat-cprint" data-av2-cprint="${esc(key)}" title="Print this course's attendance">${printIcon()}<span>Print</span></button></div>
    ${open ? (rows ? `<table class="sat-table"><thead><tr><th>Session</th><th>Date</th><th>Time</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table>` : `<div class="sat-empty1">No sessions held yet.</div>`)
      + `<div class="sat-tip">${next ? `Next: Session ${nextIdx} · ${esc(usDay(next))} · ${esc(clock12(next.startTime || next.time) || "")} · ` : ""}Late counts as present; excused sessions are not counted.</div>` : ""}
  </section>`;
}

export function renderAttendanceV2(opts) {
  const host = opts?.host;
  if (!host) return false;
  try {
    ensureCss();
    if (opts.loading) {
      const w = document.createElement("div");
      w.className = "av2-wrap sat";
      w.innerHTML = `<div class="sat-head"><div><h2>Attendance</h2><p>Your presence in every class.</p></div></div><div class="sat-sk"></div><div class="sat-sk"></div>`;
      host.replaceChildren(w);
      return true;
    }
    const uid = opts.uid;
    const courses = asArray(opts.courses);
    const active = courses.filter((c) => String(c.status) !== "Completed").sort((a, b) => String(a.title || "").localeCompare(String(b.title || "")));
    const done = courses.filter((c) => String(c.status) === "Completed").sort((a, b) => String(a.title || "").localeCompare(String(b.title || "")));
    const page = state.page === "done" ? "done" : "inprog";
    const list = page === "done" ? done : active;
    const st = packStats(uid, list);
    const marked = st.tot.present + st.tot.late + st.tot.absent + st.tot.excused;
    const attended = st.tot.present + st.tot.late;
    const counted = marked - st.tot.excused;
    const first = String(opts.student?.name || "").trim().split(/\s+/)[0] || "";
    let msg = "No attendance recorded yet", sub = page === "done" ? "Attendance from your finished courses." : "It appears here once your trainer marks a class.";
    if (st.overall != null) {
      msg = st.overall >= 90 ? "Excellent attendance" + (first ? ", " + first : "") + "! 🌟" : st.overall >= 80 ? "Great attendance" + (first ? ", " + first : "") + "! 👏" : st.overall >= 60 ? "Keep it up" + (first ? ", " + first : "") + " 💪" : "Let's attend more classes" + (first ? ", " + first : "") + " 📚";
      sub = "You attended " + attended + " of " + counted + " counted session" + (counted === 1 ? "" : "s") + (page === "done" ? " in your finished courses." : " in your current courses.");
    }
    const wrap = document.createElement("div");
    wrap.className = "av2-wrap sat";
    wrap.innerHTML = `
      <div class="sat-head"><div><h2>Attendance</h2><p>Your presence in every class.</p></div>
        <button type="button" class="sat-print" data-av2-print="${page === "done" ? "done" : "active"}"${list.length ? "" : " disabled"}>${printIcon()}<span>${page === "done" ? "Print completed courses report" : "Print active courses report"}</span></button></div>
      ${state.popup ? `<p class="sat-popup">${esc(state.popup)}</p>` : ""}
      <div class="sat-tabs" role="tablist">
        <button type="button" role="tab" class="sat-tab${page === "inprog" ? " on" : ""}" data-av2-page="inprog">📘 In-progress courses<b>${active.length}</b></button>
        <button type="button" role="tab" class="sat-tab${page === "done" ? " on" : ""}" data-av2-page="done">🎓 Completed courses<b>${done.length}</b></button>
      </div>
      ${list.length ? `<div class="sat-hero">${ringHtml(st.overall, 96, "sat-ring")}<div><h3>${esc(msg)}</h3><p>${esc(sub)}</p>
        <div class="sat-counts"><span class="sat-cnt p">✅ <b>${st.tot.present}</b> present</span><span class="sat-cnt l">⏱ <b>${st.tot.late}</b> late</span><span class="sat-cnt a">❌ <b>${st.tot.absent}</b> absent</span><span class="sat-cnt e">📝 <b>${st.tot.excused}</b> excused</span></div></div></div>
        ${list.map((c) => satCard(c, uid, page === "done")).join("")}`
      : `<div class="sat-emptyall"><div>${page === "done" ? "🎓" : "📭"}</div><p>${page === "done" ? "No completed courses yet" : "No courses in progress"}</p><span>${page === "done" ? "Attendance from finished courses will appear here." : "Attendance appears here once you are enrolled in a course."}</span></div>`}
    `;
    wrap.addEventListener("click", (e) => {
      const t = e.target?.closest?.("[data-av2-page],[data-av2-print],[data-av2-cprint],[data-av2-tog]");
      if (!t) return;
      if (t.hasAttribute("data-av2-page")) { state.page = t.getAttribute("data-av2-page"); renderAttendanceV2(opts); return; }
      if (t.hasAttribute("data-av2-print")) { openPrint(opts, { kind: t.getAttribute("data-av2-print") === "done" ? "done" : "active" }); return; }
      if (t.hasAttribute("data-av2-cprint")) { openPrint(opts, { kind: "course", id: t.getAttribute("data-av2-cprint") }); return; }
      const id = t.getAttribute("data-av2-tog");
      const course = courses.find((c) => c.id === id);
      const cur = state.open[id] != null ? !!state.open[id] : (String(course?.status) !== "Completed" && (course?.recs || []).some((r) => markOf(r)));
      state.open[id] = !cur;
      renderAttendanceV2(opts);
    });
    host.replaceChildren(wrap);
    opts.onReady?.();
    return true;
  } catch (e) {
    try { console.warn("[ghz-attendance]", e?.code || e?.message || e); } catch (_) {}
    const box = document.createElement("div");
    box.className = "av2-fail";
    box.innerHTML = `<p>Attendance could not load. Please refresh the page.</p><button class="btn btn-sm" type="button">Try again</button>`;
    box.querySelector("button").addEventListener("click", () => renderAttendanceV2(opts));
    host.replaceChildren(box);
    return false;
  }
}
