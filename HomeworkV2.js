const asArray = (x) => Array.isArray(x) ? x : [];
const esc = (s) => String(s ?? "").replace(/&/g,"&"+"amp;").replace(/</g,"&"+"lt;").replace(/"/g,"&"+"quot;");

const state = { tab: "", q: "", status: "all", open: {}, course: "all", sort: "due" };

function courseGroup(c) {
  const s = String(c?.status ?? "");
  if (s === "Completed") return "completed";
  return "active";
}

function dueMs(a) {
  const d = String(a?.dueDate ?? "").trim();
  if (!d) return 0;
  const n = Date.parse(d);
  return Number.isFinite(n) ? n : 0;
}


function subFor(a, subs) {
  const map = subs && typeof subs === "object" ? subs : {};
  return map[a?.id] || null;
}

function itemKind(a, sub) {
  if (sub?.status === "graded") return "graded";
  if (sub) return "submitted";
  const due = dueParts(a)?.ms || 0; // end of the due day (local), not midnight UTC
  const now = Date.now();
  if (due && due < now) return "overdue";
  if (due && due - now <= 3 * 86400000) return "soon";
  return "todo";
}


function gradePct(a, sub) {
  if (sub?.status !== "graded") return null;
  const max = Number(a?.maxPoints);
  const g = Number(sub?.grade);
  if (!Number.isFinite(max) || max <= 0 || !Number.isFinite(g)) return null;
  return Math.round((g / max) * 100);
}



function unseenFeedback(a, sub) {
  if (sub?.status !== "graded") return false;
  try {
    const seen = Number(localStorage.getItem("ghz-hw-seen-" + a.id) || 0);
    const t = sub.gradedAt?.toMillis ? sub.gradedAt.toMillis() : 0;
    return t && t > seen;
  } catch { return !!sub.feedback; }
}


// ---- Modern table layout ("shw") ----
const COLORS = ["#2563EB", "#7C3AED", "#0891B2", "#DB2777", "#0D9488", "#D97706", "#4F46E5"];
function dueParts(a) {
  const raw = String(a?.dueDate ?? "").trim();
  if (!raw) return null;
  const hasTime = /T\d{2}:\d{2}/.test(raw) || !!a?.dueTime;
  const ymd = raw.slice(0, 10);
  const m = ymd.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  let dt;
  if (m) {
    const t = String(a?.dueTime || (raw.match(/T(\d{2}:\d{2})/) || [])[1] || "23:59").split(":");
    dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(t[0]) || 0, Number(t[1]) || 0);
  } else {
    dt = new Date(raw);
  }
  if (Number.isNaN(dt.getTime())) return null;
  const day = dt.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  const time = hasTime ? dt.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : "";
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const dd = new Date(dt); dd.setHours(0, 0, 0, 0);
  const diff = Math.round((dd - today) / 86400000);
  return { dt, ms: dt.getTime(), day, time, diff };
}
function relText(p, late) {
  if (!p) return "";
  if (late) { const n = Math.max(1, -p.diff); return p.diff === 0 ? "due today" : n + " day" + (n === 1 ? "" : "s") + " late"; }
  if (p.diff === 0) return "due today";
  if (p.diff === 1) return "tomorrow";
  return "in " + p.diff + " days";
}
function tsMs(v) { try { if (v?.toMillis) return v.toMillis(); if (typeof v?.seconds === "number") return v.seconds * 1000; const n = Date.parse(v); return Number.isFinite(n) ? n : 0; } catch { return 0; } }
function shortDay(ms) { return ms ? new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : ""; }
function ensureCss() {
  if (document.getElementById("shw-css")) return;
  const l = document.createElement("link"); l.id = "shw-css"; l.rel = "stylesheet"; l.href = "./StudentHomework.css?v=r2"; document.head.appendChild(l);
}
function rowHtml(a, sub, course, color, readonly) {
  const k = itemKind(a, sub);
  const p = dueParts(a);
  const files = Array.isArray(a?.files) ? a.files.length : 0;
  const max = Number(a?.maxPoints);
  const metaBits = [];
  if (k === "submitted" || k === "graded") {
    const sAt = tsMs(sub?.submittedAt || sub?.createdAt);
    const late = sAt && p && sAt > p.ms;
    metaBits.push(k === "graded" && tsMs(sub?.gradedAt) ? "Graded " + shortDay(tsMs(sub.gradedAt)) : (sAt ? "Sent " + shortDay(sAt) + (late ? " · late" : " · on time") : "Submitted"));
  } else {
    if (files) metaBits.push("📎 " + files + " file" + (files === 1 ? "" : "s"));
    if (Number.isFinite(max) && max > 0) metaBits.push(max + " points");
  }
  const icon = k === "overdue" ? "⏰" : k === "graded" ? "🎉" : k === "submitted" ? "📤" : "📝";
  const icBg = k === "overdue" ? "#FEF2F2" : k === "graded" ? "#ECFDF5" : k === "submitted" ? "#F5F3FF" : "#EFF6FF";
  const fb = unseenFeedback(a, sub) ? `<span class="shw-nf">New feedback</span>` : "";
  let dueHtml = `<span class="shw-mut">No due date</span>`;
  if (p) {
    const when = p.day + (p.time ? " · " + p.time : "");
    let rel = "", relCls = "";
    if (k === "overdue") { rel = relText(p, true); relCls = "late"; }
    else if (k === "todo" || k === "soon") { rel = relText(p, false); relCls = p.diff <= 3 ? "soon" : ""; }
    else rel = k === "graded" ? "submitted" : "submitted";
    dueHtml = `${esc(when)}<span class="shw-rel ${relCls}">${esc(rel)}</span>`;
  }
  const st = { overdue: ["Overdue", "over"], todo: ["To do", "todo"], soon: ["Due soon", "soon"], submitted: ["Awaiting grade", "sub"], graded: ["Graded", "gr"] }[k];
  const pct = gradePct(a, sub);
  const g = Number(sub?.grade);
  const score = k === "graded" && Number.isFinite(g)
    ? `<b>${esc(String(g))}</b>${Number.isFinite(max) && max > 0 ? ` <small>/ ${esc(String(max))}</small>` : ""}${pct != null ? `<span class="shw-mb"><i style="width:${Math.max(0, Math.min(100, pct))}%;background:${pct >= 70 ? "#22C55E" : pct >= 50 ? "#F59E0B" : "#EF4444"}"></i></span>` : ""}`
    : `<span class="shw-dash">—</span>`;
  const action = (k === "graded")
    ? `<button type="button" class="shw-ab sec" data-hw2-open="${esc(a.id)}">View feedback</button>`
    : (k === "submitted" || readonly)
      ? `<button type="button" class="shw-ab sec" data-hw2-open="${esc(a.id)}">View</button>`
      : `<button type="button" class="shw-ab pri" data-hw2-open="${esc(a.id)}">${k === "overdue" ? "Submit now" : "Submit"}</button>`;
  return `<tr class="${k === "graded" ? "is-graded" : ""}">
    <td class="c-as"><div class="shw-as"><span class="shw-ic" style="background:${icBg}">${icon}</span><div><b>${esc(a?.title || "Homework")}${fb}</b><span class="shw-crs" title="${esc(course?.title || "")}"><i style="background:${color}"></i><span>${esc(course?.title || "Course")}</span></span>${metaBits.length ? `<small>${esc(metaBits.join(" · "))}</small>` : ""}</div></div></td>
    <td class="c-due">${dueHtml}</td>
    <td class="c-st"><span class="shw-pl ${st[1]}">${st[0]}</span></td>
    <td class="c-sc${k === "graded" ? "" : " empty"}">${score}</td>
    <td class="c-act">${action}</td>
  </tr>`;
}

export function renderHomeworkV2(opts) {
  const host = opts?.host;
  if (!host) return false;
  try {
    ensureCss();
    if (opts.loading) {
      host.innerHTML = `<div class="hw2-wrap shw"><div class="shw-head"><div><h2>Homework</h2><p>All your assignments in one place.</p></div></div><div class="shw-card"><div class="shw-sk"></div><div class="shw-sk"></div><div class="shw-sk"></div></div></div>`;
      return true;
    }
    const courses = asArray(opts.courses);
    const assigns = asArray(opts.assigns).filter((a) => String(a?.status || "Published") === "Published" && courses.some((c) => c.id === a.courseId));
    const subs = opts.subs && typeof opts.subs === "object" ? opts.subs : {};
    const byId = {}; courses.forEach((c, i) => { byId[c.id] = { c, color: COLORS[i % COLORS.length] }; });
    const isActive = (a) => courseGroup(byId[a.courseId]?.c) === "active";
    const kindOf = (a) => itemKind(a, subFor(a, subs));
    const groups = { todo: [], submitted: [], graded: [], all: [] };
    assigns.forEach((a) => {
      const k = kindOf(a);
      groups.all.push(a);
      if (k === "graded") groups.graded.push(a);
      else if (k === "submitted") groups.submitted.push(a);
      else if (isActive(a)) groups.todo.push(a);
    });
    const overdueN = groups.todo.filter((a) => kindOf(a) === "overdue").length;
    const pcts = groups.graded.map((a) => gradePct(a, subFor(a, subs))).filter((x) => x != null);
    const avg = pcts.length ? Math.round(pcts.reduce((x, y) => x + y, 0) / pcts.length) : null;
    if (!["todo", "submitted", "graded", "all"].includes(state.tab)) state.tab = groups.todo.length || !assigns.length ? "todo" : "all";
    const tab = state.tab;
    const q = String(state.q || "").trim().toLowerCase();
    const cf = state.course || "all";
    const sort = state.sort || "due";
    const rank = { overdue: 0, soon: 1, todo: 2, submitted: 3, graded: 4 };
    let rows = groups[tab].filter((a) => (cf === "all" || a.courseId === cf) && (!q || String(a.title || "").toLowerCase().includes(q) || String(byId[a.courseId]?.c?.title || "").toLowerCase().includes(q)));
    const dms = (a) => dueParts(a)?.ms ?? Infinity;
    rows = rows.slice().sort((x, y) => {
      if (sort === "course") return String(byId[x.courseId]?.c?.title || "").localeCompare(String(byId[y.courseId]?.c?.title || "")) || dms(x) - dms(y);
      if (sort === "status") return rank[kindOf(x)] - rank[kindOf(y)] || dms(x) - dms(y);
      if (tab === "graded" || tab === "submitted") return dms(y) - dms(x);
      return rank[kindOf(x)] - rank[kindOf(y)] || dms(x) - dms(y);
    });
    const courseOpts = courses.filter((c) => assigns.some((a) => a.courseId === c.id));
    const tabBtn = (id, label) => `<button type="button" class="shw-sg${tab === id ? " on" : ""}" data-shw-tab="${id}">${label}<b>${groups[id].length}</b></button>`;
    const emptyMsg = !assigns.length
      ? `<div class="shw-empty"><div>📭</div><p>No homework yet</p><span>Your trainers will post assignments here.</span></div>`
      : (q || cf !== "all")
        ? `<div class="shw-empty"><div>🔍</div><p>No assignments match your filters</p><button type="button" class="shw-ab sec" data-shw-clear>Clear filters</button></div>`
        : tab === "todo"
          ? `<div class="shw-empty"><div>🎉</div><p>You're all caught up</p><span>No homework waiting for you right now.</span></div>`
          : `<div class="shw-empty"><div>📄</div><p>Nothing here yet</p></div>`;
    const hadFocus = document.activeElement?.matches?.("[data-shw-q]");
    host.innerHTML = `<div class="hw2-wrap shw${opts.stale ? " is-stale" : ""}">
      <div class="shw-head"><div><h2>Homework</h2><p>${opts.stale ? "Updating homework…" : "All your assignments in one place."}</p></div></div>
      <div class="shw-sum">
        <span class="shw-sm">📝 <b>${groups.todo.length}</b> to do</span>
        <span class="shw-sm">⏰ <b class="${overdueN ? "red" : ""}">${overdueN}</b> overdue</span>
        <span class="shw-sm">📤 <b>${groups.submitted.length}</b> awaiting grade</span>
        <span class="shw-sm">🏅 <b>${avg == null ? "—" : avg + "%"}</b> average</span>
      </div>
      <div class="shw-card">
        <div class="shw-bar">
          <div class="shw-seg" role="tablist">${tabBtn("todo", "To do")}${tabBtn("submitted", "Submitted")}${tabBtn("graded", "Graded")}${tabBtn("all", "All")}</div>
          <div class="shw-ctl">
            <label class="shw-in"><span aria-hidden="true">🔍</span><input type="search" placeholder="Search assignments…" aria-label="Search assignments" data-shw-q value="${esc(state.q || "")}" /></label>
            <select class="shw-dd" data-shw-course aria-label="Course"><option value="all">All courses</option>${courseOpts.map((c) => `<option value="${esc(c.id)}"${cf === c.id ? " selected" : ""}>${esc(c.title || "Course")}</option>`).join("")}</select>
            <select class="shw-dd" data-shw-sort aria-label="Sort"><option value="due"${sort === "due" ? " selected" : ""}>Sort: Due date</option><option value="course"${sort === "course" ? " selected" : ""}>Sort: Course</option><option value="status"${sort === "status" ? " selected" : ""}>Sort: Status</option></select>
          </div>
        </div>
        ${rows.length ? `<table class="shw-table"><thead><tr><th>Assignment</th><th>Due</th><th>Status</th><th>Score</th><th class="r">Action</th></tr></thead><tbody>${rows.map((a) => rowHtml(a, subFor(a, subs), byId[a.courseId]?.c, byId[a.courseId]?.color || COLORS[0], !isActive(a))).join("")}</tbody></table>` : emptyMsg}
        <div class="shw-foot"><span>Showing ${rows.length} of ${groups.all.length} assignment${groups.all.length === 1 ? "" : "s"}</span><span>Times are Beirut time</span></div>
      </div>
    </div>`;
    const qi = host.querySelector("[data-shw-q]");
    if (qi) {
      qi.addEventListener("input", () => { state.q = qi.value; renderHomeworkV2(opts); });
      if (hadFocus) { qi.focus(); try { qi.setSelectionRange(qi.value.length, qi.value.length); } catch (_) {} }
    }
    host.onclick = (e) => {
      const t = e.target?.closest?.("[data-shw-tab],[data-shw-clear],[data-hw2-open]");
      if (!t) return;
      if (t.hasAttribute("data-shw-tab")) { state.tab = t.getAttribute("data-shw-tab"); renderHomeworkV2(opts); return; }
      if (t.hasAttribute("data-shw-clear")) { state.q = ""; state.course = "all"; renderHomeworkV2(opts); return; }
      const id = t.getAttribute("data-hw2-open");
      if (id) opts.onOpen?.(id);
    };
    host.oninput = null;
    host.onchange = (e) => {
      const c = e.target?.closest?.("[data-shw-course]");
      const so = e.target?.closest?.("[data-shw-sort]");
      if (c) { state.course = c.value || "all"; renderHomeworkV2(opts); }
      if (so) { state.sort = so.value || "due"; renderHomeworkV2(opts); }
    };
    opts.onReady?.();
    return true;
  } catch (e) {
    try { console.warn("[ghz-homework]", e?.code || e?.message || e); } catch (_) {}
    host.innerHTML = `<div class="hw2-fail"><p>Homework could not load. Please refresh the page.</p><button class="btn btn-sm" type="button" data-classic>Try again</button></div>`;
    host.onclick = (ev) => { if (ev.target?.closest?.("[data-classic]")) renderHomeworkV2(opts); };
    return false;
  }
}
