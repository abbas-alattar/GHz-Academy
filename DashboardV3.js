import { createElement as e, useEffect, useMemo, useState, Component } from "https://esm.sh/react@18.3.1";
import { createRoot } from "https://esm.sh/react-dom@18.3.1/client";
import { onDashData, loadStudentDash, asArray, asObject, ensureSectionData, getEnrolledCourses, getActiveCourses, getCompletedCourses, enrollmentsReady, datasetStatus, getCourseResult } from "./student-dash-data.js?v=stu11-r2q";
import { getFirstName } from "./displayName.js";
import { getReadSet, unreadCount, onAnnouncementReads, loadAnnouncementReads, annTimeAgo } from "./announcementReads.js?v=stu7";
import { db } from "./firebase-config.js?v=auth10";
import { getDoc, doc, collection, query, where, getDocs } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";
import { attendancePct, gradeCalc, formatScore } from "./gradeCalc.js?v=r4qg";
import { sessionStatus } from "./sessionStatus.js";

class Boundary extends Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err, info) {
    try { console.error("[ghz-perf] dashboard error", err, err?.stack, info?.componentStack); } catch (_) {}
  }
  render() {
    if (this.state.err) {
      const code = this.state.err?.code || this.state.err?.message || String(this.state.err);
      return e("div", { className: this.props.card ? "dv3-card" : "dv3-fail" },
        e("p", { className: "banner" }, this.props.card ? "Could not load" : "Dashboard could not load"),
        this.props.card ? null : e("p", { className: "banner" }, String(code)),
        e("button", { type: "button", className: "btn btn-sm", onClick: () => { this.setState({ err: null }); try { loadStudentDash(true); } catch (_) {} } }, "Try again")
      );
    }
    return this.props.children;
  }
}
function CardBound({ children }) {
  return e(Boundary, { card: true }, children);
}

const firstName = (data) => getFirstName(data?.user || { name: data?.name });
const greet = (d) => { const h = d.getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; };
const fmtDate = (d) => d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
const titleOf = (data, id) => (data.courses && data.courses[id]?.title) || data.enrollments.find((x) => x.courseId === id)?.courseTitle || id;
const hue = (s) => {
  let h = 0; String(s || "").split("").forEach((c) => { h = (h * 31 + c.charCodeAt(0)) % 360; });
  return `linear-gradient(145deg, hsl(${h},70%,38%), hsl(${(h+40)%360},80%,52%))`;
};
function ico(d) {
  return e("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "#FFFFFF", "stroke-width": "1.8", width: "22", height: "22" },
    e("path", { d, "stroke-linecap": "round", "stroke-linejoin": "round" })
  );
}
function localYmd(d) {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function dueLocal(raw) {
  const s = String(raw || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return "";
  return s;
}
function localPartsMs(dateStr, timeStr) {
  const d = String(dateStr || "").slice(0, 10);
  const m = d.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return NaN;
  const t = String(timeStr || "00:00").trim();
  const parts = (t.length >= 5 ? t : "00:00").split(":");
  const hh = Number(parts[0]) || 0;
  const mm = Number(parts[1]) || 0;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), hh, mm, 0).getTime();
}
function colonTime(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (/^\d{1,2}:\d{2}/.test(s)) {
    const [h, m] = s.split(":");
    return String(Number(h) || 0).padStart(2, "0") + ":" + String(m).slice(0, 2).padStart(2, "0");
  }
  const digits = s.replace(/\D/g, "");
  if (digits.length >= 3 && digits.length <= 4) {
    const p = digits.padStart(4, "0");
    return p.slice(0, 2) + ":" + p.slice(2);
  }
  return s;
}
function pad2(n) { return String(Math.max(0, Math.floor(n))).padStart(2, "0"); }
function fmtClassWhen(dateStr, timeStr) {
  const d = String(dateStr || "").slice(0, 10);
  const m = d.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const t = colonTime(timeStr);
  if (!m) return t;
  const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
  const day = dt.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  return t ? day + ", " + t : day;
}
function ClockCd({ startMs, endMs, nowMs }) {
  if (!Number.isFinite(startMs)) return null;
  const end = Number.isFinite(endMs) && endMs > startMs ? endMs : startMs + 90 * 60000;
  if (nowMs >= startMs && nowMs < end) return e("div", { className: "dv3-cd-live" }, "Live now");
  const left = startMs - nowMs;
  if (left <= 0 || left < 60000) return e("div", { className: "dv3-cd-live" }, "Starting now");
  const days = Math.floor(left / 86400000);
  const hours = Math.floor((left % 86400000) / 3600000);
  const mins = Math.floor((left % 3600000) / 60000);
  const box = (v, lab) => e("b", null, v, e("span", null, lab));
  const colon = e("i", { className: "dv3-cd-colon", "aria-hidden": "true" }, ":");
  if (days < 1) {
    return e("div", { className: "dv3-cd", "aria-label": "Hours / Min" }, box(pad2(hours), "Hours"), colon, box(pad2(mins), "Min"));
  }
  return e("div", { className: "dv3-cd", "aria-label": "Days Hours Min" }, box(String(days), "Days"), colon, box(pad2(hours), "Hours"), colon, box(pad2(mins), "Min"));
}
function getPendingHomework(data, now) {
  const today = localYmd(now);
  const activeIds = new Set(Object.values(asObject(data.courses)).filter((c) => c.status !== "Completed").map((c) => c.id));
  const submitted = new Set(asArray(data.submissions).map((s) => s.assignmentId));
  const open = asArray(data.assignments).filter((a) => {
    if (String(a.status || "Published") !== "Published") return false;
    if (!activeIds.has(a.courseId)) return false;
    if (submitted.has(a.id)) return false;
    return true;
  });
  const pending = open.filter((a) => {
    const d = dueLocal(a.dueDate);
    return !d || d >= today;
  }).sort((a, b) => dueLocal(a.dueDate).localeCompare(dueLocal(b.dueDate)));
  const overdue = open.filter((a) => {
    const d = dueLocal(a.dueDate);
    return d && d < today;
  });
  const weekEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7);
  const weekKey = localYmd(weekEnd);
  const thisWeek = pending.filter((a) => {
    const d = dueLocal(a.dueDate);
    return d && d >= today && d <= weekKey;
  });
  return { pending, overdue, thisWeek };
}
function getPendingQuizzes(data, now) {
  const today = localYmd(now);
  const activeIds = new Set(Object.values(data.courses || {}).filter((c) => c.status !== "Completed").map((c) => c.id));
  const taken = new Set(asArray(data.quizAttempts).map((a) => a.quizId));
  return asArray(data.quizzes).filter((q) => {
    if (String(q.status || "Published") !== "Published") return false;
    if (!activeIds.has(q.courseId)) return false;
    if (taken.has(q.id)) return false;
    const close = dueLocal(q.closeDate || q.dueDate || q.closesAt);
    if (close && close < today) return false;
    return true;
  }).sort((a, b) => dueLocal(a.dueDate || a.closeDate).localeCompare(dueLocal(b.dueDate || b.closeDate)));
}
function Count({ value, suffix }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (value === "—" || value == null) { setN(value); return; }
    const t = Number(value); if (!Number.isFinite(t)) { setN(value); return; }
    const t0 = performance.now();
    let raf;
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / 800);
      setN(Math.round(t * p));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return e("strong", null, n == null || n === "—" ? n : String(n) + (suffix || ""));
}

async function freshResult(uid, courseId, course) {
  try {
    const { resultFromStored } = await import("./gradeCalc.js?v=r4qg");
    const [sc, gs] = await Promise.all([
      getDoc(doc(db, "gradeSchemes", courseId)),
      getDoc(doc(db, "gradeScores", uid + "_" + courseId))
    ]);
    if (!sc.exists()) return null;
    const res = resultFromStored(sc.data() || {}, gs.exists() ? gs.data() : null, course?.status || "Completed");
    const avg = Number(res.avg);
    if (res.unpublished || res.missing || !Number.isFinite(avg)) return { status: "unpublished", unpublished: true };
    return { status: res.passed ? "passed" : "failed", avg, passed: res.passed === true };
  } catch (_) { return null; }
}
function sdbIco(d) {
  return e("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "1.8", width: "20", height: "20", "aria-hidden": "true" },
    e("path", { d, "stroke-linecap": "round", "stroke-linejoin": "round" }));
}
function ensureCss() {
  if (document.getElementById("sdb-css")) return;
  const link = document.createElement("link");
  link.id = "sdb-css";
  link.rel = "stylesheet";
  link.href = "./StudentDashboard.css?v=r4";
  document.head.appendChild(link);
}
const shortDayOld = (ymd) => {
  const p = String(ymd || "").slice(0, 10).split("-").map(Number);
  if (p.length < 3 || !p[0]) return "";
  return new Date(p[0], p[1] - 1, p[2]).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
};
const ymdDate = (ymd) => { const p = String(ymd || "").slice(0, 10).split("-").map(Number); return p.length === 3 && p[0] ? new Date(p[0], p[1] - 1, p[2]) : null; };
const usDay = (ymd) => { const d = ymdDate(ymd); return d ? d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) : ""; };
const usTime = (raw) => { const t = colonTime(raw); if (!t) return ""; const [h, m] = t.split(":").map(Number); if (!Number.isFinite(h)) return ""; return ((h % 12) || 12) + ":" + String(m || 0).padStart(2, "0") + " " + (h < 12 ? "AM" : "PM"); };
const usWhen = (ymd, raw) => [usDay(ymd), usTime(raw)].filter(Boolean).join(" · ");
const shortCourse = (t) => {
  const w = String(t || "").trim().split(/\s+/).filter(Boolean);
  if (!w.length) return "";
  if (w.join(" ").length <= 14) return w.join(" ");
  if (w[0].length <= 3 && w[1]) return w[0] + " " + w[1].slice(0, 3) + ".";
  return w[0].length > 10 ? w[0].slice(0, 10) + "." : w[0];
};
const midCourse = (t) => {
  const w = String(t || "").trim().split(/\s+/).filter(Boolean);
  if (w.length <= 2) return w.join(" ");
  return /^(for|of|and|to|in|the|on|with|&)$/i.test(w[1]) ? w[0] : w.slice(0, 2).join(" ");
};
const nb = (t) => String(t || "").replace(/ /g, "\u00a0");
const shortDay = (ymd) => usDay(ymd);
const plural = (n, one, many) => n + " " + (n === 1 ? one : many);

function Dash({ onClassic }) {
  const [data, setData] = useState(null);
  const [now, setNow] = useState(() => new Date());
  const [avg, setAvg] = useState({ pct: null, n: 0, byId: {} });
  const [certs, setCerts] = useState([]);
  const [, setReadTick] = useState(0);
  useEffect(() => { ensureCss(); return onDashData(setData); }, []);
  useEffect(() => { ensureSectionData(["enrollments", "registrations", "catalog", "sessions", "assignments", "quizzes", "attendance", "submissions", "quizAttempts"]).catch(() => loadStudentDash(false)); }, []);
  useEffect(() => {
    const uid0 = data?.user?.uid || data?.user?.id;
    if (uid0) loadAnnouncementReads(uid0);
  }, [data?.user?.uid || data?.user?.id]);
  useEffect(() => onAnnouncementReads(() => setReadTick((n) => n + 1)), []);
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (!window.matchMedia("(max-width: 767px)").matches) return;
    const w = window.innerWidth;
    document.querySelectorAll(".dv3 *").forEach((el) => {
      try {
        if (el.getBoundingClientRect().width > w + 1) console.log("[ghz-overflow]", el.className, el.getBoundingClientRect().width);
      } catch (_) {}
    });
  });
  const doneKey = data?.user ? Object.values(data.courses || {}).filter((c) => c.status === "Completed").map((c) => c.id).sort().join(",") : "";
  const readyNow = !!(data?.user && data.status === "ready");
  useEffect(() => {
    if (!readyNow) return;
    let live = true;
    (async () => {
      const uid = data.user.uid;
      try {
        const snap = await getDocs(query(collection(db, "certificates"), where("uid", "==", uid)));
        if (live) setCerts(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      } catch (_) { if (live) setCerts([]); }
      const avgs = [];
      const byId = {};
      const courses = data.courses || {};
      // Read each completed course's grades fresh (same as the Grades page), not from older saved data.
      await Promise.all(Object.keys(courses).filter((id) => courses[id].status === "Completed").map(async (id) => {
        let rec = await freshResult(uid, id, courses[id]);
        if (!rec) { try { rec = await getCourseResult(id); } catch (_) { rec = { status: "loading" }; } }
        if (rec.status === "loading") { byId[id] = { pending: true }; return; }
        if (rec.status === "unpublished" || rec.unpublished) { byId[id] = { pending: true, unpublished: true }; return; }
        byId[id] = { pending: false, avg: rec.avg, passed: rec.passed };
        if (Number.isFinite(Number(rec.avg))) avgs.push(Number(rec.avg));
      }));
      if (!live) return;
      setAvg({ pct: avgs.length ? Math.round((avgs.reduce((a, b) => a + b, 0) / avgs.length) * 10) / 10 : null, n: avgs.length, byId });
    })();
    return () => { live = false; };
  }, [readyNow, doneKey, data?.user?.uid]);

  const enrolledList = getEnrolledCourses(data || {});
  const enSt = datasetStatus("enrollments");
  const dashFresh = enSt === "ready" && datasetStatus("sessions") === "ready" && datasetStatus("assignments") === "ready" && datasetStatus("quizzes") === "ready";
  const dashReady = dashFresh || (enrolledList.length && (enSt === "stale" || enSt === "ready"));
  if (!data || !dashReady) {
    return e("div", { className: "dv3" },
      e("h2", { style: { margin: "0 0 16px", fontSize: "28px" } }, "Dashboard"),
      e("div", { className: "stu-shimmer", style: { minHeight: "88px", borderRadius: "16px", marginBottom: "12px" } }),
      e("div", { className: "dv3-stats" },
        e("div", { className: "stu-shimmer", style: { minHeight: "88px", borderRadius: "16px" } }),
        e("div", { className: "stu-shimmer", style: { minHeight: "88px", borderRadius: "16px" } }),
        e("div", { className: "stu-shimmer", style: { minHeight: "88px", borderRadius: "16px" } }),
        e("div", { className: "stu-shimmer", style: { minHeight: "88px", borderRadius: "16px" } })
      ),
      e("div", { className: "stu-shimmer", style: { minHeight: "180px", borderRadius: "16px", marginTop: "16px" } })
    );
  }

  const submissions = asArray(data.submissions);
  const quizAttempts = asArray(data.quizAttempts);
  const sessionsList = asArray(data.sessions);
  const assignments = asArray(data.assignments);
  const quizzes = asArray(data.quizzes);
  const announcements = asArray(data.announcements);
  const attendanceList = asArray(data.attendance);
  const enrollments = enrolledList.length ? enrolledList.map((c) => ({ courseId: c.id, courseTitle: c.title })) : asArray(data.enrollments);
  const subIds = new Set(submissions.map((s) => s.assignmentId));
  const attIds = new Set(quizAttempts.map((a) => a.quizId));
  const hw = getPendingHomework(data, now);
  const qzOpen = getPendingQuizzes(data, now);
  const hwOpen = hw.pending;
  const weekDue = hw.thisWeek.length;
  const uid = data.user?.uid || data.user?.id;
  const coursesMap = data.courses || {};
  const activeForAtt = Object.values(coursesMap).filter((c) => String(c.status) !== "Completed");
  const activeAttIds = new Set(activeForAtt.map((c) => c.id));
  const attRecs = attendanceList.filter((a) => a.status && activeAttIds.has(a.courseId));
  const attAuto = attendancePct("", uid, { attendance: attRecs, sessions: sessionsList }).pct;
  const attPct = attAuto == null ? "—" : Math.round(attAuto);
  const recs = attRecs;
  const den = recs.filter((r) => r.status !== "excused").length;
  const courseIds = data.courseIds || Object.keys(data.courses || {});
  const unreadN = unreadCount(uid, announcements, courseIds);
  const latestAnn = [...announcements].sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0))[0];
  const latestAgo = latestAnn?.createdAt?.toMillis ? annTimeAgo(latestAnn.createdAt.toMillis()) : "";
  const nextHw = hwOpen.filter((a) => a.dueDate).sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))[0];
  const nextQz = qzOpen.filter((q) => q.dueDate).sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))[0];
  const nextHwDay = nextHw ? new Date(nextHw.dueDate).toLocaleDateString(undefined, { weekday: "long" }) : "—";
  const qzDays = nextQz ? Math.max(0, Math.ceil((new Date(nextQz.dueDate) - now) / 86400000)) : null;

  const activeIdsNext = new Set(getActiveCourses(data || {}).map((c) => c.id));
  const sessions = sessionsList.filter((s) => {
    if (s.courseId && !activeIdsNext.has(s.courseId)) return false;
    const st = sessionStatus(s, now, data); return st === "Upcoming" || st === "In progress";
  })
    .map((s) => ({ s, t: localPartsMs(s.date, s.startTime) }))
    .filter((x) => Number.isFinite(x.t))
    .sort((a, b) => a.t - b.t);
  const nextClass = sessions[0];

  const active = getActiveCourses(data || {});
  const done = getCompletedCourses(data || {});
  const att100 = den > 0 && attPct === 100;
  const firstDone = done.length >= 1;
  const onTime = hwOpen.length === 0 && assignments.length > 0;

  const goHash = (hash) => (ev) => { if (ev) { ev.preventDefault(); ev.stopPropagation(); } location.hash = hash; };

  const spark = recs.slice(-8).map((r, i) => e("i", { key: i, style: { height: (r.status === "present" ? 20 : r.status === "late" ? 12 : 6) + "px" } }));

  // ---- Next 7 days (today first) ----
  const todayKey = localYmd(now);
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    return { d, key: localYmd(d), on: i === 0 };
  });
  const lastKey = days[6].key;
  const inWeek = (k) => k && k >= todayKey && k <= lastKey;
  const events = [];
  sessionsList.forEach((s) => {
    const k = String(s.date || "").slice(0, 10);
    if (!inWeek(k) || s.status === "Cancelled" || (s.courseId && !activeIdsNext.has(s.courseId))) return;
    const st = sessionStatus(s, now, data);
    if (st === "Completed") return;
    const t = String(s.title || "").trim();
    const order = sessionsList.filter((x) => x.courseId === s.courseId && x.status !== "Cancelled").map((x) => String(x.date || "").slice(0, 10) + "T" + (colonTime(x.startTime) || "00:00") + "#" + x.id).sort();
    const num = order.indexOf(k + "T" + (colonTime(s.startTime) || "00:00") + "#" + s.id) + 1;
    const label = t && !/^session( \d+)?$/i.test(t) ? t : (num > 0 ? "Session " + num : "Class");
    events.push({ key: k, kind: "cl", sort: k + "T" + (colonTime(s.startTime) || "00:00"), title: midCourse(titleOf(data, s.courseId) || "Class") + " · " + label, side: usTime(s.startTime), href: "#schedule" });
  });
  hw.pending.forEach((a) => {
    const k = dueLocal(a.dueDate);
    if (!inWeek(k)) return;
    events.push({ key: k, kind: "hw", sort: k + "T23:58", title: (a.title || "Homework") + " due", side: shortCourse(titleOf(data, a.courseId)), href: "#homework/" + a.id });
  });
  qzOpen.forEach((q) => {
    const k = dueLocal(q.closeDate || q.dueDate || q.closesAt);
    if (!inWeek(k)) return;
    events.push({ key: k, kind: "qz", sort: k + "T23:59", title: (q.title || "Quiz") + " closes", side: shortCourse(titleOf(data, q.courseId)), href: "#quiz/" + q.id });
  });
  events.sort((x, y) => x.sort.localeCompare(y.sort));
  const dayHas = (k, kind) => events.some((ev) => ev.key === k && ev.kind === kind);

  // ---- To do ----
  const thisWeekTodo = events.filter((ev) => ev.kind !== "cl").length + hw.overdue.length;
  const subtitle = fmtDate(now) + " · " + (thisWeekTodo ? plural(thisWeekTodo, "thing", "things") + " to do this week" : (hwOpen.length || qzOpen.length ? plural(hwOpen.length + qzOpen.length, "item", "items") + " open" : "You're all caught up"));
  const nextHwDue = nextHw ? shortDay(dueLocal(nextHw.dueDate)) : "";
  const firstQz = qzOpen[0];
  const qzClose = firstQz ? shortDay(dueLocal(firstQz.closeDate || firstQz.dueDate || firstQz.closesAt)) : "";
  const tiles = [];
  if (hwOpen.length || hw.overdue.length) tiles.push({ k: "hw", n: hwOpen.length + hw.overdue.length, l: "Homework due" + (nextHwDue ? " · " + nb(nextHwDue) : ""), warn: hw.overdue.length ? plural(hw.overdue.length, "overdue", "overdue") : "", href: "#homework", go: "Open" });
  if (qzOpen.length) tiles.push({ k: "qz", n: qzOpen.length, l: (qzOpen.length === 1 ? "Quiz open" : "Quizzes open") + (qzClose ? " · closes\u00a0" + nb(qzClose.split(",")[0]) : ""), href: "#quizzes", go: "Start" });
  if (unreadN) tiles.push({ k: "an", n: unreadN, l: "Unread announcement" + (unreadN === 1 ? "" : "s") + (latestAgo ? " · latest\u00a0" + nb(latestAgo) : ""), href: "#announcements", go: "Read" });
  const showAtt = attPct !== "—" && activeForAtt.length > 0;
  if (tiles.length && showAtt) tiles.push({ k: "at", n: attPct + "%", l: "Attendance", href: "#attendance" });
  const tileIco = { hw: "M14 3H6v18h12V8l-4-5z M14 3v5h5", qz: "M12 17h.01 M9.1 9a3 3 0 115.8 1c0 2-3 2-3 4 M12 21a9 9 0 110-18 9 9 0 010 18z", an: "M3 11v2h2l8 5V6L5 11H3z M18 8a4 4 0 010 8", at: "M9 12l2 2 4-4 M12 21a9 9 0 110-18 9 9 0 010 18z" };

  // ---- Grades summary ----
  const gradeVals = Object.values(avg.byId || {});
  const passedN = gradeVals.filter((g) => !g.pending && g.passed === true).length;
  const failedN = gradeVals.filter((g) => !g.pending && g.passed === false).length;

  const nextTitle = nextClass ? titleOf(data, nextClass.s.courseId) || "Class session" : "";
  const nextSessLabel = (() => {
    if (!nextClass) return "";
    const list = sessionsList.filter((s) => s.courseId === nextClass.s.courseId && s.status !== "Cancelled")
      .map((s) => ({ s, t: localPartsMs(s.date, s.startTime) })).filter((x) => Number.isFinite(x.t)).sort((x, y) => x.t - y.t);
    const idx = list.findIndex((x) => x.s === nextClass.s);
    return idx >= 0 && list.length > 1 ? "Session " + (idx + 1) + " of " + list.length : "";
  })();

  const navCounts = { homework: hwOpen.length + hw.overdue.length, quizzes: qzOpen.length };
  try {
    Object.entries(navCounts).forEach(([key, n]) => {
      document.querySelectorAll('.side nav a[data-view="' + key + '"]').forEach((a) => {
        let b = a.querySelector(".sdb-navb");
        if (!n) { if (b) b.remove(); return; }
        if (!b) { b = document.createElement("span"); b.className = "sdb-navb"; a.appendChild(b); }
        b.textContent = String(n);
      });
    });
  } catch (_) {}
  return e("div", { className: "sdb" },
    dashFresh ? null : e("p", { className: "sdb-note" }, "Updating dashboard…"),
    e("section", { className: "sdb-hero" },
      e("div", { className: "sdb-hero-l" },
        e("h2", null, firstName(data) ? greet(now) + ", " + firstName(data) : greet(now)),
        e("p", null, subtitle),
        (att100 || firstDone || onTime) ? e("div", { className: "sdb-badges" },
          att100 ? e("span", null, "✅ 100% attendance") : null,
          firstDone ? e("span", null, "🏅 First course completed") : null,
          onTime ? e("span", null, "⏱ All homework on time") : null) : null
      ),
      nextClass ? e("a", { className: "sdb-next", href: "#schedule", onClick: goHash("#schedule") },
        e("small", null, "Next class"),
        e("strong", null, nextTitle),
        e("span", null, usWhen(nextClass.s.date, nextClass.s.startTime) + (nextSessLabel ? " · " + nextSessLabel : ""))) : null
    ),
    tiles.length
      ? e("div", { className: "sdb-todo" }, tiles.map((t) => e("a", { key: t.k, className: "sdb-tile", href: t.href, onClick: goHash(t.href) },
          e("div", { className: "sdb-ico " + t.k, "aria-hidden": "true" }, { hw: "📄", qz: "❓", an: "📣", at: "✅" }[t.k]),
          e("div", { className: "sdb-tt" }, e("b", null, String(t.n)), e("span", null, t.l), t.warn ? e("em", null, t.warn) : null),
          t.go ? e("span", { className: "sdb-go" }, t.go + " ›") : null)))
      : e("div", { className: "sdb-clear" }, e("span", null, "🎉"), e("b", null, "You're all caught up"), e("span", { className: "sdb-mut" }, "No homework, quizzes or unread announcements right now." + (showAtt ? " Attendance " + attPct + "%." : ""))),
    e("div", { className: "sdb-grid" },
      e(CardBound, null, e("div", { className: "sdb-box" },
        e("div", { className: "sdb-h" }, e("h3", null, "Continue learning"), e("a", { href: "#courses", onClick: goHash("#courses") }, "All my courses")),
        active.length ? active.map((c) => {
          const cid = c.id;
          const cs = sessionsList.filter((s) => s.courseId === cid && s.status !== "Cancelled");
          const past = cs.filter((s) => sessionStatus(s, now, data) === "Completed").length;
          const nextSess = cs.filter((s) => { const st = sessionStatus(s, now, data); return st === "Upcoming" || st === "In progress"; })
            .map((s) => ({ s, t: localPartsMs(s.date, s.startTime) })).filter((x) => Number.isFinite(x.t)).sort((x, y) => x.t - y.t)[0];
          const nextHwItem = hw.pending.filter((a) => a.courseId === cid)[0];
          const nextQzItem = qzOpen.filter((q) => q.courseId === cid)[0];
          const cand = [];
          if (nextSess) cand.push({ t: nextSess.t, txt: "Class " + usWhen(nextSess.s.date, nextSess.s.startTime) });
          if (nextHwItem) cand.push({ t: localPartsMs(dueLocal(nextHwItem.dueDate), "23:58"), txt: (nextHwItem.title || "Homework") + " due " + shortDay(dueLocal(nextHwItem.dueDate)) });
          if (nextQzItem) { const k = dueLocal(nextQzItem.closeDate || nextQzItem.dueDate || nextQzItem.closesAt); cand.push({ t: k ? localPartsMs(k, "23:59") : Infinity, txt: (nextQzItem.title || "Quiz") + (k ? " closes " + shortDay(k) : " is open") }); }
          cand.sort((x, y) => (x.t || Infinity) - (y.t || Infinity));
          const pct = cs.length ? Math.round((past / cs.length) * 100) : null;
          return e("div", { className: "sdb-course", key: cid },
            e("div", { className: "sdb-cmain" },
              e("div", { className: "sdb-cn" }, c.title || "Course"),
              pct != null ? e("div", { className: "sdb-prog" }, e("span", { className: "sdb-bar" }, e("i", { style: { width: Math.max(pct, 3) + "%" } })), "Session " + Math.min(past, cs.length) + " of " + cs.length) : null,
              e("div", { className: "sdb-nextup" }, cand.length ? ["Next: ", e("b", { key: "b" }, cand[0].txt)] : e("span", { className: "sdb-mut" }, "Nothing scheduled yet"))),
            e("a", { className: "sdb-btn", href: "#course/" + cid, onClick: goHash("#course/" + cid) }, "Open course"));
        }) : e("p", { className: "sdb-mut" }, "No active courses yet. ", e("a", { href: "#browse", onClick: goHash("#browse") }, "Browse courses")),
        done.length ? e("p", { className: "sdb-sec" }, "Completed") : null,
        done.map((c) => {
          const cert = certs.find((x) => x.courseId === c.id || x.id === (data.user.uid + "_" + c.id));
          const revoked = cert && (String(cert.status) === "revoked" || cert.revoked === true);
          const g = avg.byId[c.id] || { pending: true };
          let tag = e("span", { className: "sdb-res wait" }, g.unpublished ? "NOT PUBLISHED" : "RESULT PENDING");
          let link = e("a", { href: "#grades", onClick: goHash("#grades") }, "View grades");
          if (!g.pending) tag = e("span", { className: "sdb-res " + (g.passed ? "ok" : "bad") }, g.passed ? "PASSED" : "FAILED");
          if (!g.pending && g.passed && cert && !revoked) link = e("a", { href: "#certificates", onClick: goHash("#certificates") }, "Certificate");
          if (revoked) tag = e("span", { className: "sdb-res bad" }, "CERTIFICATE REVOKED");
          return e("div", { className: "sdb-done", key: c.id }, e("span", { className: "sdb-dn" }, c.title || "Course"), tag, link);
        })
      )),
      e("div", { className: "sdb-stack" },
        e(CardBound, null, e("div", { className: "sdb-box" },
          e("div", { className: "sdb-h" }, e("h3", null, "Next 7 days"), e("span", { className: "sdb-mut" }, days[0].d.toLocaleDateString(undefined, { day: "numeric", month: "short" }) + " – " + days[6].d.toLocaleDateString(undefined, { day: "numeric", month: "short" }))),
          e("div", { className: "sdb-days" }, days.map((d) => e("a", { className: "sdb-day" + (d.on ? " on" : ""), key: d.key, href: "#schedule", onClick: goHash("#schedule") },
            e("span", null, d.on ? "Today" : d.d.toLocaleDateString(undefined, { weekday: "short" })),
            e("b", null, d.d.getDate()),
            e("i", { className: "sdb-dots" }, dayHas(d.key, "cl") ? e("u", { className: "cl" }) : null, dayHas(d.key, "hw") ? e("u", { className: "hw" }) : null, dayHas(d.key, "qz") ? e("u", { className: "qz" }) : null)))),
          events.length
            ? events.slice(0, 6).map((ev, i) => e("a", { className: "sdb-ev", key: i, href: ev.href, onClick: goHash(ev.href) },
                e("span", { className: "sdb-evd" }, ev.key === todayKey ? "Today" : (() => { const d = ymdDate(ev.key); return d ? d.toLocaleDateString("en-US", { weekday: "short" }) + " " + d.getDate() : ""; })()),
                e("u", { className: ev.kind }),
                e("span", { className: "sdb-evt" }, ev.title),
                e("span", { className: "sdb-evs" }, ev.side)))
            : e("p", { className: "sdb-mut", style: { margin: "6px 0 0" } }, "Nothing scheduled in the next 7 days."),
          events.length > 6 ? e("a", { className: "sdb-more", href: "#schedule", onClick: goHash("#schedule") }, "+" + (events.length - 6) + " more in Schedule") : null
        )),
        e(CardBound, null, e("div", { className: "sdb-box" },
          e("div", { className: "sdb-h" }, e("h3", null, "Academic record"), e("a", { href: "#grades", onClick: goHash("#grades") }, "View grades")),
          avg.n ? (() => {
            const pct = Math.max(0, Math.min(100, Number(avg.pct) || 0));
            const R = 30, C = 2 * Math.PI * R;
            const graded = passedN + failedN;
            const rate = graded ? Math.round((passedN / graded) * 100) : 0;
            const ranked = Object.entries(avg.byId || {}).filter(([, g]) => !g.pending && Number.isFinite(Number(g.avg))).sort((x, y) => Number(y[1].avg) - Number(x[1].avg));
            const best = ranked[0];
            const bestTitle = best ? ((data.courses || {})[best[0]]?.title || "") : "";
            const pending = done.length - graded;
            return e("div", { className: "sdb-ar" },
              e("div", { className: "sdb-ar-top" },
                e("svg", { className: "sdb-ar-ring", viewBox: "0 0 72 72", "aria-hidden": "true" },
                  e("circle", { cx: 36, cy: 36, r: R, fill: "none", stroke: "#E8EEF6", strokeWidth: 7 }),
                  e("circle", { cx: 36, cy: 36, r: R, fill: "none", stroke: "#2563EB", strokeWidth: 7, strokeLinecap: "round", strokeDasharray: (pct / 100) * C + " " + C, transform: "rotate(-90 36 36)" }),
                  e("text", { x: 36, y: 44, textAnchor: "middle", fontSize: 22 }, "🎓")),
                e("div", null,
                  e("div", { className: "sdb-ar-big" }, formatScore(avg.pct), e("small", null, " / 100")),
                  e("div", { className: "sdb-mut" }, "Overall average · " + plural(avg.n, "course", "courses")))),
              e("div", { className: "sdb-ar-split", role: "img", "aria-label": passedN + " passed, " + failedN + " failed" },
                passedN ? e("i", { className: "ok", style: { flexGrow: passedN } }) : null,
                failedN ? e("i", { className: "bad", style: { flexGrow: failedN } }) : null),
              e("div", { className: "sdb-ar-legend" },
                e("span", null, e("u", { className: "ok" }), e("b", null, String(passedN)), " passed"),
                e("span", null, e("u", { className: "bad" }), e("b", null, String(failedN)), " failed"),
                e("span", { className: "sdb-ar-rate" }, rate + "% pass rate")),
              best ? e("div", { className: "sdb-ar-best" }, e("span", null, "🏆 Best result"), e("b", { title: bestTitle }, bestTitle), e("strong", null, formatScore(best[1].avg))) : null,
              pending > 0 ? e("p", { className: "sdb-mut", style: { margin: "8px 0 0" } }, plural(pending, "result", "results") + " not published yet.") : null);
          })() : e("p", { className: "sdb-mut", style: { margin: 0 } }, "Your results will appear here once a course is completed.")
        ))
      )
    )
  );
}

export function bootDashboardV3(host, onClassic) {
  if (!host) return false;
  try {
    createRoot(host).render(e(Boundary, { onClassic }, e(Dash, { onClassic })));
    return true;
  } catch (err) {
    console.error("DashboardV3 boot", err);
    try {
      host.innerHTML = '<div class="dv3-fail"><p class="banner">Dashboard could not load</p><p class="banner"></p><button type="button" class="btn btn-sm" id="dv3-retry">Retry</button></div>';
      const p = host.querySelector("p.banner:nth-of-type(2)");
      if (p) p.textContent = String(err?.message || err);
      const b = host.querySelector("#dv3-retry");
      if (b) b.onclick = () => { try { bootDashboardV3(host, onClassic); } catch (e2) { console.error(e2); } };
    } catch (_) {}
    return false;
  }
}

export function decorateDashboardHero() {}
