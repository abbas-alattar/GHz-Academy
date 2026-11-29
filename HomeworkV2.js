const asArray = (x) => Array.isArray(x) ? x : [];
const esc = (s) => String(s ?? "").replace(/&/g,"&"+"amp;").replace(/</g,"&"+"lt;").replace(/"/g,"&"+"quot;");

const state = { page: "inprog", q: "", open: {} };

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
function plural(n, w) { return n + " " + w + (n === 1 ? "" : "s"); }
function ensureCss() {
  if (document.getElementById("shw-css")) return;
  const l = document.createElement("link"); l.id = "shw-css"; l.rel = "stylesheet"; l.href = "./StudentHomework.css?v=r3"; document.head.appendChild(l);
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
    const pcts = groups.graded.filter(isActive).map((a) => gradePct(a, subFor(a, subs))).filter((x) => x != null);
    const avg = pcts.length ? Math.round(pcts.reduce((x, y) => x + y, 0) / pcts.length) : null;
    const page = state.page === "done" ? "done" : "inprog";
    const q = String(state.q || "").trim().toLowerCase();
    const rank = { overdue: 0, soon: 1, todo: 2, submitted: 3, graded: 4 };
    const dms = (a) => dueParts(a)?.ms ?? Infinity;
    const activeCourses = courses.filter((c) => courseGroup(c) === "active");
    const doneCourses = courses.filter((c) => courseGroup(c) === "completed");
    const shownCourses = page === "done" ? doneCourses : activeCourses;
    const initials = (t) => {
      const w = String(t || "").replace(/[:,·\-–]/g, " ").trim().split(/\s+/).filter((x) => x && !/^(for|of|and|to|in|the|on|with|from|&)$/i.test(x));
      if (!w.length) return "C";
      if (/\d/.test(w[0]) && w[0].length <= 3) return w[0].toUpperCase();
      return w.slice(0, 2).map((x) => x[0]).join("").toUpperCase();
    };
    const cardHtml = (c) => {
      const meta = byId[c.id];
      const all = assigns.filter((a) => a.courseId === c.id);
      const list = all.filter((a) => !q || String(a.title || "").toLowerCase().includes(q) || String(c.title || "").toLowerCase().includes(q))
        .sort((x, y) => page === "done" ? dms(x) - dms(y) : (rank[kindOf(x)] - rank[kindOf(y)] || dms(x) - dms(y)));
      if (q && !list.length) return "";
      const submitted = all.filter((a) => subFor(a, subs)).length;
      const gradedL = all.filter((a) => kindOf(a) === "graded");
      const over = all.filter((a) => kindOf(a) === "overdue").length;
      const todoN = all.filter((a) => ["todo", "soon"].includes(kindOf(a))).length;
      const open = state.open[c.id] !== undefined ? !!state.open[c.id] : (page === "inprog" || !!q);
      const trainers = Array.isArray(c.trainerNames) && c.trainerNames.length ? c.trainerNames.join(", ") : (c.trainerName || "");
      let right = "";
      if (page === "done") {
        const ps = gradedL.map((a) => gradePct(a, subFor(a, subs))).filter((x) => x != null);
        const av = ps.length ? Math.round(ps.reduce((x, y) => x + y, 0) / ps.length) : null;
        right = all.length ? `<span class="shw-avl">Homework average</span><span class="shw-av ${av == null ? "" : av >= 70 ? "ok" : av >= 50 ? "mid" : "bad"}">${av == null ? "—" : av + "%"}</span>` : "";
      } else {
        const w = all.length ? Math.round((submitted / all.length) * 100) : 0;
        right = all.length ? `<span class="shw-pg"><span class="shw-bar2"><i style="width:${w}%"></i></span>${submitted} of ${all.length} submitted</span>${over ? `<span class="shw-tg over">${over} overdue</span>` : todoN ? `<span class="shw-tg todo">${todoN} to do</span>` : `<span class="shw-tg ok">All done ✓</span>`}` : "";
      }
      const missed = all.filter((a) => !subFor(a, subs)).length;
      const sub = page === "done"
        ? (all.length ? `${submitted} of ${all.length} submitted · ${missed ? missed + " missed" : (gradedL.length === all.length ? "all graded" : "grading in progress")}` : "No homework in this course")
        : (trainers || (all.length ? plural(all.length, "assignment") : "No homework yet"));
      const body = !all.length
        ? `<div class="shw-cempty">${page === "done" ? "This course had no homework." : "No homework yet. Your trainer will post assignments here."}</div>`
        : `<table class="shw-table"><colgroup><col class="w1"><col class="w2"><col class="w3"><col class="w4"><col class="w5"></colgroup><thead><tr><th>Assignment</th><th>Due</th><th>Status</th><th>Score</th><th class="r">Action</th></tr></thead><tbody>${list.map((a) => rowHtml(a, subFor(a, subs), c, meta?.color || COLORS[0], page === "done")).join("")}</tbody></table>`;
      return `<section class="shw-cc${open ? " is-open" : ""}">
        <button type="button" class="shw-ch" data-shw-tog="${esc(c.id)}" aria-expanded="${open}">
          <span class="shw-cav" style="background:${meta?.color || COLORS[0]}">${esc(initials(c.title))}</span>
          <span class="shw-ct"><b>${esc(c.title || "Course")}</b><small>${esc(sub)}</small></span>
          <span class="shw-cr">${right}<span class="shw-chev" aria-hidden="true">${open ? "▾" : "▸"}</span></span>
        </button>
        ${open ? body : ""}
      </section>`;
    };
    const cards = shownCourses.map(cardHtml).filter(Boolean);
    const empty = q
      ? `<div class="shw-empty"><div>🔍</div><p>No homework matches “${esc(state.q)}”</p><button type="button" class="shw-ab sec" data-shw-clear>Clear search</button></div>`
      : page === "done"
        ? `<div class="shw-empty"><div>🎓</div><p>No completed courses yet</p><span>Homework from finished courses will appear here.</span></div>`
        : `<div class="shw-empty"><div>📭</div><p>No courses in progress</p><span>Homework appears here once you are enrolled in a course.</span></div>`;
    const hadFocus = document.activeElement?.matches?.("[data-shw-q]");
    host.innerHTML = `<div class="hw2-wrap shw${opts.stale ? " is-stale" : ""}">
      <div class="shw-head"><div><h2>Homework</h2><p>${opts.stale ? "Updating homework…" : (page === "done" ? "Homework from your finished courses." : "Your assignments, organised by course.")}</p></div>
        <label class="shw-in shw-hs"><span aria-hidden="true">🔍</span><input type="search" placeholder="Search homework…" aria-label="Search homework" data-shw-q value="${esc(state.q || "")}" /></label></div>
      <div class="shw-ptabs" role="tablist">
        <button type="button" role="tab" class="shw-ptab${page === "inprog" ? " on" : ""}" data-shw-page="inprog">📘 In-progress courses<b>${activeCourses.length}</b></button>
        <button type="button" role="tab" class="shw-ptab${page === "done" ? " on" : ""}" data-shw-page="done">🎓 Completed courses<b>${doneCourses.length}</b></button>
      </div>
      ${page === "inprog" ? `<div class="shw-sum">
        <span class="shw-sm">📝 <b>${groups.todo.length}</b> to do</span>
        <span class="shw-sm">⏰ <b class="${overdueN ? "red" : ""}">${overdueN}</b> overdue</span>
        <span class="shw-sm">📤 <b>${groups.submitted.filter(isActive).length}</b> awaiting grade</span>
        <span class="shw-sm">🏅 <b>${avg == null ? "—" : avg + "%"}</b> average</span>
      </div>` : ""}
      ${cards.length ? cards.join("") : empty}
      <p class="shw-note">Times are Beirut time.</p>
    </div>`;
    const qi = host.querySelector("[data-shw-q]");
    if (qi) {
      qi.addEventListener("input", () => { state.q = qi.value; renderHomeworkV2(opts); });
      if (hadFocus) { qi.focus(); try { qi.setSelectionRange(qi.value.length, qi.value.length); } catch (_) {} }
    }
    host.onclick = (e) => {
      const t = e.target?.closest?.("[data-shw-page],[data-shw-tog],[data-shw-clear],[data-hw2-open]");
      if (!t) return;
      if (t.hasAttribute("data-shw-page")) { state.page = t.getAttribute("data-shw-page"); renderHomeworkV2(opts); return; }
      if (t.hasAttribute("data-shw-tog")) {
        const id = t.getAttribute("data-shw-tog");
        const cur = state.open[id] !== undefined ? !!state.open[id] : (state.page !== "done" || !!String(state.q || "").trim());
        state.open[id] = !cur; renderHomeworkV2(opts); return;
      }
      if (t.hasAttribute("data-shw-clear")) { state.q = ""; renderHomeworkV2(opts); return; }
      const id = t.getAttribute("data-hw2-open");
      if (id) opts.onOpen?.(id);
    };
    host.oninput = null;
    host.onchange = null;
    opts.onReady?.();
    return true;
  } catch (e) {
    try { console.warn("[ghz-homework]", e?.code || e?.message || e); } catch (_) {}
    host.innerHTML = `<div class="hw2-fail"><p>Homework could not load. Please refresh the page.</p><button class="btn btn-sm" type="button" data-classic>Try again</button></div>`;
    host.onclick = (ev) => { if (ev.target?.closest?.("[data-classic]")) renderHomeworkV2(opts); };
    return false;
  }
}
