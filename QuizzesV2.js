import { pickBest, maxAttemptsOf } from "./quiz-best.js";
const asArray = (x) => Array.isArray(x) ? x : [];
const esc = (s) => String(s ?? "").replace(/&/g,"&"+"amp;").replace(/</g,"&"+"lt;").replace(/"/g,"&"+"quot;");
const state = { page: "inprog", q: "", open: {} };

function courseGroup(c) {
  const s = String(c?.status ?? "");
  if (s === "Completed") return "completed";
  return "active";
}

function tsMs(v) {
  if (!v) return 0;
  try {
    const d = v.toDate ? v.toDate() : new Date(v);
    return isNaN(d) ? 0 : d.getTime();
  } catch { return 0; }
}
function startMs(q) { return tsMs(q?.startAt); }
function endMs(q) {
  const e = tsMs(q?.endAt);
  if (e) return e;
  return dueMsLegacy(q);
}
function dueMsLegacy(q) {
  const d = String(q?.dueDate ?? "").trim();
  if (!d) return 0;
  const n = Date.parse(d.length <= 10 ? d + "T23:59:00" : d);
  return Number.isFinite(n) ? n : 0;
}
function dueMs(q) { return endMs(q) || dueMsLegacy(q); }
function windowState(q) {
  const now = Date.now();
  const s = startMs(q); const e = endMs(q);
  if (s && now < s) return "scheduled";
  if (e && now > e) return "closed";
  return "open";
}
function fmtOpen(ms) {
  if (!ms) return "";
  try {
    return new Date(ms).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  } catch { return ""; }
}

function attFor(q, attempts) {
  const list = (Array.isArray(attempts) ? attempts : []).filter((a) => (a?.quizId ?? "") === (q?.id ?? ""));
  const b = pickBest(list);
  return b ? Object.assign({}, b, { __n: list.length }) : null;
}

function itemKind(q, att) {
  const st = String(att?.status ?? "");
  if (st === "graded") return "graded";
  if (st === "partial") return "partial";
  if (att) return "submitted";
  const win = windowState(q);
  if (win === "closed") return "missed";
  if (win === "scheduled") return "soon";
  const due = dueMs(q);
  const now = Date.now();
  if (due && due < now) return "missed";
  if (due && due - now <= 3 * 86400000) return "soon";
  return "take";
}








// ---- Per-course layout (same look as Homework: StudentHomework.css "shw" classes) ----
const COLORS = ["#2563EB", "#7C3AED", "#0891B2", "#DB2777", "#0D9488", "#D97706", "#4F46E5"];
function ensureCss() {
  if (document.getElementById("shw-css")) return;
  const l = document.createElement("link"); l.id = "shw-css"; l.rel = "stylesheet"; l.href = "./StudentHomework.css?v=r3"; document.head.appendChild(l);
}
function usWhen(ms, withTime) {
  if (!ms) return "";
  const d = new Date(ms);
  const day = d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  return withTime ? day + " · " + d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : day;
}
function dayDiff(ms) { const t = new Date(); t.setHours(0, 0, 0, 0); const d = new Date(ms); d.setHours(0, 0, 0, 0); return Math.round((d - t) / 86400000); }
function relIn(ms) { const n = dayDiff(ms); return n <= 0 ? "closes today" : n === 1 ? "closes tomorrow" : "in " + n + " days"; }
function plural(n, w) { return n + " " + w + (n === 1 ? "" : "s"); }
function scoreOf(att) {
  if (String(att?.status ?? "") !== "graded") return null;
  const e = Number(att?.score), m = Number(att?.maxScore);
  if (!Number.isFinite(e) || !Number.isFinite(m) || m <= 0) return null;
  return { e, m, pct: Math.round((e / m) * 100) };
}
function rowHtml(q, att, readonly) {
  const k = itemKind(q, att);
  const win = windowState(q);
  const lim = Number(q?.timeLimitMinutes);
  const nq = Array.isArray(q?.questions) ? q.questions.length : Number(q?.questionCount) || 0;
  const meta = [];
  if (att && tsMs(att.submittedAt || att.createdAt)) meta.push("Taken " + usWhen(tsMs(att.submittedAt || att.createdAt)));
  if (maxAttemptsOf(q) > 1) meta.push((att ? (Number(att.__n) || 1) + " of " : "") + maxAttemptsOf(q) + " attempts");
  else { if (Number.isFinite(lim) && lim > 0) meta.push("⏱ " + lim + " min"); if (nq) meta.push(plural(nq, "question")); }
  const icon = k === "graded" ? "🎉" : (k === "submitted" || k === "partial") ? "📤" : k === "missed" ? "⛔" : win === "scheduled" ? "🗓️" : "❓";
  const icBg = k === "graded" ? "#ECFDF5" : (k === "submitted" || k === "partial") ? "#F5F3FF" : k === "missed" ? "#FEF2F2" : "#F5F3FF";
  const e = dueMs(q);
  let due = `<span class="shw-mut">No deadline</span>`;
  if (win === "scheduled" && startMs(q)) due = `Opens ${esc(usWhen(startMs(q), true))}<span class="shw-rel">not open yet</span>`;
  else if (e) {
    const rel = att ? "taken" : (k === "missed" ? "closed" : relIn(e));
    const cls = att ? "" : (k === "missed" ? "late" : dayDiff(e) <= 3 ? "soon" : "");
    due = `${esc(usWhen(e, true))}<span class="shw-rel ${cls}">${esc(rel)}</span>`;
  }
  const st = k === "graded" ? ["Graded", "gr"] : (k === "submitted" || k === "partial") ? ["In review", "sub"] : k === "missed" ? ["Missed", "over"] : win === "scheduled" ? ["Opens later", "soon"] : k === "soon" ? ["Due soon", "soon"] : ["To take", "todo"];
  const sc = scoreOf(att);
  const score = sc ? `<b>${sc.e}</b> <small>/ ${sc.m}</small><span class="shw-mb"><i style="width:${Math.max(0, Math.min(100, sc.pct))}%;background:${sc.pct >= 70 ? "#22C55E" : sc.pct >= 50 ? "#F59E0B" : "#EF4444"}"></i></span>` : `<span class="shw-dash">—</span>`;
  let action = "";
  const maxA = maxAttemptsOf(q), usedA = Number(att?.__n) || (att ? 1 : 0);
  const canRetake = att && !readonly && usedA < maxA && String(q?.status || "") === "Published" && win === "open" && !(e && e < Date.now());
  if (att) action = (canRetake ? `<button type="button" class="shw-ab pri" data-qz2-start="${esc(q.id)}" title="Attempt ${usedA + 1} of ${maxA}">Retake (${usedA + 1}/${maxA})</button> ` : "") + `<button type="button" class="shw-ab sec" data-qz2-view="${esc(q.id)}">View result</button>`;
  else if (!readonly && (k === "take" || k === "soon")) {
    const can = String(q?.status || "") === "Published" && win === "open";
    action = can ? `<button type="button" class="shw-ab pri" data-qz2-start="${esc(q.id)}">Start quiz</button>`
      : `<button type="button" class="shw-ab sec" disabled title="${win === "scheduled" ? "Opens later" : "Not available"}">${win === "scheduled" ? "Opens later" : "Not available"}</button>`;
  } else action = `<span class="shw-dash">—</span>`;
  return `<tr>
    <td class="c-as"><div class="shw-as"><span class="shw-ic" style="background:${icBg}">${icon}</span><div><b>${esc(q?.title || "Quiz")}</b>${meta.length ? `<small>${esc(meta.join(" · "))}</small>` : ""}</div></div></td>
    <td class="c-due">${due}</td>
    <td class="c-st"><span class="shw-pl ${st[1]}">${st[0]}</span></td>
    <td class="c-sc${sc ? "" : " empty"}">${score}</td>
    <td class="c-act">${action}</td>
  </tr>`;
}

export function renderQuizzesV2(opts) {
  const host = opts?.host;
  if (!host) return false;
  try {
    ensureCss();
    if (opts.loading) {
      host.innerHTML = `<div class="qz2-wrap shw"><div class="shw-head"><div><h2>Quizzes</h2><p>Your quizzes, organised by course.</p></div></div><div class="shw-cc"><div class="shw-sk"></div><div class="shw-sk"></div></div></div>`;
      return true;
    }
    const courses = asArray(opts.courses);
    const quizzes = asArray(opts.quizzes).filter((x) => String(x?.status || "Published") !== "Draft" && courses.some((c) => c.id === x.courseId));
    const attempts = asArray(opts.attempts);
    const byId = {}; courses.forEach((c, i) => { byId[c.id] = { c, color: COLORS[i % COLORS.length] }; });
    const isActive = (x) => courseGroup(byId[x.courseId]?.c) === "active";
    const kindOf = (x) => itemKind(x, attFor(x, attempts));
    const act = quizzes.filter(isActive);
    const toTake = act.filter((x) => ["take", "soon"].includes(kindOf(x))).length;
    const missedN = act.filter((x) => kindOf(x) === "missed").length;
    const reviewN = act.filter((x) => ["submitted", "partial"].includes(kindOf(x))).length;
    const ps = act.map((x) => scoreOf(attFor(x, attempts))).filter(Boolean).map((x) => x.pct);
    const avg = ps.length ? Math.round(ps.reduce((a, b) => a + b, 0) / ps.length) : null;
    const page = state.page === "done" ? "done" : "inprog";
    const qq = String(state.q || "").trim().toLowerCase();
    const rank = { take: 1, soon: 0, missed: 3, submitted: 2, partial: 2, graded: 4 };
    const activeCourses = courses.filter((c) => courseGroup(c) === "active");
    const doneCourses = courses.filter((c) => courseGroup(c) === "completed");
    const initials = (t) => {
      const w = String(t || "").replace(/[:,·\-–]/g, " ").trim().split(/\s+/).filter((x) => x && !/^(for|of|and|to|in|the|on|with|from|&)$/i.test(x));
      if (!w.length) return "C";
      if (/\d/.test(w[0]) && w[0].length <= 3) return w[0].toUpperCase();
      return w.slice(0, 2).map((x) => x[0]).join("").toUpperCase();
    };
    const cardHtml = (c) => {
      const meta = byId[c.id];
      const all = quizzes.filter((x) => x.courseId === c.id);
      const list = all.filter((x) => !qq || String(x.title || "").toLowerCase().includes(qq) || String(c.title || "").toLowerCase().includes(qq))
        .sort((x, y) => page === "done" ? dueMs(x) - dueMs(y) : (rank[kindOf(x)] - rank[kindOf(y)] || (dueMs(x) || Infinity) - (dueMs(y) || Infinity)));
      if (qq && !list.length) return "";
      const taken = all.filter((x) => attFor(x, attempts)).length;
      const open = state.open[c.id] !== undefined ? !!state.open[c.id] : (page === "inprog" || !!qq);
      const trainers = Array.isArray(c.trainerNames) && c.trainerNames.length ? c.trainerNames.join(", ") : (c.trainerName || "");
      let right = "", sub = "";
      if (page === "done") {
        const cps = all.map((x) => scoreOf(attFor(x, attempts))).filter(Boolean).map((x) => x.pct);
        const av = cps.length ? Math.round(cps.reduce((a, b) => a + b, 0) / cps.length) : null;
        const missed = all.length - taken;
        right = all.length ? `<span class="shw-avl">Quiz average</span><span class="shw-av ${av == null ? "" : av >= 70 ? "ok" : av >= 50 ? "mid" : "bad"}">${av == null ? "—" : av + "%"}</span>` : "";
        sub = all.length ? `${taken} of ${all.length} taken${missed ? " · " + missed + " missed" : ""}` : "No quizzes in this course";
      } else {
        const tt = all.filter((x) => ["take", "soon"].includes(kindOf(x))).length;
        const ms = all.filter((x) => kindOf(x) === "missed").length;
        const w = all.length ? Math.round((taken / all.length) * 100) : 0;
        right = all.length ? `<span class="shw-pg"><span class="shw-bar2"><i style="width:${w}%"></i></span>${taken} of ${all.length} taken</span>${tt ? `<span class="shw-tg todo">${tt} to take</span>` : ms ? `<span class="shw-tg over">${ms} missed</span>` : `<span class="shw-tg ok">All done ✓</span>`}` : "";
        sub = trainers || (all.length ? plural(all.length, "quiz").replace("quizs", "quizzes") : "No quizzes yet");
      }
      const body = !all.length
        ? `<div class="shw-cempty">${page === "done" ? "This course had no quizzes." : "No quizzes yet. They appear here when your trainer publishes them."}</div>`
        : `<table class="shw-table"><colgroup><col class="w1"><col class="w2"><col class="w3"><col class="w4"><col class="w5"></colgroup><thead><tr><th>Quiz</th><th>Closes</th><th>Status</th><th>Score</th><th class="r">Action</th></tr></thead><tbody>${list.map((x) => rowHtml(x, attFor(x, attempts), page === "done")).join("")}</tbody></table>`;
      return `<section class="shw-cc${open ? " is-open" : ""}">
        <button type="button" class="shw-ch" data-qz2-tog="${esc(c.id)}" aria-expanded="${open}">
          <span class="shw-cav" style="background:${meta?.color || COLORS[0]}">${esc(initials(c.title))}</span>
          <span class="shw-ct"><b>${esc(c.title || "Course")}</b><small>${esc(sub)}</small></span>
          <span class="shw-cr">${right}<span class="shw-chev" aria-hidden="true">${open ? "▾" : "▸"}</span></span>
        </button>
        ${open ? body : ""}
      </section>`;
    };
    const cards = (page === "done" ? doneCourses : activeCourses).map(cardHtml).filter(Boolean);
    const empty = qq
      ? `<div class="shw-empty"><div>🔍</div><p>No quizzes match “${esc(state.q)}”</p><button type="button" class="shw-ab sec" data-qz2-clear>Clear search</button></div>`
      : page === "done"
        ? `<div class="shw-empty"><div>🎓</div><p>No completed courses yet</p><span>Quizzes from finished courses will appear here.</span></div>`
        : `<div class="shw-empty"><div>📭</div><p>No courses in progress</p><span>Quizzes appear here once you are enrolled in a course.</span></div>`;
    const hadFocus = document.activeElement?.matches?.("[data-qz2-q]");
    host.innerHTML = `<div class="qz2-wrap shw${opts.stale ? " is-stale" : ""}">
      <div class="shw-head"><div><h2>Quizzes</h2><p>${opts.stale ? "Updating quizzes…" : (page === "done" ? "Quizzes from your finished courses." : "Your quizzes, organised by course.")}</p></div>
        <label class="shw-in shw-hs"><span aria-hidden="true">🔍</span><input type="search" placeholder="Search quizzes…" aria-label="Search quizzes" data-qz2-q value="${esc(state.q || "")}" /></label></div>
      <div class="shw-ptabs" role="tablist">
        <button type="button" role="tab" class="shw-ptab${page === "inprog" ? " on" : ""}" data-qz2-page="inprog">📘 In-progress courses<b>${activeCourses.length}</b></button>
        <button type="button" role="tab" class="shw-ptab${page === "done" ? " on" : ""}" data-qz2-page="done">🎓 Completed courses<b>${doneCourses.length}</b></button>
      </div>
      ${page === "inprog" ? `<div class="shw-sum">
        <span class="shw-sm">❓ <b>${toTake}</b> to take</span>
        <span class="shw-sm">⛔ <b class="${missedN ? "red" : ""}">${missedN}</b> missed</span>
        <span class="shw-sm">📤 <b>${reviewN}</b> in review</span>
        <span class="shw-sm">🏅 <b>${avg == null ? "—" : avg + "%"}</b> average</span>
      </div>` : ""}
      ${cards.length ? cards.join("") : empty}
      <p class="shw-note">Times are Beirut time.</p>
    </div>`;
    const qi = host.querySelector("[data-qz2-q]");
    if (qi) {
      qi.addEventListener("input", () => { state.q = qi.value; renderQuizzesV2(opts); });
      if (hadFocus) { qi.focus(); try { qi.setSelectionRange(qi.value.length, qi.value.length); } catch (_) {} }
    }
    host.onclick = (e) => {
      const t = e.target?.closest?.("[data-qz2-page],[data-qz2-tog],[data-qz2-clear],[data-qz2-start],[data-qz2-view]");
      if (!t) return;
      if (t.hasAttribute("data-qz2-page")) { state.page = t.getAttribute("data-qz2-page"); renderQuizzesV2(opts); return; }
      if (t.hasAttribute("data-qz2-tog")) {
        const id = t.getAttribute("data-qz2-tog");
        const cur = state.open[id] !== undefined ? !!state.open[id] : (state.page !== "done" || !!String(state.q || "").trim());
        state.open[id] = !cur; renderQuizzesV2(opts); return;
      }
      if (t.hasAttribute("data-qz2-clear")) { state.q = ""; renderQuizzesV2(opts); return; }
      if (t.hasAttribute("data-qz2-start")) { opts.onStart?.(t.getAttribute("data-qz2-start")); return; }
      if (t.hasAttribute("data-qz2-view")) { opts.onView?.(t.getAttribute("data-qz2-view")); return; }
    };
    host.oninput = null;
    host.onchange = null;
    opts.onReady?.();
    return true;
  } catch (e) {
    try { console.warn("[ghz-quizzes]", e?.code || e?.message || e); } catch (_) {}
    host.innerHTML = `<div class="qz2-fail"><p>Quizzes could not load. Please refresh the page.</p><button class="btn btn-sm" type="button" data-retry>Try again</button></div>`;
    host.onclick = (ev) => { if (ev.target?.closest?.("[data-retry]")) renderQuizzesV2(opts); };
    return false;
  }
}
