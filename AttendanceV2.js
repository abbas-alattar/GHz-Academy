import { attendancePct } from "./gradeCalc.js?v=r4";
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
function prBadge(mark) {
  const m = { present: ["Present", "ok"], late: ["Late", "late"], absent: ["Absent", "abs"], excused: ["Excused", "ex"] }[mark] || ["Not marked", "nm"];
  return `<span class="bdg ${m[1]}">${m[0]}</span>`;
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
function printBlocks(courses, uid) {
  return courses.map((course) => {
    const { recs, sessions, chrono, held, upcoming } = prSessions(course);
    const pct = attendancePct(course.id, uid, { attendance: recs, sessions }).pct;
    const c = counts(recs);
    const st = prStatus(pct);
    const p = pct == null ? 0 : Math.max(0, Math.min(100, pct));
    const strip = chrono.map((x) => `<i style="background:${sqColor(markOf(recFor(x, recs)))}"></i>`).join("");
    const rows = held.map((x, i) => {
      const rec = recFor(x, recs);
      const note = String(rec?.note ?? "").trim();
      return `<tr><td class="n">${i + 1}</td><td>${esc(dateLabel(x))}</td><td>${esc(time12(x))}</td><td>${esc(classTitle(x))}</td><td>${prBadge(markOf(rec))}</td><td class="note">${esc(note || "—")}</td></tr>`;
    }).join("");
    const tr = prTrainers(course);
    return `<section class="crs">
      <div class="ch">
        <div class="ct"><h3>${esc(course.title || "Course")}</h3>
          <p>${tr ? esc(tr) + " · " : ""}${held.length} of ${chrono.length} session${chrono.length === 1 ? "" : "s"} held${upcoming > 0 ? " · " + upcoming + " upcoming" : ""}</p></div>
        <div class="cp"><b style="color:${pctColor(pct)}">${pct == null ? "—" : Math.round(pct) + "%"}</b><span class="bdg ${st[1]}">${st[0]}</span></div>
      </div>
      <div class="bar"><i style="width:${p}%;background:${pctColor(pct)}"></i></div>
      <div class="mini"><span><i class="d ok"></i>Present <b>${c.present}</b></span><span><i class="d late"></i>Late <b>${c.late}</b></span><span><i class="d abs"></i>Absent <b>${c.absent}</b></span><span><i class="d ex"></i>Excused <b>${c.excused}</b></span>${strip ? `<span class="strip" title="Sessions in order">${strip}</span>` : ""}</div>
      ${rows ? `<table><thead><tr><th class="n">#</th><th>Date</th><th>Time</th><th>Class</th><th>Status</th><th>Note</th></tr></thead><tbody>${rows}</tbody></table>`
        : `<p class="empty">No sessions held yet${chrono.length ? " · first class " + esc(dateLabel(chrono[0])) : ""}.</p>`}
    </section>`;
  }).join("");
}
function printTotals(label, uid, list) {
  const s = packStats(uid, list);
  return `<div class="sec"><h2>${esc(label)}</h2><span>${list.length} course${list.length === 1 ? "" : "s"}${s.overall == null ? "" : " · " + Math.round(s.overall) + "% attendance"}</span></div>`;
}
function printDoc(opts) {
  const student = opts.student || {};
  const when = printDate();
  const uid = opts.uid;
  const courses = Array.isArray(opts.courses) ? opts.courses : [];
  const active = courses.filter((c) => String(c.status) !== "Completed");
  const done = courses.filter((c) => String(c.status) === "Completed");
  const logo = logoAbs();
  const all = packStats(uid, courses);
  const sessionsHeld = courses.reduce((n, c) => n + prSessions(c).held.length, 0);
  const op = all.overall;
  const opP = op == null ? 0 : Math.max(0, Math.min(100, op));
  const st = prStatus(op);
  const kpi = (label, val, cls) => `<div class="k ${cls || ""}"><b>${val}</b><span>${label}</span></div>`;
  const ref = "ATT-" + new Date().toISOString().slice(0, 10).replace(/-/g, "") + "-" + String(uid || "").slice(0, 5).toUpperCase();
  const part = (label, list) => {
    if (!list.length) return "";
    const first = printBlocks(list.slice(0, 1), uid), rest = printBlocks(list.slice(1), uid);
    return `<div class="keep">${printTotals(label, uid, list)}${first}</div>${rest}`;
  };
  const blocks = part("Active courses", active) + part("Completed courses", done);

  return `<!DOCTYPE html><html><head><meta charset="UTF-8"/><title>Attendance Report — ${esc(student.name || "Student")}</title>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600;700&family=Space+Grotesk:wght@600;700&display=swap" rel="stylesheet" />
<style>
  @page { size: A4 portrait; margin: 14mm 14mm 16mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { margin: 0; font-family: "IBM Plex Sans", "Segoe UI", Arial, sans-serif; font-size: 10pt; color: #0F172A; background: #fff; }
  .page { max-width: 190mm; margin: 0 auto; }
  .hd { display: flex; justify-content: space-between; align-items: center; background: linear-gradient(135deg,#0F2747,#1D4ED8); color: #fff; border-radius: 12px; padding: 14px 18px; }
  .brand { display: flex; align-items: center; gap: 12px; }
  .brand img { width: 42px; height: 42px; object-fit: contain; background: #fff; border-radius: 10px; padding: 4px; }
  .brand strong { display: block; font: 700 15pt "Space Grotesk", sans-serif; letter-spacing: .2px; }
  .brand small { color: #BFDBFE; font-size: 9pt; }
  .hd .r { text-align: right; }
  .hd .r strong { display: block; font: 700 13pt "Space Grotesk", sans-serif; }
  .hd .r small { color: #BFDBFE; font-size: 8.5pt; }
  .who { display: grid; grid-template-columns: 1.3fr 1.3fr 1fr; gap: 10px; margin: 12px 0; }
  .who div { border: 1px solid #E2E8F0; border-radius: 10px; padding: 8px 12px; }
  .who span { display: block; color: #64748B; font-size: 8pt; text-transform: uppercase; letter-spacing: .06em; font-weight: 600; }
  .who b { font-size: 10.5pt; color: #0F2747; word-break: break-word; }
  .sum { display: grid; grid-template-columns: 2.5fr repeat(5, 1fr); gap: 8px; margin-bottom: 6px; align-items: stretch; }
  .ov { display: flex; align-items: center; gap: 12px; background: #F1F5F9; border-radius: 12px; padding: 10px 12px; }
  .ring { width: 60px; height: 60px; border-radius: 50%; display: grid; place-items: center; flex: 0 0 60px; }
  .ring b { width: 46px; height: 46px; border-radius: 50%; background: #F1F5F9; display: grid; place-items: center; font: 700 12pt "Space Grotesk", sans-serif; color: #0F2747; }
  .ov small { display: block; color: #64748B; font-size: 8.5pt; white-space: nowrap; } .ov strong { display: block; font-size: 11pt; color: #0F2747; margin: 1px 0; white-space: nowrap; }
  .k { border: 1px solid #E2E8F0; border-radius: 12px; padding: 8px 6px; text-align: center; display: flex; flex-direction: column; justify-content: center; }
  .k b { display: block; font: 700 16pt "Space Grotesk", sans-serif; color: #0F2747; } .k span { color: #64748B; font-size: 8.5pt; }
  .k.ok b { color: #16A34A; } .k.late b { color: #D97706; } .k.abs b { color: #DC2626; } .k.ex b { color: #64748B; }
  .sec { break-after: avoid; page-break-after: avoid; display: flex; justify-content: space-between; align-items: baseline; border-bottom: 2px solid #0F2747; margin: 16px 0 8px; padding-bottom: 4px; }
  .sec h2 { margin: 0; font: 700 12pt "Space Grotesk", sans-serif; color: #0F2747; } .sec span { color: #64748B; font-size: 9pt; }
  .keep { break-inside: avoid; page-break-inside: avoid; }
  .crs { border: 1px solid #E2E8F0; border-radius: 12px; padding: 12px 14px; margin: 0 0 10px; break-inside: avoid; page-break-inside: avoid; }
  .ch { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
  .ct h3 { margin: 0; font: 700 11.5pt "Space Grotesk", sans-serif; color: #0F2747; } .ct p { margin: 2px 0 0; color: #64748B; font-size: 9pt; }
  .cp { text-align: right; white-space: nowrap; } .cp b { display: block; font: 700 17pt "Space Grotesk", sans-serif; line-height: 1; margin-bottom: 4px; }
  .bar { height: 6px; background: #EEF2F7; border-radius: 99px; overflow: hidden; margin: 8px 0; } .bar i { display: block; height: 100%; border-radius: 99px; }
  .mini { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px; font-size: 9pt; color: #475569; margin-bottom: 8px; }
  .mini b { color: #0F172A; } .d { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 4px; vertical-align: 0; }
  .d.ok { background: #16A34A; } .d.late { background: #D97706; } .d.abs { background: #DC2626; } .d.ex { background: #64748B; }
  .strip { margin-left: auto; display: inline-flex; gap: 2px; flex-wrap: wrap; max-width: 60mm; justify-content: flex-end; }
  .strip i { width: 8px; height: 8px; border-radius: 2px; display: inline-block; }
  table { width: 100%; border-collapse: collapse; font-size: 9pt; }
  th { background: #0F2747; color: #fff; font-weight: 600; text-align: left; padding: 5px 8px; }
  th:first-child { border-radius: 6px 0 0 6px; } th:last-child { border-radius: 0 6px 6px 0; }
  td { padding: 5px 8px; border-bottom: 1px solid #EEF2F7; vertical-align: top; }
  tbody tr:nth-child(even) td { background: #F8FAFC; }
  td.n, th.n { width: 22px; color: #94A3B8; text-align: center; } th.n { color: #fff; }
  td.note { color: #475569; max-width: 50mm; }
  .bdg { display: inline-block; padding: 1px 8px; border-radius: 99px; font-size: 8.5pt; font-weight: 600; white-space: nowrap; }
  .bdg.ok { background: #DCFCE7; color: #15803D; } .bdg.late { background: #FEF3C7; color: #B45309; } .bdg.abs { background: #FEE2E2; color: #B91C1C; }
  .bdg.ex { background: #E2E8F0; color: #475569; } .bdg.nm { background: #F1F5F9; color: #64748B; }
  .empty { margin: 0; color: #64748B; font-size: 9pt; font-style: italic; }
  .legend { margin-top: 12px; color: #64748B; font-size: 8.5pt; }
  .ft { margin-top: 14px; padding-top: 8px; border-top: 1px solid #E2E8F0; display: flex; justify-content: space-between; color: #94A3B8; font-size: 8pt; }
  @media screen { body { background: #E2E8F0; } .page { background: #fff; padding: 14mm; margin: 16px auto; box-shadow: 0 6px 24px rgba(15,39,71,.15); border-radius: 6px; } }
</style></head><body><div class="page">
  <div class="hd">
    <div class="brand"><img id="av2logo" src="${esc(logo)}" alt="GHz Academy logo" /><div><strong>GHz Academy</strong><small>Telecom Engineering Academy</small></div></div>
    <div class="r"><strong>Attendance Report</strong><small>Ref ${esc(ref)}</small></div>
  </div>
  <div class="who">
    <div><span>Student</span><b>${esc(student.name || "Student")}</b></div>
    <div><span>Email</span><b>${esc(student.email || "—")}</b></div>
    <div><span>Printed</span><b>${esc(when)}</b></div>
  </div>
  <div class="sum">
    <div class="ov"><span class="ring" style="background:conic-gradient(${pctColor(op)} 0 ${opP}%,#DCE3EC 0)"><b>${op == null ? "—" : Math.round(op) + "%"}</b></span>
      <div><small>Overall attendance</small><strong>${st[0]}</strong><small>${courses.length} course${courses.length === 1 ? "" : "s"} · ${sessionsHeld} sessions held</small></div></div>
    ${kpi("Present", all.tot.present, "ok")}${kpi("Late", all.tot.late, "late")}${kpi("Absent", all.tot.absent, "abs")}${kpi("Excused", all.tot.excused, "ex")}${kpi("Courses", courses.length, "")}
  </div>
  ${blocks || `<p class="empty" style="margin-top:16px">No attendance records yet.</p>`}
  <p class="legend">Attendance % = (Present + Late) ÷ marked sessions; Excused sessions are not counted. Coloured squares show each scheduled session in order (grey = not marked or upcoming).</p>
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

function openPrint(opts) {
  const html = printDoc(opts);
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
  const l = document.createElement("link"); l.id = "sat-css"; l.rel = "stylesheet"; l.href = "./StudentAttendance.css?v=r1"; document.head.appendChild(l);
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
    ${chrono.length ? `<div class="sat-strip">${strip}</div>` : ""}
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
        <button type="button" class="sat-print" data-av2-print>🖨 Print report</button></div>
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
      const t = e.target?.closest?.("[data-av2-page],[data-av2-print],[data-av2-tog]");
      if (!t) return;
      if (t.hasAttribute("data-av2-page")) { state.page = t.getAttribute("data-av2-page"); renderAttendanceV2(opts); return; }
      if (t.hasAttribute("data-av2-print")) { openPrint(opts); return; }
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
