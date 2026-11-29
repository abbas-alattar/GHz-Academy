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
function printBlocks(courses, uid) {
  return courses.map((course) => {
    const recs = course.recs || [];
    const pct = attendancePct(course.id, uid, { attendance: recs, sessions: course.sessions }).pct;
    const { dated, nodate } = rowsForCourse(course);
    const all = dated.concat(nodate);
    const rows = all.map((s) => {
      const rec = recFor(s, recs);
      return `<tr><td>${esc(dateLabel(s))}</td><td>${esc(timeLabel(s))}</td><td>${esc(classTitle(s))}</td><td>${esc(markOf(rec) || "not marked")}</td><td>${esc(String(rec?.note ?? ""))}</td></tr>`;
    }).join("");
    return `<section class="blk"><h2>${esc(course.title || "Course")} <span>${pct == null ? "" : Math.round(pct) + "%"}</span></h2>
      <table><thead><tr><th>Date</th><th>Time</th><th>Class</th><th>Status</th><th>Note</th></tr></thead><tbody>${rows || `<tr><td colspan="5">No sessions.</td></tr>`}</tbody></table></section>`;
  }).join("");
}
function printTotals(label, uid, list) {
  const s = packStats(uid, list);
  const pct = s.overall == null ? "–" : Math.round(s.overall) + "%";
  return `<p class="tot"><strong>${esc(label)}</strong> · ${pct} · Present ${s.tot.present} · Late ${s.tot.late} · Absent ${s.tot.absent} · Excused ${s.tot.excused}</p>`;
}
function printDoc(opts) {
  const student = opts.student || {};
  const when = printDate();
  const uid = opts.uid;
  const courses = Array.isArray(opts.courses) ? opts.courses : [];
  const active = courses.filter((c) => String(c.status) !== "Completed");
  const done = courses.filter((c) => String(c.status) === "Completed");
  const logo = logoAbs();
  const blocks = `
    <h2 class="part">Active courses</h2>
    ${printTotals("Active courses", uid, active)}
    ${printBlocks(active, uid) || "<p>No active courses.</p>"}
    <h2 class="part">Completed courses</h2>
    ${printTotals("Completed courses", uid, done)}
    ${printBlocks(done, uid) || "<p>No completed courses.</p>"}`;

  return `<!DOCTYPE html><html><head><meta charset="UTF-8"/><title>Student Attendance Report</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
<style>
  @page { size: A4 portrait; margin: 18mm; @bottom-center { content: "GHz Academy · Generated on ${esc(when)} · This report is for information purposes  ·  " counter(page); } }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font-family: Inter, "Segoe UI", Arial, sans-serif; font-size: 11pt; color: #1E293B; background: #fff; }
  h1,h2 { font-weight: 600; color: #0F2747; }
  .top { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 16px; }
  .brand { display: flex; gap: 10px; align-items: center; }
  .brand img { width: 40px; height: 40px; object-fit: contain; }
  .tag { font-size: 10pt; color: #64748B; margin: 0; }
  .right { text-align: right; color: #0F2747; }
  .box { display: grid; grid-template-columns: 1fr 1fr; border: 1px solid #CBD5E1; padding: 10px 12px; margin: 12px 0 18px; }
  .blk { border: 1px solid #CBD5E1; padding: 12px; margin: 16px 0; page-break-inside: avoid; }
  .part { margin: 22px 0 6px; font-size: 14pt; }
  .tot { color: #64748B; font-size: 10pt; margin: 0 0 10px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #CBD5E1; padding: 6px 8px; }
  th { background: #F1F5F9; text-align: left; font-weight: 600; color: #0F2747; }
</style></head><body>
  <div class="top">
    <div class="brand">
      <img id="av2logo" src="${esc(logo)}" alt="GHz Academy logo" />
      <div><strong>GHz Academy</strong><p class="tag">Telecom Engineering Academy</p></div>
    </div>
    <div class="right"><strong>Student Attendance Report</strong><p class="tag">${esc(when)}</p></div>
  </div>
  <div class="box">
    <div>Name<br><strong>${esc(student.name || "Student")}</strong></div>
    <div>Email<br><strong>${esc(student.email || "")}</strong><br>Date printed<br><strong>${esc(when)}</strong></div>
  </div>
  ${blocks || "<p>No attendance records yet.</p>"}
  <footer style="margin-top:24px;font-size:9pt;color:#64748B">GHz Academy · Generated on ${esc(when)} · This report is for information purposes</footer>
  <script>
    function go(){ try { window.print(); } catch(e) {} }
    function wait(){
      var img = document.getElementById("av2logo");
      var fonts = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
      var pic = (!img || img.complete) ? Promise.resolve() : new Promise(function(r){ img.onload = r; img.onerror = r; });
      Promise.all([fonts, pic]).then(function(){ setTimeout(go, 50); });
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
