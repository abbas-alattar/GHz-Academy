import { auth, db } from "./firebase-config.js?v=auth10";
import { collection, getDocs, query, where, doc, getDoc } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-auth.js";
import { renderBrowseCoursesV2 } from "./BrowseCoursesV2.js?v=free1";
import { stripCoverFields, hydrateCovers, coverMarkup } from "./coverFor.js?v=stu11-r7";
import { publicCardActions, moneyLabel, getCourseAction } from "./courseCardActions.js?v=free1";

const PUBLIC = ["Open", "Coming soon", "Closed"];

async function loadRegs(uid) {
  if (!uid) return {};
  const map = {};
  try {
    const snap = await getDocs(query(collection(db, "registrations"), where("uid", "==", uid)));
    snap.docs.forEach((d) => {
      const r = { id: d.id, ...d.data() };
      if (r.courseId) map[r.courseId] = r;
    });
  } catch (_) {}
  try {
    const snap = await getDocs(query(collection(db, "enrollments"), where("uid", "==", uid)));
    snap.docs.forEach((d) => {
      const e = d.data() || {};
      const cid = e.courseId;
      if (cid && !map[cid]) map[cid] = { courseId: cid, status: "enrolled" };
    });
  } catch (_) {}
  return map;
}

async function roleOf(user) {
  if (!user) return "guest";
  try {
    const snap = await getDoc(doc(db, "users", user.uid));
    return String(snap.exists() ? (snap.data().role || "student") : "student");
  } catch {
    return "student";
  }
}

const lpEsc = (t) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const lpState = { f: "all" };
function lpMs(v) { const t = v && typeof v.toDate === "function" ? v.toDate().getTime() : Date.parse(String(v || "").slice(0, 10) + "T00:00:00"); return Number.isFinite(t) ? t : NaN; }
function lpClock(t) { const m = String(t || "").match(/(\d{1,2}):(\d{2})/); if (!m) return ""; const h = Number(m[1]); return ((h % 12) || 12) + (m[2] !== "00" ? ":" + m[2] : "") + " " + (h < 12 ? "AM" : "PM"); }
function lpSched(c) {
  const raw = Array.isArray(c.days) ? c.days : String(c.days || "").split(/[\s,·/]+/);
  const days = raw.filter(Boolean).map((d) => String(d).slice(0, 1).toUpperCase() + String(d).slice(1, 3).toLowerCase()).join(" & ");
  const tt = String(c.sessionTime || "").split(/\s*[-–]\s*/);
  const time = tt[0] ? lpClock(tt[0]) + (tt[1] ? " – " + lpClock(tt[1]) : "") : "";
  return [days, time ? time + " (Beirut)" : ""].filter(Boolean).join(" · ");
}
function lpBadgeHtml(t) {
  const i = String(t).indexOf(" · ");
  return i < 0 ? "<b>" + lpEsc(t) + "</b>" : "<b>" + lpEsc(t.slice(0, i)) + "</b><small>" + lpEsc(t.slice(i + 3)) + "</small>";
}
function lpWhen(c) {
  const st = lpMs(c.startDate); const today = new Date(); today.setHours(0, 0, 0, 0);
  if (!Number.isFinite(st)) return { badge: "Scheduled", line: "Dates to be announced", soon: true };
  const d = Math.round((st - today.getTime()) / 86400000);
  const nice = new Date(st).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  if (d > 0) return { badge: d === 1 ? "Scheduled · Starts tomorrow" : "Scheduled · Starts in " + d + " days", line: "Starts " + nice, soon: true };
  if (d === 0) return { badge: "Scheduled · Starts today", line: "Starts " + nice, soon: true };
  return { badge: "Ongoing · Open to join", line: "Started " + nice, soon: false };
}
function lpCard(c, ctx) {
  const w = lpWhen(c);
  const act = getCourseAction(c, { ...ctx, forDetails: false });
  const pri = act.disabled ? `<button class="lp-btn lp-pri" disabled>${lpEsc(act.label)}</button>` : `<a class="lp-btn lp-pri" href="${lpEsc(act.href)}">${lpEsc(act.label)}</a>`;
  const desc = String(c.short || c.summary || "").trim() || "See the course page for the full outline, trainers and schedule.";
  const price = moneyLabel(c) || "Free";
  const sched = lpSched(c);
  const names = Array.isArray(c.trainerNames) ? c.trainerNames.filter(Boolean) : (c.trainerName ? [String(c.trainerName)] : []);
  const tr = names.length ? (names.length > 1 ? names[0] + " +" + (names.length - 1) : names[0]) : "";
  const seatsN = Number(c.seats) || 0;
  const taken = Number.isFinite(Number(c.enrolledCount)) && c.enrolledCount !== undefined && c.enrolledCount !== null ? Number(c.enrolledCount) : null;
  const seatTxt = seatsN > 0 ? (taken === null ? `Limited to ${seatsN} seat${seatsN === 1 ? "" : "s"}` : (seatsN - taken <= 0 ? "Full" : `${seatsN - taken} seat${seatsN - taken === 1 ? "" : "s"} left`)) : "";
  return `<article class="lp-card">
    <a class="lp-cv" href="./course.html?id=${encodeURIComponent(c.slug || c.id)}" aria-label="${lpEsc(c.title || "Course")}">${coverMarkup(c, "lp-cover")}<span class="lp-badge ${w.soon ? "soon" : "on"}">${lpBadgeHtml(w.badge)}</span></a>
    <div class="lp-b">
      ${c.level ? `<span class="lp-lvl">${lpEsc(c.level)}</span>` : ""}
      <h3><a href="./course.html?id=${encodeURIComponent(c.slug || c.id)}">${lpEsc(c.title || "Course")}</a></h3>
      <p class="lp-desc">${lpEsc(desc)}</p>
      <ul class="lp-meta"><li><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>${lpEsc(w.line)}</li>
        ${sched ? `<li><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>${lpEsc(sched)}</li>` : ""}
        ${tr ? `<li><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 20c.8-4 3.4-6 7-6s6.2 2 7 6"/></svg>${lpEsc(tr)}</li>` : ""}
        <li><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="12" rx="2.5"/><path d="M8 21h8M12 17v4"/></svg>Live online${seatTxt ? ` · ${seatTxt}` : ""}</li></ul>
      <div class="lp-foot"><span class="lp-price">${lpEsc(price)}</span><span class="lp-acts"><a class="lp-btn lp-gh" href="./course.html?id=${encodeURIComponent(c.slug || c.id)}">Details</a>${pri}</span></div>
    </div>
  </article>`;
}
function paint(host, list, ctx) {
  if (!host) return;
  const open = list.filter((c) => c.status === "Open" || c.status === "Coming soon");
  const closedN = list.length - open.length;
  const soon = open.filter((c) => lpWhen(c).soon), ongoing = open.filter((c) => !lpWhen(c).soon);
  const order = (a, b) => (lpWhen(b).soon - lpWhen(a).soon) || ((lpMs(a.startDate) || 9e15) - (lpMs(b.startDate) || 9e15));
  const pick = (lpState.f === "soon" ? soon : lpState.f === "ongoing" ? ongoing : open).slice().sort(order).slice(0, 6);
  const chip = (id, label, n) => `<button type="button" class="lp-chip${lpState.f === id ? " on" : ""}" data-lpf="${id}">${label}<b>${n}</b></button>`;
  const bar = document.getElementById("lpBar");
  if (bar) bar.innerHTML = open.length ? chip("all", "All open", open.length) + chip("soon", "Scheduled", soon.length) + chip("ongoing", "Ongoing", ongoing.length) : "";
  const more = document.getElementById("lpMore");
  if (more) more.textContent = closedN > 0 ? closedN + " more course" + (closedN === 1 ? "" : "s") + " with registration closed on the courses page." : "";
  host.className = "lp-grid";
  host.innerHTML = pick.length ? pick.map((c) => lpCard(c, ctx)).join("")
    : `<div class="lp-empty"><b>No courses open for registration right now.</b><span>New courses are added regularly — check all courses or register your interest below.</span></div>`;
  hydrateCovers(host);
}
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest("[data-lpf]");
  if (!b) return;
  lpState.f = b.dataset.lpf;
  if (window.__lpRepaint) window.__lpRepaint();
});

try {
  const grid = document.getElementById("courseGrid");
  const filters = document.getElementById("filters");
  const sub = document.getElementById("coursesSub");
  const openLabel = document.getElementById("openRegLabel");
  if (filters) filters.hidden = true;

  let list = [];
  try {
    const snap = await getDocs(query(collection(db, "courses"), where("status", "in", PUBLIC)));
    list = snap.docs.map((d) => stripCoverFields({ id: d.id, ...d.data() }))
      .filter((c) => PUBLIC.includes(c.status));
    try { console.log("[ghz-courses] loaded", list.length); } catch {}
  } catch (err) {
    try { console.log("[ghz-courses] error", err?.code, err?.message); } catch {}
    if (grid) {
      grid.innerHTML = `<div class="pc1-err"><p>Could not load courses. Retry</p><button type="button" class="pc1-btn pri" id="landRetry">Retry</button></div>`;
      document.getElementById("landRetry")?.addEventListener("click", () => location.reload());
    }
    throw err;
  }

  // "Next course starting" strip: the soonest course that is still open for registration.
  try {
    const box = document.getElementById("nextCourse");
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const ms = (v) => { const t = v && typeof v.toDate === "function" ? v.toDate().getTime() : Date.parse(String(v || "").slice(0, 10) + "T00:00:00"); return Number.isFinite(t) ? t : NaN; };
    const open = list.filter((c) => c.status === "Open" || c.status === "Coming soon");
    const upcoming = open.filter((c) => ms(c.startDate) >= today.getTime()).sort((x, y) => ms(x.startDate) - ms(y.startDate));
    const pick = upcoming[0] || open[0];
    if (box && pick) {
      const esc = (t) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
      const st = ms(pick.startDate);
      const days = Number.isFinite(st) ? Math.round((st - today.getTime()) / 86400000) : null;
      const when = Number.isFinite(st) ? new Date(st).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" }) : "Dates to be announced";
      const tm = String(pick.sessionTime || "").match(/(\d{1,2}):(\d{2})/);
      const time = tm ? ((Number(tm[1]) % 12) || 12) + ":" + tm[2] + " " + (Number(tm[1]) < 12 ? "AM" : "PM") + " (Beirut)" : "";
      const trainers = Array.isArray(pick.trainerNames) ? pick.trainerNames.join(", ") : String(pick.trainerName || "");
      const label = days == null ? "Open for registration" : (days <= 0 ? "Starting now" : days === 1 ? "Starts tomorrow" : days <= 30 ? "Starts in " + days + " days" : "Next course");
      const seats = Number(pick.seats) > 0 ? " · " + Number(pick.seats) + " seats" : "";
      const ic = (p) => '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
      const seatsTxt = Number(pick.seats) > 0 ? Number(pick.seats) + " seats" : "";
      box.innerHTML = `<div class="nx-cv">${coverMarkup(pick, "nx-cover")}<button type="button" class="nx-x" aria-label="Close">\u2715</button><span class="nx-k"><i></i>${esc(label)}</span></div>
        <div class="nx-b"><div class="nx-kk">Next course</div><div class="nx-tt">${esc(pick.title || "Course")}</div>
          <div class="nx-m"><span>${ic('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>')}${esc(when)}${time ? " \u00b7 " + esc(time) : ""}</span>${trainers || seatsTxt ? `<span>${ic('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>')}${esc([trainers, seatsTxt].filter(Boolean).join(" \u00b7 "))}</span>` : ""}</div>
          <div class="nx-row"><div class="nx-price"><small>Fee</small><b>${esc(moneyLabel(pick) || "Free")}</b></div>
          <div class="nx-acts"><a class="nx-gh" href="./course.html?id=${encodeURIComponent(pick.slug || pick.id)}">Details</a><a class="nx-pri" href="./login.html?tab=signup&course=${encodeURIComponent(pick.id)}">Register now</a></div></div></div>
        <div class="nx-bar"><i></i></div>`;
      // shown 2 seconds after the first page load, for 7 seconds; after that at most once an hour
      const HOUR = 60 * 60 * 1000, KEY = "ghz-next-course-last";
      const hide = () => { box.classList.remove("nx-show"); box.classList.add("nx-out"); setTimeout(() => { box.hidden = true; }, 500); };
      const readLast = () => { try { return Number(localStorage.getItem(KEY) || 0) || 0; } catch (_) { return 0; } };
      const writeLast = () => { try { localStorage.setItem(KEY, String(Date.now())); } catch (_) {} };
      const present = () => {
        writeLast();
        box.classList.remove("nx-out");
        box.hidden = false;
        try {
          const tr = document.querySelector(".h-trust");
          if (window.innerWidth <= 600 && tr && window.scrollY < 80) {
            const r = tr.getBoundingClientRect();
            if (r.bottom > 0) { box.style.top = Math.round(Math.max(72, Math.min(r.bottom + 12, window.innerHeight - 175))) + "px"; box.style.bottom = "auto"; }
          }
        } catch (_) {}
        box.classList.add("nx-show");
        const t = setTimeout(hide, 7000);
        box.querySelector(".nx-x")?.addEventListener("click", () => { clearTimeout(t); hide(); }, { once: true });
        setTimeout(() => { try { present(); } catch (_) {} }, HOUR);
      };
      const since = Date.now() - readLast();
      if (since >= HOUR) setTimeout(present, Math.max(0, 2000 - performance.now()));
      else setTimeout(() => { try { present(); } catch (_) {} }, HOUR - since);
      hydrateCovers(box);
    }
  } catch (_) {}

  const openCount = list.filter((c) => c.status === "Open" || c.status === "Coming soon").length;
  if (openLabel) openLabel.hidden = openCount < 1;
  if (sub) {
    if (openCount < 1) sub.textContent = "Build your knowledge from wireless fundamentals to advanced telecom engineering applications.";
    else sub.textContent = openCount === 1
      ? "Build your knowledge from wireless fundamentals to advanced telecom engineering applications. One course is open for registration."
      : `Build your knowledge from wireless fundamentals to advanced telecom engineering applications. ${openCount} courses are open for registration.`;
  }

  const t0 = performance.now();
  const ctx = { role: "guest", user: null, authReady: false, regsReady: false, regsByCourse: {}, checkingTimedOut: false };
  window.__lpRepaint = () => paint(grid, list, ctx);
  paint(grid, list, ctx);
  try { console.log("[ghz-reg] cards", list.length, Math.round(performance.now() - t0)); } catch {}
  if (!document.getElementById("pc1Modal")) {
    const m = document.createElement("div");
    m.id = "pc1Modal"; m.className = "pc1-modal"; m.hidden = true;
    document.body.appendChild(m);
  }
  grid?.addEventListener("click", async (ev) => {
    const a = ev.target?.closest("[data-view]");
    if (!a) return;
    ev.preventDefault();
    const id = a.getAttribute("data-view");
    if (!id) return;
    location.href = "./course.html?id=" + encodeURIComponent(id);
  });
  const want = new URLSearchParams(location.search).get("course");
  if (want) {
    const { openModal, applyCourseParam } = await import("./PublicCoursesV1.js?v=free2");
    const c = list.find((x) => String(x.id) === want || String(x.slug || "").toLowerCase() === want.toLowerCase() || String(x.title || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") === want.toLowerCase());
    if (c) location.replace("./course.html?id=" + encodeURIComponent(c.slug || c.id));
    else applyCourseParam(false);
  }

  onAuthStateChanged(auth, async (user) => {
    ctx.user = user || null;
    ctx.authReady = true;
    try { console.log("[ghz-reg] auth", user || null, Math.round(performance.now() - t0)); } catch {}
    ctx.role = user ? "student" : "guest";
    ctx.regsByCourse = {};
    ctx.regsReady = !user;
    ctx.checkingTimedOut = false;
    paint(grid, list, ctx);
    try { console.log("[ghz-reg] cards", list.length, Math.round(performance.now() - t0)); } catch {}
    if (!user) return;
    try {
      ctx.role = await roleOf(user);
    } catch { ctx.role = "student"; }
    if (ctx.role !== "student") {
      ctx.regsReady = true;
      paint(grid, list, ctx);
      return;
    }
    const once = loadRegs(user.uid);
    const timed = Promise.race([once, new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 4000))]);
    try {
      ctx.regsByCourse = await timed;
      ctx.regsReady = true;
    } catch {
      ctx.checkingTimedOut = true;
      ctx.regsReady = false;
      once.then((m) => { ctx.regsByCourse = m; ctx.regsReady = true; ctx.checkingTimedOut = false; paint(grid, list, ctx); }).catch(() => {});
    }
    paint(grid, list, ctx);
    try { console.log("[ghz-reg] cards", list.length, Math.round(performance.now() - t0)); } catch {}
  });
} catch (err) {
  console.error(err);
  const grid = document.getElementById("courseGrid");
  if (grid) grid.innerHTML = `<p class="empty-courses">Courses are temporarily unavailable</p>`;
}
