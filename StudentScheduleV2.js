import { createElement as e, useEffect, useMemo, useRef, useState, memo, Component } from "https://esm.sh/react@18.3.1";
import { createRoot } from "https://esm.sh/react-dom@18.3.1/client";
import { db } from "./firebase-config.js?v=auth10";
import { collection, query, where, getDocs } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";
import { getStudentStore, onDashData, loadStudentDash, asArray } from "./student-dash-data.js?v=stu11-r2q";
import { sessionStatus } from "./sessionStatus.js";

const roots = new WeakMap();
const COLORS = ["#D97706", "#2563EB", "#7C3AED", "#16A34A", "#0EA5E9"];
const WEEK = [
  { code: "Mon", letter: "M", name: "Monday" },
  { code: "Tue", letter: "T", name: "Tuesday" },
  { code: "Wed", letter: "W", name: "Wednesday" },
  { code: "Thu", letter: "T", name: "Thursday" },
  { code: "Fri", letter: "F", name: "Friday" },
  { code: "Sat", letter: "S", name: "Saturday" },
  { code: "Sun", letter: "S", name: "Sunday" }
];
const sessCache = Object.create(null);

class Boundary extends Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err) { console.error("StudentScheduleV2", err); }
  render() {
    if (this.state.err) {
      const code = this.state.err?.code || this.state.err?.message || "error";
      return e("div", null,
        e("p", { className: "banner" }, "Schedule could not load (" + String(code) + ")"),);
    }
    return this.props.children;
  }
}

function ymd(d) {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function todayStr() { return ymd(new Date()); }
function parseYmd(s) {
  const m = String(s || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}
function parseHm(t) {
  const m = String(t || "").trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  return { h: Number(m[1]), min: Number(m[2]) };
}
function localPartsMs(dateStr, timeStr) {
  const d = parseYmd(dateStr);
  const hm = parseHm(timeStr);
  if (!d || !hm) return null;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), hm.h, hm.min, 0, 0).getTime();
}
function colorFor(id, courses) {
  const i = Math.max(0, (courses || []).findIndex((c) => c.id === id));
  return COLORS[i % COLORS.length];
}
function sessTitle(s) {
  const t = String(s?.title ?? s?.topic ?? s?.name ?? "").trim();
  if (!t || /^session$/i.test(t)) return "Class session";
  return t;
}
function validDate(s) { return !!parseYmd(s?.date); }
function hasTime(s) { return Boolean(parseHm(s?.startTime ?? s?.time)); }
function fmtTime(t) {
  const hm = parseHm(t);
  if (!hm) return "";
  return String(hm.h).padStart(2, "0") + ":" + String(hm.min).padStart(2, "0");
}
function durationLabel(s) {
  const a = parseHm(s?.startTime ?? s?.time);
  const b = parseHm(s?.endTime);
  if (!a || !b) return "";
  const mins = (b.h * 60 + b.min) - (a.h * 60 + a.min);
  if (!Number.isFinite(mins) || mins <= 0) return "";
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h && m) return h + "h " + m + "m";
  if (h) return h + "h";
  return m + "m";
}
function mondayOf(offset) {
  const d = new Date();
  const day = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - day + offset * 7);
  d.setHours(12, 0, 0, 0);
  return d;
}
function courseDays(c) {
  const raw = c?.days ?? c?.classDays ?? c?.weekDays ?? [];
  return Array.isArray(raw) ? raw.filter(Boolean) : [];
}
function courseTime(c) {
  return String(c?.sessionTime ?? c?.classTime ?? c?.time ?? "").trim();
}
function friendlyTz() {
  try {
    const z = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    if (/Beirut/i.test(z)) return "Beirut time";
    const city = z.split("/").pop() || "";
    return city ? city.replace(/_/g, " ") + " time" : "";
  } catch { return ""; }
}
function countdown(s, now) {
  if (!validDate(s) || !hasTime(s)) return "";
  const start = localPartsMs(s.date, s.startTime || s.time);
  const endHm = parseHm(s.endTime);
  const end = endHm ? localPartsMs(s.date, s.endTime) : (start != null ? start + 3600000 : null);
  if (start == null) return "";
  if (end != null && now >= start && now < end) return "LIVE NOW";
  if (end != null && now >= end) return "";
  const ms = start - now;
  const days = Math.floor(ms / 86400000);
  if (days >= 1) return "IN " + days + " DAY" + (days === 1 ? "" : "S");
  const hrs = Math.floor(ms / 3600000);
  const mins = Math.floor((ms % 3600000) / 60000);
  return "STARTS IN " + hrs + "H " + mins + "M";
}
function icsHref(s) {
  const start = localPartsMs(s.date, s.startTime || s.time) || Date.now();
  const dur = durationLabel(s);
  const end = localPartsMs(s.date, s.endTime) || start + 3600000;
  const fmt = (n) => {
    const d = new Date(n);
    const p = (x) => String(x).padStart(2, "0");
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + "T" + p(d.getHours()) + p(d.getMinutes()) + "00";
  };
  const body = "BEGIN:VCALENDAR\nVERSION:2.0\nBEGIN:VEVENT\nDTSTART:" + fmt(start) + "\nDTEND:" + fmt(dur ? end : start + 3600000) + "\nSUMMARY:" + sessTitle(s) + "\nEND:VEVENT\nEND:VCALENDAR";
  return "data:text/calendar;charset=utf-8," + encodeURIComponent(body);
}
function dayLabel(iso) {
  const t = todayStr();
  const tom = new Date(); tom.setDate(tom.getDate() + 1);
  if (iso === t) return "Today";
  if (iso === ymd(tom)) return "Tomorrow";
  const d = parseYmd(iso);
  if (!d) return iso;
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }).toUpperCase();
}
function splitSessions(all) {
  const t = todayStr();
  const dated = (all || []).filter(validDate);
  const upcoming = dated.filter((s) => sessionStatus(s) === "Upcoming" || sessionStatus(s) === "In progress")
    .sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.startTime || "").localeCompare(String(b.startTime || "")));
  const past = dated.filter((s) => sessionStatus(s) === "Completed").sort((a, b) => String(b.date).localeCompare(String(a.date)));
  return { upcoming, past, recentPast: past.slice(0, 1) };
}

const CountChip = memo(function CountChip({ next }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(id);
  }, []);
  const chip = next ? countdown(next, now) : "";
  return e("div", { className: "ss2-chipn" }, e("span", { className: "ss2-dotg" }), "NEXT CLASS · " + (chip || "UPCOMING"));
});

function weekStripSkel() {
  const d = new Date();
  const day = (d.getDay() + 6) % 7;
  const mon = new Date(d);
  mon.setDate(d.getDate() - day);
  return e("div", { className: "ss2-week" },
    [...Array(7)].map((_, i) => {
      const x = new Date(mon);
      x.setDate(mon.getDate() + i);
      const on = i === day;
      return e("div", { key: i, className: "ss2-day" + (on ? " on" : "") },
        e("div", { className: "wd" }, WEEK[i].code.toUpperCase()),
        e("div", { className: "dn" }, String(x.getDate())),
        e("div", { className: "ss2-dots" }, e("span", { style: { background: on ? "#93C5FD" : "#E2E8F0" } }))
      );
    })
  );
}

function Skeleton() {
  return e("div", { className: "ss2-wrap ss2-skelwrap" },
    e("div", { className: "ss2-head" }, e("h2", null, "Schedule"), e("div", { className: "ss2-seg" }, e("button", { className: "on" }, "Agenda"), e("button", null, "Week"), e("button", null, "Month"))),
    weekStripSkel(),
    e("div", { className: "ss2-skel" }), e("div", { className: "ss2-skel" })
  );
}

function withTimeout(p, ms) {
  return Promise.race([
    p,
    new Promise((_, rej) => setTimeout(() => rej(Object.assign(new Error("timeout"), { code: "timeout" })), ms))
  ]);
}

async function loadSessionsParallel(ids, titles) {
  const parts = await Promise.allSettled(ids.map((id) => withTimeout(
    getDocs(query(collection(db, "sessions"), where("courseId", "==", id))),
    10000
  )));
  const out = [];
  const errors = [];
  parts.forEach((p, i) => {
    if (p.status === "rejected") {
      errors.push((p.reason?.code || p.reason?.message || "error") + " (" + ids[i] + ")");
      return;
    }
    p.value.docs.forEach((d) => out.push({ id: d.id, ...d.data(), courseTitle: titles[ids[i]] || "" }));
  });
  return { out, errors };
}

function App({ opts }) {
  const [view, setView] = useState("agenda");
  const [pastOpen, setPastOpen] = useState(false);
  const [weekOff, setWeekOff] = useState(0);
  const [monthOff, setMonthOff] = useState(0);
  const [pickDay, setPickDay] = useState("");
  const [store, setStore] = useState(() => getStudentStore());
  const [sessions, setSessions] = useState(() => {
    if (asArray(opts.sessions).length) return asArray(opts.sessions);
    const st = getStudentStore();
    return asArray(st?.sessions);
  });
  const [err, setErr] = useState("");
  const [ready, setReady] = useState(() => {
    const st = getStudentStore();
    return !!(opts.sessions?.length) || (st?.status === "ready" && Array.isArray(st.sessions));
  });
  const [retryN, setRetryN] = useState(0);
  const dayRefs = useRef({});
  const splitMemo = useRef(null);
  const splitKey = useRef("");

  useEffect(() => onDashData((d) => {
    setStore(d);
    if (d?.status === "ready" && Array.isArray(d.sessions) && d.sessions.length) {
      setSessions((prev) => prev.length ? prev : d.sessions);
      setReady(true);
    }
  }), []);

  const enrollments = asArray(store?.enrollments);
  const courseMap = store?.courses || {};
  const courses = useMemo(() => {
    if (asArray(opts.courses).length) return asArray(opts.courses);
    const ids = [...new Set(enrollments.map((x) => x.courseId).filter(Boolean))];
    return ids.map((id) => courseMap[id] ? { id, ...courseMap[id] } : { id, title: enrollments.find((x) => x.courseId === id)?.courseTitle || id });
  }, [opts.courses, enrollments, courseMap]);

  useEffect(() => {
    const uid = store?.user?.uid || opts.uid;
    const titles = {};
    courses.forEach((c) => { titles[c.id] = c.title; });
    const hit = uid ? sessCache[uid] : null;
    const fromStore = store?.sessions;
    if (hit && hit.length) {
      setSessions(hit);
      setReady(true);
    } else if (fromStore && (store.status === "ready" || fromStore.length)) {
      const named = fromStore.map((s) => ({ ...s, courseTitle: s.courseTitle || titles[s.courseId] || "" }));
      setSessions(named);
      setReady(true);
    }
    const ids = courses.map((c) => c.id).filter(Boolean);
    if (!ids.length) {
      if (store?.status === "ready") setReady(true);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const { out, errors } = await loadSessionsParallel(ids, titles);
        if (cancelled) return;
        if (errors.length && !out.length) {
          setErr(errors[0]);
          setReady(true);
          return;
        }
        if (out.length) {
          if (uid) sessCache[uid] = out;
          setSessions(out);
          setErr(errors[0] || "");
        } else if (!hit && !(fromStore && fromStore.length)) setErr(errors[0] || "");
        setReady(true);
      } catch (e) {
        if (!cancelled) { setErr(e?.code || e?.message || "error"); setReady(true); }
      }
    })();
    return () => { cancelled = true; };
  }, [store?.user?.uid, store?.status, courses.map((c) => c.id).join(","), retryN]);

  const t = todayStr();
  const sk = sessions.map((s) => s.id + ":" + s.date + ":" + (s.startTime || "")).join("|");
  if (splitKey.current !== sk) {
    splitMemo.current = splitSessions(sessions);
    splitKey.current = sk;
  }
  const split = splitMemo.current || { upcoming: [], past: [], recentPast: [] };
  const doneIds = new Set((courses || []).filter((c) => String(c.status || "") === "Completed").map((c) => c.id));
  const upcoming = (split.upcoming || []).filter((s) => !s.courseId || !doneIds.has(s.courseId));
  const past = split.past || [];
  const recentPast = split.recentPast || [];
  const shownPast = pastOpen ? past : recentPast;
  const next = upcoming[0] || null;
  const byDay = {};
  for (const s of upcoming) (byDay[s.date] = byDay[s.date] || []).push(s);
  const mon = mondayOf(0);
  const weekDays = [...Array(7)].map((_, i) => { const d = new Date(mon); d.setDate(mon.getDate() + i); return d; });

  function dotsFor(iso) {
    const wd = WEEK[(parseYmd(iso)?.getDay() + 6) % 7]?.code;
    const ids = new Set();
    sessions.filter((s) => validDate(s) && s.date === iso).forEach((s) => ids.add(s.courseId));
    courses.forEach((c) => { if (courseDays(c).includes(wd)) ids.add(c.id); });
    return [...ids];
  }
  function scrollTo(iso) {
    const n = dayRefs.current[iso];
    if (n && n.scrollIntoView) n.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  if (!ready && !sessions.length) return e(Skeleton);
  return e(Planner, { sessions, courses, store, err, onRetry: () => { setErr(""); setRetryN((n) => n + 1); }, past });
}

// ---- Modern planner ("ssn"): next-class banner, week calendar, month grid, list, coming up ----
const PCOL = ["#0891B2", "#7C3AED", "#2563EB", "#DB2777", "#0D9488", "#D97706", "#4F46E5"];
const PBG = ["#E0F2FE", "#F3E8FF", "#DBEAFE", "#FCE7F3", "#CCFBF1", "#FEF3C7", "#E0E7FF"];
function ensureCss() {
  if (document.getElementById("ssn-css")) return;
  const l = document.createElement("link"); l.id = "ssn-css"; l.rel = "stylesheet"; l.href = "./StudentSchedule.css?v=r1"; document.head.appendChild(l);
}
function t12(hm) { if (!hm) return ""; return ((hm.h % 12) || 12) + (hm.min ? ":" + String(hm.min).padStart(2, "0") : "") + " " + (hm.h < 12 ? "AM" : "PM"); }
function t12f(hm) { if (!hm) return ""; return ((hm.h % 12) || 12) + ":" + String(hm.min).padStart(2, "0") + " " + (hm.h < 12 ? "AM" : "PM"); }
function range12(s) { const a = parseHm(s?.startTime ?? s?.time), b = parseHm(s?.endTime); return a ? t12f(a) + (b ? " – " + t12f(b) : "") : "Time TBA"; }
function usDay(iso, opt) { const d = parseYmd(iso); return d ? d.toLocaleDateString("en-US", opt || { weekday: "short", month: "short", day: "numeric" }) : ""; }
function shortName(t) {
  const w = String(t || "").replace(/[:,·]/g, " ").trim().split(/\s+/).filter(Boolean);
  if (w.join(" ").length <= 18) return w.join(" ");
  return /^(for|of|and|to|in|the|on|with|&)$/i.test(w[1] || "") ? w[0] : w.slice(0, 2).join(" ");
}
function weeklyText(c) {
  const days = courseDays(c);
  const tm = courseTime(c).split(/\s*[-–]\s*/).map(parseHm);
  const time = tm[0] ? t12(tm[0]) + (tm[1] ? "–" + t12(tm[1]) : "") : "";
  return [days.join(", "), time].filter(Boolean).join(" · ");
}
function deadlinesFrom(store, courseIds) {
  const st = store || {};
  const subs = new Set(asArray(st.submissions).map((x) => x.assignmentId));
  const taken = new Set(asArray(st.quizAttempts).map((x) => x.quizId));
  const out = [];
  asArray(st.assignments).forEach((a) => {
    if (!courseIds.has(a.courseId) || String(a.status || "Published") !== "Published" || subs.has(a.id)) return;
    const d = String(a.dueDate || "").slice(0, 10);
    if (parseYmd(d)) out.push({ kind: "hw", date: d, time: "23:59", title: (a.title || "Homework") + " due", courseId: a.courseId, href: "#homework/" + a.id });
  });
  asArray(st.quizzes).forEach((q) => {
    if (!courseIds.has(q.courseId) || String(q.status || "") !== "Published" || taken.has(q.id)) return;
    let d = "";
    try { d = q.endAt?.toDate ? ymd(q.endAt.toDate()) : (q.endAt ? ymd(new Date(q.endAt)) : String(q.dueDate || "").slice(0, 10)); } catch { d = ""; }
    if (parseYmd(d)) out.push({ kind: "qz", date: d, time: "23:59", title: (q.title || "Quiz") + " closes", courseId: q.courseId, href: "#quiz/" + q.id });
  });
  return out;
}

function Planner({ sessions, courses, store, err, onRetry, past }) {
  const phone = typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches;
  const [view, setView] = useState(phone ? "list" : "week");
  const [weekOff, setWeekOff] = useState(0);
  const [monthOff, setMonthOff] = useState(0);
  const [showPast, setShowPast] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { ensureCss(); const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);

  const doneIds = new Set(courses.filter((c) => String(c.status || "") === "Completed").map((c) => c.id));
  const activeCourses = courses.filter((c) => !doneIds.has(c.id));
  const activeIds = new Set(activeCourses.map((c) => c.id));
  const colorIdx = {}; courses.forEach((c, i) => { colorIdx[c.id] = i % PCOL.length; });
  const titleOf = (id) => courses.find((c) => c.id === id)?.title || "Course";
  const live = sessions.filter((x) => validDate(x) && String(x.status || "") !== "Cancelled" && (!x.courseId || activeIds.has(x.courseId)));
  const order = {};
  courses.forEach((c) => {
    sessions.filter((x) => x.courseId === c.id && validDate(x) && String(x.status || "") !== "Cancelled")
      .sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.startTime || "").localeCompare(String(b.startTime || "")))
      .forEach((x, i) => { order[x.id] = i + 1; });
  });
  const label = (x) => { const t = sessTitle(x); return t !== "Class session" ? t : (order[x.id] ? "Session " + order[x.id] : "Class"); };
  const startMs = (x) => localPartsMs(x.date, x.startTime || x.time) ?? (parseYmd(x.date)?.getTime() || 0);
  const endMs = (x) => localPartsMs(x.date, x.endTime) ?? (startMs(x) + 3600000);
  const upcoming = live.filter((x) => endMs(x) > now).sort((a, b) => startMs(a) - startMs(b));
  const next = upcoming[0] || null;
  const deadlines = deadlinesFrom(store, activeIds).filter((d) => (localPartsMs(d.date, d.time) || 0) > now);

  // Next-class banner
  let banner = null;
  if (next) {
    const ms = Math.max(0, startMs(next) - now);
    const isLive = now >= startMs(next) && now < endMs(next);
    const dd = Math.floor(ms / 86400000), hh = Math.floor((ms % 86400000) / 3600000), mm = Math.floor((ms % 3600000) / 60000);
    const c = courses.find((x) => x.id === next.courseId);
    const tr = Array.isArray(c?.trainerNames) && c.trainerNames.length ? c.trainerNames.join(", ") : (c?.trainerName || "");
    banner = e("div", { className: "ssn-next" },
      e("div", null,
        e("small", null, isLive ? "Happening now" : "Next class"),
        e("b", null, titleOf(next.courseId) + " · " + label(next)),
        e("span", null, [usDay(next.date), range12(next), tr].filter(Boolean).join(" · "))),
      isLive ? e("div", { className: "ssn-live" }, "● LIVE")
        : e("div", { className: "ssn-cd" },
            dd ? e("div", null, e("b", null, String(dd)), e("i", null, dd === 1 ? "day" : "days")) : null,
            e("div", null, e("b", null, String(hh).padStart(2, "0")), e("i", null, "hours")),
            e("div", null, e("b", null, String(mm).padStart(2, "0")), e("i", null, "min"))));
  }

  // Week calendar
  const mon = mondayOf(weekOff);
  const days = [...Array(7)].map((_, i) => { const d = new Date(mon); d.setDate(mon.getDate() + i); return d; });
  const today = todayStr();
  const weekSess = live.filter((x) => days.some((d) => ymd(d) === x.date));
  let h0 = 24, h1 = 0;
  weekSess.forEach((x) => { const a = parseHm(x.startTime || x.time), b = parseHm(x.endTime); if (a) { h0 = Math.min(h0, a.h); h1 = Math.max(h1, b ? (b.min ? b.h + 1 : b.h) : a.h + 1); } });
  if (h0 > h1) { h0 = 16; h1 = 21; } else { h0 = Math.max(0, h0 - 1); h1 = Math.min(24, Math.max(h1 + 1, h0 + 4)); }
  const HPX = 52;
  const hours = []; for (let h = h0; h < h1; h++) hours.push(h);
  const weekTitle = usDay(ymd(days[0]), { month: "short", day: "numeric" }) + " – " + usDay(ymd(days[6]), { month: "short", day: "numeric", year: "numeric" });
  const weekView = e("div", { className: "ssn-cal" },
    e("div", { className: "ssn-calh" }, e("b", null, weekTitle),
      e("div", { className: "ssn-arr" },
        e("button", { type: "button", className: "ssn-today", onClick: () => setWeekOff(0) }, "Today"),
        e("button", { type: "button", "aria-label": "Previous week", onClick: () => setWeekOff(weekOff - 1) }, "‹"),
        e("button", { type: "button", "aria-label": "Next week", onClick: () => setWeekOff(weekOff + 1) }, "›"))),
    e("div", { className: "ssn-wk" },
      e("div", { className: "ssn-dh ssn-gut" }),
      days.map((d) => e("div", { key: ymd(d), className: "ssn-dh" + (ymd(d) === today ? " on" : "") }, d.toLocaleDateString("en-US", { weekday: "short" }), e("b", null, d.getDate()))),
      e("div", { className: "ssn-times" }, hours.map((h) => e("div", { key: h, style: { height: HPX } }, t12({ h, min: 0 })))),
      days.map((d) => {
        const iso = ymd(d);
        const list = weekSess.filter((x) => x.date === iso);
        return e("div", { key: iso, className: "ssn-col" + (iso === today ? " on" : ""), style: { height: hours.length * HPX } },
          hours.map((h) => e("i", { key: h, style: { top: (h - h0) * HPX } })),
          list.map((x) => {
            const a = parseHm(x.startTime || x.time) || { h: h0, min: 0 };
            const b = parseHm(x.endTime) || { h: a.h + 1, min: a.min };
            const top = ((a.h + a.min / 60) - h0) * HPX;
            const ht = Math.max(34, ((b.h + b.min / 60) - (a.h + a.min / 60)) * HPX - 4);
            const ci = colorIdx[x.courseId] ?? 0;
            const pastEv = endMs(x) <= now;
            return e("div", { key: x.id, className: "ssn-ev" + (pastEv ? " past" : ""), title: titleOf(x.courseId) + " · " + label(x) + " · " + range12(x), style: { top: top + 2, height: ht, background: PBG[ci], color: PCOL[ci], borderLeftColor: PCOL[ci] } },
              e("b", null, shortName(titleOf(x.courseId))), e("span", null, range12(x)), e("span", null, label(x)));
          }));
      })),
    weekSess.length ? null : e("p", { className: "ssn-none" }, "No classes this week."));

  // Month grid
  const m0 = new Date(); m0.setDate(1); m0.setMonth(m0.getMonth() + monthOff); m0.setHours(12, 0, 0, 0);
  const gridStart = new Date(m0); gridStart.setDate(1 - ((m0.getDay() + 6) % 7));
  const cells = [...Array(42)].map((_, i) => { const d = new Date(gridStart); d.setDate(gridStart.getDate() + i); return d; });
  const monthView = e("div", { className: "ssn-cal" },
    e("div", { className: "ssn-calh" }, e("b", null, m0.toLocaleDateString("en-US", { month: "long", year: "numeric" })),
      e("div", { className: "ssn-arr" },
        e("button", { type: "button", className: "ssn-today", onClick: () => setMonthOff(0) }, "Today"),
        e("button", { type: "button", "aria-label": "Previous month", onClick: () => setMonthOff(monthOff - 1) }, "‹"),
        e("button", { type: "button", "aria-label": "Next month", onClick: () => setMonthOff(monthOff + 1) }, "›"))),
    e("div", { className: "ssn-mo" },
      WEEK.map((w) => e("div", { key: w.code, className: "ssn-moh" }, w.code)),
      cells.map((d) => {
        const iso = ymd(d);
        const evs = live.filter((x) => x.date === iso).sort((a, b) => startMs(a) - startMs(b));
        const dls = deadlines.filter((x) => x.date === iso);
        return e("div", { key: iso, className: "ssn-moc" + (d.getMonth() !== m0.getMonth() ? " ssn-out" : "") + (iso === today ? " on" : "") },
          e("span", { className: "ssn-mon" }, d.getDate()),
          evs.slice(0, 2).map((x) => { const ci = colorIdx[x.courseId] ?? 0; return e("span", { key: x.id, className: "ssn-mev", style: { background: PBG[ci], color: PCOL[ci] } }, t12(parseHm(x.startTime || x.time)) + " " + shortName(titleOf(x.courseId))); }),
          evs.length > 2 ? e("span", { className: "ssn-more" }, "+" + (evs.length - 2) + " more") : null,
          dls.length ? e("span", { className: "ssn-mdl" }, (dls.some((x) => x.kind === "hw") ? "📄" : "") + (dls.some((x) => x.kind === "qz") ? "❓" : "") + " " + dls.length + " due") : null);
      })));

  // List (agenda) with deadlines
  const items = upcoming.map((x) => ({ kind: "cl", date: x.date, ms: startMs(x), title: shortName(titleOf(x.courseId)) + " · " + label(x), side: range12(x), ci: colorIdx[x.courseId] ?? 0, href: "#course/" + x.courseId }))
    .concat(deadlines.map((d) => ({ kind: d.kind, date: d.date, ms: localPartsMs(d.date, d.time) || 0, title: d.title, side: shortName(titleOf(d.courseId)) + " · 11:59 PM", ci: colorIdx[d.courseId] ?? 0, href: d.href })))
    .sort((a, b) => a.ms - b.ms);
  const groups = []; items.forEach((it) => { const g = groups[groups.length - 1]; if (g && g.date === it.date) g.items.push(it); else groups.push({ date: it.date, items: [it] }); });
  const pastList = (past || []).filter((x) => String(x.status || "") !== "Cancelled").slice(0, 20);
  const listView = e("div", { className: "ssn-list" },
    groups.length ? groups.slice(0, 30).map((g) => e("div", { key: g.date, className: "ssn-day" },
      e("div", { className: "ssn-dayh" + (g.date === today ? " on" : "") }, e("b", null, dayLabel(g.date) === "Today" || dayLabel(g.date) === "Tomorrow" ? dayLabel(g.date) : usDay(g.date, { weekday: "long" })), e("span", null, usDay(g.date, { month: "short", day: "numeric" }))),
      g.items.map((it, i) => e("a", { key: i, className: "ssn-it " + it.kind, href: it.href },
        e("span", { className: "ssn-bar", style: { background: it.kind === "cl" ? PCOL[it.ci] : (it.kind === "hw" ? "#D97706" : "#7C3AED") } }),
        e("span", { className: "ssn-ico" }, it.kind === "cl" ? "🎓" : it.kind === "hw" ? "📄" : "❓"),
        e("span", { className: "ssn-itt" }, e("b", null, it.title), e("small", null, it.side))))))
      : e("p", { className: "ssn-none" }, "Nothing scheduled. Class times appear here once your course schedule is set."),
    pastList.length ? e("button", { type: "button", className: "ssn-pastbtn", onClick: () => setShowPast(!showPast) }, showPast ? "Hide past sessions" : "Show past sessions (" + (past || []).length + ")") : null,
    showPast ? pastList.map((x) => e("div", { key: x.id, className: "ssn-it past" },
      e("span", { className: "ssn-bar", style: { background: "#CBD5E1" } }), e("span", { className: "ssn-ico" }, "✓"),
      e("span", { className: "ssn-itt" }, e("b", null, shortName(titleOf(x.courseId)) + " · " + label(x)), e("small", null, usDay(x.date) + " · " + range12(x))))) : null);

  // Side panels
  const coming = items.slice(0, 5);
  const side = e("div", { className: "ssn-side" },
    e("div", { className: "ssn-box" }, e("h3", null, "Coming up"),
      coming.length ? coming.map((it, i) => e("a", { key: i, className: "ssn-up", href: it.href },
        e("span", { className: "ssn-dt" + (it.kind !== "cl" ? " dl" : "") }, usDay(it.date, { weekday: "short" }), e("b", null, parseYmd(it.date)?.getDate())),
        e("span", null, e("b", null, (it.kind === "hw" ? "📄 " : it.kind === "qz" ? "❓ " : "") + it.title), e("small", null, it.side))))
        : e("p", { className: "ssn-mut" }, "Nothing coming up.")),
    activeCourses.length ? e("div", { className: "ssn-box" }, e("h3", null, "Weekly timetable"),
      activeCourses.map((c) => e("div", { key: c.id, className: "ssn-wkr" },
        e("i", { style: { background: PCOL[colorIdx[c.id] ?? 0] } }),
        e("span", { className: "ssn-wkn", title: c.title }, c.title || "Course"),
        e("span", { className: "ssn-wkt" }, weeklyText(c) || "Times not set")))) : null);

  return e("div", { className: "ss2-ready ssn" },
    e("div", { className: "ssn-head" },
      e("div", null, e("h2", null, "Schedule"), e("p", null, "Your classes and deadlines · " + (friendlyTz() || "Beirut time"))),
      e("div", { className: "ssn-seg", role: "tablist" },
        ["week", "month", "list"].map((v) => e("button", { key: v, type: "button", role: "tab", className: view === v ? "on" : "", onClick: () => setView(v) }, v[0].toUpperCase() + v.slice(1))))),
    err ? e("p", { className: "ssn-err" }, "Some sessions could not load. ", e("button", { type: "button", onClick: onRetry }, "Try again")) : null,
    banner,
    e("div", { className: "ssn-lay" },
      e("div", { className: "ssn-main" }, view === "week" ? weekView : view === "month" ? monthView : listView,
        view !== "list" && activeCourses.length ? e("div", { className: "ssn-lg" }, activeCourses.map((c) => e("span", { key: c.id }, e("i", { style: { background: PCOL[colorIdx[c.id] ?? 0] } }), c.title))) : null),
      side));
}

export function renderStudentScheduleV2(opts = {}) {
  const host = opts?.host;
  if (!host) return false;
  try {
    let root = roots.get(host);
    if (!root) { root = createRoot(host); roots.set(host, root); }
    if (opts.loading) {
      root.render(e(Boundary, null, e(Skeleton)));
      return true;
    }
    root.render(e(Boundary, null, e(App, { opts })));
    opts.onReady?.();
    return true;
  } catch (err) {
    console.error(err);
    try {
      host.innerHTML = "<p class=\"banner\">This section could not load<br>" + String(err?.message || err) + "</p><button class=\"btn btn-sm\" type=\"button\" id=\"ss2Retry\">Retry</button>";
      document.getElementById("ss2Retry")?.addEventListener("click", () => renderStudentScheduleV2(opts));
    } catch (_) {}
    return false;
  }
}
