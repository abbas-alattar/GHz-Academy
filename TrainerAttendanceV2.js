import { friendlyError } from "./friendlyError.js?v=r2";
import { createElement as e, useEffect, useMemo, useState, Component } from "https://esm.sh/react@18.3.1";
import { createRoot } from "https://esm.sh/react-dom@18.3.1/client";
import { createPortal } from "https://esm.sh/react-dom@18.3.1";
import { db } from "./firebase-config.js?v=auth10";
import { addDoc, collection, deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";
import { getTrainerStore, loadTrainerStore, refreshTrainerStore, subscribeTrainerStore, setTrainerCourseId, resolveTrainerCourseId } from "./TrainerStore.js?v=ag1z";
import { CourseSelect, StatusBadge } from "./TrainerHomeworkV2.js?v=r6sz";
import { isCourseLocked } from "./course-lock.js";
import { attendancePct, fmt1 } from "./gradeCalc.js?v=r4qg";
import { exportAttendanceSessionPdf, exportAttendanceMatrixPdf, nameWithId } from "./AdminPdfExport.js?v=r9";
import { showConfirmDialog, showNoticeDialog, showLeaveGradesDialog } from "./ConfirmDialog.js";
import { RowMenu } from "./TrainerRowMenu.js";
import { sessionStatus, sessionDateYmd } from "./sessionStatus.js";

function fbErr(er) { return friendlyError(er); }
function initials(n) { return String(n || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0].toUpperCase()).join("") || "?"; }
function id7(en) {
  const s = String(en?.studentId || en?.id7 || "").replace(/\D/g, "");
  return s ? s.padStart(7, "0").slice(-7) : "—";
}
function todayStr() { return new Date().toISOString().slice(0, 10); }
function sessWhen(s) {
  const d = String(s.date || "");
  const t = String(s.startTime || "00:00");
  const x = new Date(d + "T" + t);
  return isNaN(x) ? 0 : x.getTime();
}
function dayLabel(d) {
  if (!d) return "—";
  const x = new Date(d + "T12:00:00");
  if (isNaN(x)) return d;
  return ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][x.getDay()] + " " + x.getDate() + " " + ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][x.getMonth()];
}
function monthKey(d) {
  if (!d) return "No date";
  const x = new Date(d + "T12:00:00");
  if (isNaN(x)) return d;
  return ["January","February","March","April","May","June","July","August","September","October","November","December"][x.getMonth()] + " " + x.getFullYear();
}
function addDays(d, n) {
  const x = new Date(d + "T12:00:00");
  x.setDate(x.getDate() + n);
  return x.toISOString().slice(0, 10);
}

class Boundary extends Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err) { console.error("TrainerAttendanceV2", err); }
  render() {
    if (this.state.err) return e("div", { className: "th2" }, e("p", { className: "th2-err" }, String(this.state.err?.message || this.state.err)), e("button", { className: "th2-btn", onClick: () => this.setState({ err: null }) }, "Try again"));
    return this.props.children;
  }
}
function Ico({ d }) {
  return e("svg", { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8 }, Array.isArray(d) ? d.map((p, i) => e("path", { key: i, d: p })) : e("path", { d }));
}
function Plus() { return e(Ico, { d: "M12 5v14M5 12h14" }); }
function Cal() { return e(Ico, { d: ["M8 2v4M16 2v4M3 10h18", "M5 4h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2z"] }); }
function Users() { return e(Ico, { d: ["M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2", "M9 11a4 4 0 100-8 4 4 0 000 8"] }); }
function Trend() { return e(Ico, { d: ["M3 17l6-6 4 4 8-8", "M14 7h7v7"] }); }
function Alarm() { return e(Ico, { d: ["M12 8v5l3 2", "M12 21a9 9 0 110-18 9 9 0 010 18z"] }); }

function onlyEnrolled(list, ens) {
  const ok = new Set((ens || []).map((en) => en.uid));
  const seen = new Set();
  return (list || []).filter((a) => {
    if (!ok.has(a.uid)) return false;
    const k = a.sessionId + "|" + a.uid;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
function sessKind(s, marked, enrolled, now = Date.now(), atts) {
  const st = sessionStatus(s, new Date(now), { attendance: atts || (marked ? [{ sessionId: s.id, status: "present" }] : []) });
  if (st === "Cancelled") return { k: "gray", l: "Cancelled" };
  if (st === "Completed") return { k: "graded", l: "Completed" };
  if (st === "In progress") return { k: "soon", l: "In progress" };
  if (st === "Upcoming") return { k: "submitted", l: "Upcoming" };
  return { k: "soon", l: "In progress" };
}

function timeMins(t) {
  const p = String(t || "").split(":");
  const h = Number(p[0]), m = Number(p[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
}
function durChip(start, end) {
  const a = timeMins(start), b = timeMins(end);
  if (a == null || b == null || b <= a) return "";
  const m = b - a;
  const h = Math.floor(m / 60), r = m % 60;
  if (h && r) return h + " h " + r + " m";
  if (h) return h + " h";
  return r + " m";
}
function fmtClock(t) {
  if (!t) return "";
  const p = String(t).split(":");
  return (p[0] || "00").padStart(2, "0") + ":" + (p[1] || "00").padStart(2, "0");
}
function CalPlus() {
  return e("svg", { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8 },
    e("path", { d: "M8 2v4M16 2v4M3 10h18" }),
    e("path", { d: "M5 4h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2z" }),
    e("path", { d: "M12 14v4M10 16h4" }));
}
function LinkIco() {
  return e("svg", { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8 },
    e("path", { d: "M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71" }),
    e("path", { d: "M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71" }));
}

function SessionForm({ courses, uid, go, onClose, edit }) {
  const openC = (courses || []).filter((c) => !isCourseLocked(c));
  const startCid = (() => {
    const cur = (courses || []).find((c) => c.id === edit?.courseId);
    if (cur && !isCourseLocked(cur)) return cur.id;
    return openC[0]?.id || "";
  })();
  const [cid, setCid] = useState(startCid);
  const [title, setTitle] = useState(edit?.title || "");
  const [date, setDate] = useState(edit?.date || todayStr());
  const [start, setStart] = useState(edit?.startTime || "18:00");
  const [end, setEnd] = useState(edit?.endTime || "20:00");
  const [notes, setNotes] = useState(edit?.notes || "");
  const [link, setLink] = useState(edit?.meetingLink || "");
  const [rep, setRep] = useState(false);
  const [weeks, setWeeks] = useState(4);
  const [ferr, setFerr] = useState({});
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const refs = { title: null, date: null, start: null, end: null };
  const course = courses.find((c) => c.id === cid);
  const locked = isCourseLocked(course);
  const nWeeks = Math.max(1, Math.min(20, Number(weeks) || 1));
  const preview = [];
  if (rep && !edit?.id && date) {
    for (let i = 0; i < nWeeks; i++) preview.push(addDays(date, i * 7));
  }
  const dur = durChip(start, end);
  const whenLine = date ? (dayLabel(date) + " · " + fmtClock(start) + " – " + fmtClock(end)) : "";
  const saveLabel = (!edit?.id && preview.length > 1) ? ("Save " + preview.length + " sessions") : "Save session";
  const save = async () => {
    const fe = {};
    if (!cid) fe.course = "Pick a course.";
    if (locked) fe.course = "This course is completed — sessions can't be added";
    if (!title.trim()) fe.title = "Title is required.";
    if (!date) fe.date = "Date is required.";
    if (!start) fe.start = "Start time is required.";
    if (!end) fe.end = "End time is required.";
    const a = timeMins(start), b = timeMins(end);
    if (a != null && b != null && b <= a) fe.end = "End must be after start.";
    setFerr(fe); setErr("");
    const order = ["title", "date", "start", "end"];
    const first = order.find((k) => fe[k]);
    if (first && refs[first]) refs[first].focus();
    if (Object.keys(fe).length) return;
    setBusy(true);
    const base = { courseId: cid, title: title.trim(), date, startTime: start, endTime: end, meetingLink: link.trim(), notes: notes.trim() };
    try {
      if (edit?.id) {
        await updateDoc(doc(db, "sessions", edit.id), { ...base, status: edit.status || "Scheduled", createdBy: uid });
      } else if (preview.length) {
        for (const d of preview) {
          await addDoc(collection(db, "sessions"), { ...base, date: d, status: "Scheduled", createdBy: uid, createdAt: serverTimestamp() });
        }
      } else {
        await addDoc(collection(db, "sessions"), { ...base, status: "Scheduled", createdBy: uid, createdAt: serverTimestamp() });
      }
      setSaved(true);
      refreshTrainerStore(uid);
      setTimeout(() => onClose(), 900);
    } catch (er) { setErr(fbErr(er)); }
    setBusy(false);
  };
  const fld = (lab, kids) => e("div", { className: "th2-dlg-f" }, e("label", null, lab), kids);
  return createPortal(e("div", { className: "th2-dlg-scrim", onClick: (ev) => { if (ev.target === ev.currentTarget) onClose(); } },
    e("div", { className: "th2-dlg th2-sessdlg hfx qfx", role: "dialog", "aria-modal": "true", "aria-labelledby": "th2-sess-title" },
      e("div", { className: "th2-dlg-h" },
        e("span", { className: "th2-dlg-ico", "aria-hidden": true }, e(CalPlus)),
        e("div", null,
          e("h3", { id: "th2-sess-title" }, edit?.id ? "Edit session" : "Add session"),
          e("p", null, course?.title || "Choose a course")
        ),
        e("button", { type: "button", className: "th2-dlg-x", onClick: onClose, "aria-label": "Close" }, "×")
      ),
      e("div", { className: "th2-dlg-b" },
        locked ? e("p", { className: "th2-lockban" }, "This course is completed — sessions can't be added") : null,
        e("div", { className: "th2-sec" }, e("h4", null, e("b", null, "Details"), e("small", null, "Course and session title")),
          fld("Course", e(CourseSelect, { courses, cid, onPick: setCid, hideAll: true, disableLocked: true })),
          ferr.course ? e("span", { className: "th2-ferr" }, ferr.course) : null,
          fld("Title", e("input", { ref: (n) => { refs.title = n; }, value: title, placeholder: "e.g. Session 3 – Antenna basics", onChange: (ev) => setTitle(ev.target.value) })),
          ferr.title ? e("span", { className: "th2-ferr" }, ferr.title) : null),
        e("div", { className: "th2-sec" }, e("h4", null, e("b", null, "Date & time"), e("small", null, "When the session takes place")),
          e("div", { className: "th2-3col" },
            fld("Date", e("input", { ref: (n) => { refs.date = n; }, type: "date", value: date, onChange: (ev) => setDate(ev.target.value) })),
            fld("Start time", e("input", { ref: (n) => { refs.start = n; }, type: "time", value: start, onChange: (ev) => setStart(ev.target.value) })),
            fld("End time", e("input", { ref: (n) => { refs.end = n; }, type: "time", value: end, onChange: (ev) => setEnd(ev.target.value) }))
          ),
          e("div", { className: "tax-durs" }, e("span", null, "Length"),
            [[60, "1 h"], [90, "1.5 h"], [120, "2 h"], [180, "3 h"]].map(([m, l]) => {
              const sm = timeMins(start);
              const on = sm != null && timeMins(end) === sm + m;
              return e("button", { type: "button", key: m, className: on ? "on" : "", disabled: sm == null, onClick: () => { const t = sm + m; if (t >= 24 * 60) return; setEnd(String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0")); } }, l);
            }),
            dur ? e("em", null, dur) : null),
          ferr.date || ferr.start || ferr.end ? e("span", { className: "th2-ferr" }, ferr.date || ferr.start || ferr.end) : null,
          whenLine ? e("p", { className: "tax-when" }, e(Cal), " ", whenLine) : null),
        !edit?.id ? e("div", { className: "th2-sec" }, e("h4", null, e("b", null, "Repeat"), e("small", null, "Create the same session every week")),
          e("div", { className: "th2-swrow" },
            e("button", { type: "button", className: "th2-sw" + (rep ? " on" : ""), role: "switch", "aria-checked": rep, onClick: () => setRep(!rep) }, e("span")),
            e("span", { className: "th2-swlab" }, rep ? "Repeat weekly" : "Just this date"),
            rep ? e("span", { className: "th2-step" },
              e("span", null, "for"),
              e("button", { type: "button", onClick: () => setWeeks(Math.max(1, nWeeks - 1)), "aria-label": "Fewer weeks" }, "−"),
              e("input", { type: "number", min: 1, max: 20, value: nWeeks, onChange: (ev) => setWeeks(ev.target.value) }),
              e("button", { type: "button", onClick: () => setWeeks(Math.min(20, nWeeks + 1)), "aria-label": "More weeks" }, "+"),
              e("span", null, "weeks")
            ) : null
          ),
          rep && preview.length ? e("div", { className: "tax-prev" }, preview.map((d) => e("span", { key: d }, dayLabel(d)))) : null
        ) : null,
        e("div", { className: "th2-sec" }, e("h4", null, e("b", null, "Online & notes"), e("small", null, "Optional")),
          fld("Online link", e("div", { className: "th2-dlg-wrap" }, e("span", { className: "ic" }, e(LinkIco)), e("input", { value: link, placeholder: "https://zoom.us/… or Google Meet link", onChange: (ev) => setLink(ev.target.value) }))),
          fld("Notes", e("textarea", { rows: 3, value: notes, placeholder: "Topics, room, anything students should know", onChange: (ev) => setNotes(ev.target.value) }))),
        err ? e("p", { className: "th2-err" }, err) : null
      ),
      e("div", { className: "th2-dlg-ft" },
        e("button", { type: "button", className: "th2-btn", onClick: onClose }, "Cancel"),
        e("button", { type: "button", className: "th2-btn pri", disabled: busy || locked, onClick: save }, busy ? "Saving…" : saveLabel)
      ),
      saved ? e("div", { className: "th2-savedbox" }, "Saved") : null
    )
  ), document.body);
}

function attListHash(courseId) {
  return courseId ? ("attendance?course=" + courseId) : "attendance";
}
/** Attendance can only be taken once the session has started (Beirut time). */
function notYetStarted(s) {
  if (!s || !sessionDateYmd(s)) return false;
  return sessionStatus(s, new Date(), {}) === "Upcoming" && !(s.attendanceSaved || s.marked || s.markedCount > 0);
}
function MarkPage({ pack, uid, go, sessionId }) {
  const sess = (pack.sessions || []).find((s) => s.id === sessionId);
  const course = (pack.courses || []).find((c) => c.id === sess?.courseId);
  const locked = isCourseLocked(course);
  const ens = (pack.enrollments || []).filter((en) => en.courseId === sess?.courseId && String(en.status || "").toLowerCase() !== "cancelled");
  useEffect(() => { if (sess?.courseId) setTrainerCourseId("attendance", sess.courseId); }, [sess?.courseId]);
  const savedMarks = {};
  (pack.attendance || []).filter((a) => a.sessionId === sessionId).forEach((a) => { savedMarks[a.uid] = { status: a.status || "", note: a.note || "" }; });
  const [base, setBase] = useState(savedMarks);
  const [draft, setDraft] = useState(savedMarks);
  const [q, setQ] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedBox, setSavedBox] = useState(false);
  const [localAtt, setLocalAtt] = useState({});
  useEffect(() => {
    setBase(savedMarks);
    setDraft((d) => {
      const dirty = ens.some((en) => (d[en.uid]?.status || "") !== (base[en.uid]?.status || "") || (d[en.uid]?.note || "") !== (base[en.uid]?.note || ""));
      return dirty ? d : savedMarks;
    });
  }, [sessionId]);
  const vis = ens.filter((en) => ((en.studentName || "") + " " + id7(en)).toLowerCase().includes(q.toLowerCase()));
  const dirtyN = ens.filter((en) => (draft[en.uid]?.status || "") !== (base[en.uid]?.status || "") || (draft[en.uid]?.note || "") !== (base[en.uid]?.note || "")).length;
  const setSt = (id, st) => setDraft((p) => ({ ...p, [id]: { ...(p[id] || {}), status: (p[id]?.status === st ? "" : st) } }));
  const n = (st) => ens.filter((en) => draft[en.uid]?.status === st).length;
  const back = () => go(attListHash(sess?.courseId));
  const save = async (uids, { stay } = {}) => {
    if (locked || notYetStarted(sess)) return false;
    setSaving(true);
    const list = uids || ens.filter((en) => (draft[en.uid]?.status || "") !== (base[en.uid]?.status || "") || (draft[en.uid]?.note || "") !== (base[en.uid]?.note || "")).map((en) => en.uid);
    const jobs = list.map((id) => {
      const en = ens.find((x) => x.uid === id);
      const m = draft[id] || {};
      if (!m.status) return Promise.resolve({ id, ok: true, skip: true });
      return setDoc(doc(db, "attendance", sessionId + "_" + id), {
        sessionId, courseId: sess.courseId, uid: id, studentName: en?.studentName || "",
        status: m.status, note: m.note || "", markedBy: uid, markedAt: serverTimestamp()
      }).then(() => ({ id, ok: true })).catch((er) => ({ id, ok: false, er }));
    });
    const settled = await Promise.allSettled(jobs);
    const results = settled.map((r, i) => r.status === "fulfilled" ? r.value : { id: list[i], ok: false, er: r.reason });
    const bad = results.filter((r) => !r.ok);
    setSaving(false);
    if (!bad.length) {
      try { await updateDoc(doc(db, "sessions", sessionId), { status: "Completed" }); } catch (_) {}
      const next = { ...draft };
      setBase(next);
      setLocalAtt((p) => {
        const o = { ...p };
        ens.forEach((en) => { if (next[en.uid]?.status) o[en.uid] = next[en.uid].status; });
        return o;
      });
      setSavedBox(true);
      try { window.__ghzBumpActive?.(); } catch (_) {}
      if (sess?.courseId) setTrainerCourseId("attendance", sess.courseId);
      refreshTrainerStore(uid);
      if (!stay) { /* stay on page */ }
      return true;
    }
    const lines = bad.map((r) => (ens.find((x) => x.uid === r.id)?.studentName || r.id) + ": " + fbErr(r.er)).join("\n");
    await showNoticeDialog({ tone: "danger", title: "Could not save", message: lines, retry: true, onRetry: () => save(bad.map((r) => r.id), { stay: true }) });
    return false;
  };
  const leave = async (next) => {
    if (!dirtyN) { next?.(); return true; }
    const a = await showLeaveGradesDialog();
    if (a === "stay") return false;
    if (a === "discard") { setDraft(base); next?.(); return true; }
    const ok = await save(undefined, { stay: true });
    if (ok) next?.();
    return !!ok;
  };
  useEffect(() => {
    window.__ghzTrainerLeave = () => leave(() => {});
    return () => { window.__ghzTrainerLeave = null; };
  }, [dirtyN, draft, base]);
  useEffect(() => {
    const onK = (ev) => {
      if (["INPUT", "TEXTAREA"].includes(ev.target.tagName)) return;
      const map = { p: "present", l: "late", a: "absent", e: "excused" };
      const st = map[ev.key?.toLowerCase()];
      if (!st || !vis[0]) return;
      setSt(vis[0].uid, st);
    };
    window.addEventListener("keydown", onK);
    return () => window.removeEventListener("keydown", onK);
  });
  useEffect(() => {
    const onB = (ev) => { if (dirtyN) { ev.preventDefault(); ev.returnValue = ""; } };
    window.addEventListener("beforeunload", onB);
    return () => window.removeEventListener("beforeunload", onB);
  }, [dirtyN]);
  if (!sess) return e("div", { className: "th2" }, e("p", { className: "th2-err" }, "Session not found"), e("button", { type: "button", className: "th2-backpill", "data-nav": attListHash(resolveTrainerCourseId("attendance", { courses: pack.courses })), "aria-label": "Back to Attendance" }, "← Attendance"));
  if (notYetStarted(sess)) {
    return e("div", { className: "th2 th2-att tgx tam" },
      e("button", { type: "button", className: "thr-back", "data-nav": attListHash(sess.courseId), "aria-label": "Back to Attendance" }, "← Back to sessions"),
      e("div", { className: "th2-lockban" }, "Attendance opens when the session starts — " + dayLabel(sess.date) + " at " + (sess.startTime || "") + " (Beirut time)."),
      e("p", { className: "th2-sub" }, (sess.title || "Session") + " has not started yet, so attendance can't be taken or edited."));
  }
  const segs = [["present", "Present", "ok"], ["late", "Late", "warn"], ["absent", "Absent", "bad"], ["excused", "Excused", "info"]];
  const unm = ens.length - n("present") - n("late") - n("absent") - n("excused");
  const durL = durChip(sess.startTime, sess.endTime);
  return e("div", { className: "th2 th2-att tgx tam" },
    e("button", { type: "button", className: "thr-back", "data-nav": attListHash(sess.courseId), "aria-label": "Back to Attendance" }, "← Back to sessions"),
    locked ? e("div", { className: "th2-lockban" }, "Course completed — attendance is locked") : null,
    e("div", { className: "thr-hero" },
      e("div", { className: "thr-hl" },
        e("small", { className: "thr-course" }, course?.title || "", " ", e(StatusBadge, { course })),
        e("h2", null, sess.title || "Session"),
        e("div", { className: "thr-meta" },
          e("span", null, dayLabel(sess.date)),
          e("span", null, (sess.startTime || "") + " – " + (sess.endTime || "")),
          durL ? e("span", null, durL) : null,
          e("span", null, ens.length + " students"),
          sess.meetingLink ? e("a", { className: "tam-link", href: sess.meetingLink, target: "_blank", rel: "noopener" }, "Open online link ↗") : null))
    ),
    e("div", { className: "tam-stats" },
      [["Present", n("present"), "ok"], ["Late", n("late"), "warn"], ["Absent", n("absent"), "bad"], ["Excused", n("excused"), "info"], ["Not marked", unm, "none"]].map(([l, v, k]) =>
        e("div", { key: l, className: "tam-stat " + k }, e("strong", null, String(v)), e("span", null, l)))
    ),
    e("div", { className: "th2-grd-toolbar" },
      e("input", { type: "search", placeholder: "Search students", value: q, onChange: (ev) => setQ(ev.target.value) }),
      !locked ? e("button", { className: "th2-btn nowrap", onClick: async () => { const ok = await showConfirmDialog({ title: "Mark all present?", message: "Every student will be marked present.", confirmLabel: "Mark all" }); if (ok && ok.ok !== false) setDraft((p) => { const n = { ...p }; ens.forEach((en) => { n[en.uid] = { ...(n[en.uid] || {}), status: "present" }; }); return n; }); } }, "Mark all present") : null,
      !locked ? e("button", { className: "th2-btn nowrap", onClick: () => setDraft(base) }, "Reset") : null,
      !locked ? e("button", { className: "th2-btn pri nowrap", disabled: saving || !dirtyN, onClick: () => save(undefined, { stay: true }) }, saving ? "Saving…" : "Save attendance") : null,
      e("button", { className: "th2-btn nowrap", onClick: () => {
        const sorted = vis.slice().sort((a, b) => String(a.studentName || "").localeCompare(String(b.studentName || "")));
        const fullDate = (() => { try { return new Date(sess.date + "T12:00:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }); } catch { return sess.date; } })();
        const timeLine = (sess.startTime || "") + " – " + (sess.endTime || "") + " (Beirut time)";
        const dur = durChip(sess.startTime, sess.endTime);
        const who = document.getElementById("userName")?.textContent?.trim() || "";
        const rows = sorted.map((en) => {
          const st = draft[en.uid]?.status || "";
          const info = attendancePct(sess.courseId, en.uid, { ...pack, sessionId, status: st });
          const lab = st === "present" ? "Present" : st === "late" ? "Late" : st === "absent" ? "Absent" : st === "excused" ? "Excused" : "Not marked";
          return { name: en.studentName, id: id7(en), email: en.email || en.studentEmail || "", status: st, statusLabel: lab, pct: info.display, absences: info.absent };
        });
        const marked = n("present") + n("late") + n("absent");
        const rate = marked ? fmt1(((n("present") + n("late")) / marked) * 100) + "%" : "—";
        exportAttendanceSessionPdf({ session: { ...sess, fullDate, timeLine }, course, trainerName: who, rows, counts: { present: n("present"), late: n("late"), absent: n("absent"), excused: n("excused") }, rate, duration: dur });
      } }, "View PDF"),
      e("button", { className: "th2-btn nowrap", onClick: () => {
        const sorted = vis.slice().sort((a, b) => String(a.studentName || "").localeCompare(String(b.studentName || "")));
        const head = ["#", "Name (ID)", "Student ID", "Email", "Status", "Attendance in course %", "Absences"];
        const lines = [head.join(",")].concat(sorted.map((en, i) => {
          const st = draft[en.uid]?.status || "not marked";
          const info = attendancePct(sess.courseId, en.uid, { ...pack, sessionId, status: draft[en.uid]?.status });
          const lab = st === "present" ? "Present" : st === "late" ? "Late" : st === "absent" ? "Absent" : st === "excused" ? "Excused" : "Not marked";
          const ni = nameWithId(en.studentName, id7(en));
          return [i + 1, ni.label, ni.id, en.email || en.studentEmail || "", lab, info.display, info.absent].map((x) => '"' + String(x).replace(/"/g, '""') + '"').join(",");
        }));
        const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" })); a.download = "attendance.csv"; a.click();
      } }, "Export CSV")
    ),
    e("div", { className: "th2-card" },
      e("table", { className: "th2-table th2-grd-table tam-table" },
        e("thead", null, e("tr", null, e("th", null, "#"), e("th", { className: "th2-stul" }, "Student"), e("th", null, "Mark"), e("th", null, "Attendance in course"))),
        e("tbody", null, vis.map((en, i) => {
          const m = draft[en.uid] || {};
          const info = attendancePct(sess.courseId, en.uid, { ...pack, sessionId, status: m.status });
          return e("tr", { key: en.uid, className: "tam-r " + (m.status || "none") },
            e("td", null, String(i + 1)),
            e("td", { className: "th2-stul" }, e("div", { className: "ha1-stu" }, e("span", { className: "ha1-av" }, initials(en.studentName)), e("span", { className: "ha1-stun" }, e("b", null, en.studentName || "Student"), e("span", { className: "ha1-id" }, id7(en))))),
            e("td", null, e("div", { className: "th2-seg" }, segs.map(([st, lab, cls]) => e("button", { key: st, type: "button", className: "th2-segb " + cls + (m.status === st ? " on" : ""), disabled: locked, onClick: () => setSt(en.uid, st) }, lab)))),
            e("td", { title: info.tip }, info.pct == null ? "—" : info.display + "%")
          );
        }))
      ),
      dirtyN && !locked ? e("div", { className: "th2-unsaved" }, e("span", null, dirtyN + " unsaved change" + (dirtyN === 1 ? "" : "s")), e("button", { className: "th2-btn", onClick: () => setDraft(base) }, "Discard"), e("button", { className: "th2-btn pri", disabled: saving, onClick: () => save(undefined, { stay: true }) }, saving ? "Saving…" : "Save")) : null
    ),
    savedBox ? e("div", { className: "th2-savedbox" }, e("div", null, "Saved"), e("div", { className: "th2-savedacts" }, e("button", { className: "th2-btn", onClick: () => setSavedBox(false) }, "Stay"), e("button", { className: "th2-btn pri", onClick: back }, "Back to sessions"))) : null
  );
}

function ListPage({ pack, uid, go, courseId }) {
  const courses = pack.courses || [];
  const [cid, setCid] = useState(() => resolveTrainerCourseId("attendance", { hashId: courseId, courses }));
  const [chip, setChip] = useState("All");
  const [form, setForm] = useState(null);
  const [byStu, setByStu] = useState(false);
  useEffect(() => {
    const next = resolveTrainerCourseId("attendance", { hashId: courseId, courses });
    if (next && next !== cid) setCid(next);
  }, [courseId, courses]);
  const pick = (id) => {
    setCid(id);
    setTrainerCourseId("attendance", id);
    go(attListHash(id));
  };
  const course = courses.find((c) => c.id === cid);
  const locked = isCourseLocked(course);
  const sessAll = (pack.sessions || []).filter((s) => (!cid || s.courseId === cid) && s.status !== "Cancelled");
  const ens = (pack.enrollments || []).filter((en) => (!cid || en.courseId === cid) && String(en.status || "").toLowerCase() !== "cancelled");
  const atts = onlyEnrolled(pack.attendance, ens);
  const now = Date.now();
  const today = todayStr();
  const chipTest = {
    All: () => true,
    Today: (r) => r.s.date === today,
    Upcoming: (r) => sessWhen(r.s) > now && r.s.date !== today,
    Past: (r) => sessWhen(r.s) < now && r.s.date !== today,
    "To mark": (r) => r.kind.l !== "Completed" && r.kind.l !== "Upcoming" && !r.marked
  };
  const rowsAll = sessAll.map((s) => {
    const marked = atts.filter((a) => a.sessionId === s.id && a.status).length;
    const kind = sessKind(s, marked, ens.length, now, atts);
    return { s, marked, kind };
  });
  const chipCnt = Object.fromEntries(Object.keys(chipTest).map((k) => [k, rowsAll.filter(chipTest[k]).length]));
  const rows = rowsAll.filter(chipTest[chip] || chipTest.All).sort((a, b) => sessWhen(a.s) - sessWhen(b.s));
  const sessSorted = sessAll.slice().sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")) || String(a.startTime || "").localeCompare(String(b.startTime || "")));
  const shortSess = (s) => {
    try {
      const d = new Date(s.date + "T12:00:00");
      if (!isNaN(d)) return d.getDate() + " " + ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][d.getMonth()];
    } catch {}
    return s.date || "—";
  };
  const stuInfos = ens.map((en) => attendancePct(cid, en.uid, pack));
  const rowPcts = stuInfos.map((x) => x.pct).filter((n) => n != null);
  const avg = rowPcts.length ? fmt1(rowPcts.reduce((a, b) => a + b, 0) / rowPcts.length) : "—";
  const toMark = sessAll.filter((s) => { const mk = atts.filter((a) => a.sessionId === s.id && a.status).length; const k = sessKind(s, mk, ens.length, now, atts); return k.l !== "Completed" && k.l !== "Upcoming" && !mk; }).length;
  const next = sessAll.filter((s) => sessWhen(s) >= now).sort((a, b) => sessWhen(a) - sessWhen(b))[0];
  let lastM = "";
  const pdfMatrix = () => {
    const who = document.getElementById("userName")?.textContent?.trim() || "";
    const sessions = sessSorted.map((s) => ({ id: s.id, title: s.title || "", date: s.date, shortDate: shortSess(s) }));
    const rows = ens.slice().sort((a, b) => String(a.studentName || "").localeCompare(String(b.studentName || ""))).map((en) => {
      const info = attendancePct(cid, en.uid, pack);
      const marks = {};
      sessSorted.forEach((s) => { marks[s.id] = (atts.find((a) => a.sessionId === s.id && a.uid === en.uid) || {}).status || ""; });
      return { name: en.studentName, id: id7(en), marks, pct: info.display, absences: info.absent };
    });
    exportAttendanceMatrixPdf({ course, trainerName: who, sessions, rows });
  };
  const exportCsv = () => {
    const head = ["Name (ID)", "Student ID", ...sessSorted.map((s) => shortSess(s)), "Attendance %", "Absences"];
    const lines = [head.join(",")].concat(ens.map((en) => {
      const info = attendancePct(cid, en.uid, pack);
      const ni = nameWithId(en.studentName, id7(en));
      const cells = sessSorted.map((s) => {
        const st = (atts.find((a) => a.sessionId === s.id && a.uid === en.uid) || {}).status || "";
        return st === "present" ? "P" : st === "late" ? "L" : st === "absent" ? "A" : st === "excused" ? "E" : "";
      });
      return [ni.label, ni.id, ...cells, info.display, info.absent].map((x) => '"' + String(x).replace(/"/g, '""') + '"').join(",");
    }));
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" })); a.download = "attendance-matrix.csv"; a.click();
  };
  const doneN = rowsAll.filter((r) => r.marked > 0).length;
  const avgN = Number(avg);
  return e("div", { className: "th2 th2-att thx tax" },
    pack.sessErr ? e("p", { className: "th2-err" }, pack.sessErr, " ", e("button", { className: "th2-btn", onClick: () => refreshTrainerStore(uid) }, "Try again")) : null,
    e("div", { className: "th2-head" },
      e("div", null, e("h2", null, "Attendance"), e("p", null, "Schedule sessions and take attendance")),
      e("div", { className: "th2-head-acts" },
        e("button", { className: "th2-btn th2-avgbtn", onClick: pdfMatrix }, "View PDF"),
        e("button", { className: "th2-btn th2-avgbtn", onClick: exportCsv }, "Export CSV"),
        e("button", { className: "th2-create", disabled: locked, title: locked ? "Course is completed" : "", onClick: () => setForm({}) }, e(Plus), " Add session")
      )
    ),
    e("div", { className: "thx-course" },
      e("label", null, "Course"),
      e(CourseSelect, { courses, cid, counts: Object.fromEntries(courses.map((c) => [c.id, { items: (pack.sessions || []).filter((s) => s.courseId === c.id && s.status !== "Cancelled").length, students: (pack.enrollments || []).filter((en) => en.courseId === c.id && String(en.status || "").toLowerCase() !== "cancelled").length }])), countNoun: "session", hideAll: true, onPick: pick }),
      e("span", { className: "thx-meta" }, ens.length + " students · " + sessAll.length + " sessions")
    ),
    locked ? e("div", { className: "th2-lockban" }, "This course is completed and read-only.") : null,
    e("div", { className: "thx-stats" },
      e("div", { className: "thx-stat" }, e("strong", null, String(sessAll.length)), e("span", null, "Sessions"), e("small", null, doneN + " with attendance taken")),
      e("div", { className: "thx-stat" }, e("strong", { className: avgN >= 75 ? "g" : "a" }, avg === "—" ? "—" : avg + "%"), e("span", null, "Average attendance"),
        e("div", { className: "thx-meter" }, e("i", { style: { width: Math.min(100, avgN || 0) + "%", background: avgN >= 75 ? "#16A34A" : "#F59E0B" } })), e("small", null, "Present or late, all students")),
      e("div", { className: "thx-stat" + (toMark ? " hot" : "") }, e("strong", { className: "v" }, String(toMark)), e("span", null, "To mark"), e("small", null, toMark ? "Past sessions without attendance" : "You're all caught up")),
      e("div", { className: "thx-stat" }, e("strong", { className: "tax-next" }, next ? dayLabel(next.date) : "—"), e("span", null, "Next session"), e("small", null, next ? ((next.startTime || "") + (next.endTime ? " – " + next.endTime : "")) : "Nothing scheduled"))
    ),
    e("div", { className: "thx-bar" },
      e("div", { className: "thx-tabs", role: "tablist" }, Object.keys(chipTest).map((c) =>
        e("button", { key: c, type: "button", role: "tab", "aria-selected": chip === c && !byStu, className: (chip === c && !byStu ? "on" : "") + (c === "To mark" && chipCnt[c] ? " hot" : ""), onClick: () => { setByStu(false); setChip(c); } }, c, e("span", null, String(chipCnt[c] || 0))))),
      e("div", { className: "tax-view" },
        e("button", { type: "button", className: !byStu ? "on" : "", onClick: () => setByStu(false) }, "Sessions"),
        e("button", { type: "button", className: byStu ? "on" : "", onClick: () => setByStu(true) }, "By student"))
    ),
    byStu ? e("div", { className: "th2-card th2-grd-wrap" },
      e("table", { className: "th2-table" },
        e("thead", null, e("tr", null, e("th", null, "Student"), sessSorted.map((s) => e("th", { key: s.id }, shortSess(s))), e("th", null, "%"))),
        e("tbody", null, ens.map((en) => {
          const info = attendancePct(cid, en.uid, pack);
          return e("tr", { key: en.uid },
          e("td", null, en.studentName),
          sessSorted.map((s) => {
            const st = (atts.find((a) => a.sessionId === s.id && a.uid === en.uid) || {}).status;
            const lab = st === "present" ? "Present" : st === "late" ? "Late" : st === "absent" ? "Absent" : st === "excused" ? "Excused" : "Not marked";
            return e("td", { key: s.id }, e("i", { className: "th2-dot " + (st || "none"), title: lab + " · " + shortSess(s) }));
          }),
          e("td", { title: info.tip }, info.pct == null ? "—" : info.display + "%")
          );
        }))
      ),
      e("div", { className: "th2-legend" },
        [["present", "Present"], ["late", "Late"], ["absent", "Absent"], ["excused", "Excused"], ["none", "Not marked"]].map(([k, l]) => e("span", { key: k }, e("i", { className: "th2-dot " + k }), l))
      )
    ) : (!rows.length ? e("div", { className: "thx-empty" }, e("span", { className: "thx-eico" }, e(Cal)), e("b", null, sessAll.length ? "No sessions in this view" : "No sessions yet"), e("p", null, sessAll.length ? "Try another tab." : "Add a session to start taking attendance."),
        sessAll.length ? e("button", { type: "button", className: "th2-btn", onClick: () => setChip("All") }, "Show all sessions") : e("button", { type: "button", className: "th2-create", disabled: locked, onClick: () => setForm({}) }, e(Plus), " Add session")) :
      e("div", { className: "thx-table" },
        e("div", { className: "thx-row thx-h tax-row" }, e("div", null, "Session"), e("div", null, "Date & time"), e("div", null, "Marked"), e("div", null, "Present"), e("div", null, "Status"), e("div", null, "Actions")),
        rows.flatMap((r) => {
          const mk = monthKey(r.s.date);
          const monthN = rows.filter((x) => monthKey(x.s.date) === mk).length;
          const head = mk !== lastM ? [(lastM = mk, e("div", { key: "m" + mk, className: "tax-month" }, String(mk), e("span", null, monthN + " session" + (monthN === 1 ? "" : "s"))))] : [];
          const courseS = courses.find((c) => c.id === r.s.courseId);
          const pct = ens.length ? Math.round((r.marked / ens.length) * 100) : 0;
          const present = atts.filter((a) => a.sessionId === r.s.id && (a.status === "present" || a.status === "late")).length;
          const pPct = r.marked ? Math.round((present / r.marked) * 100) : null;
          const upcoming = r.kind.l === "Upcoming";
          const completed = r.kind.l === "Completed" && r.marked > 0;
          const needs = !upcoming && !r.marked;
          const goMark = () => { setTrainerCourseId("attendance", r.s.courseId); go("attendance/" + r.s.id); };
          const rawT = String(r.s.title || "").trim();
          const generic = !rawT || /^session$/i.test(rawT) || rawT === "\u2014" || rawT === "-";
          const sessN = sessAll.slice().sort((a, b) => sessWhen(a) - sessWhen(b)).findIndex((x) => x.id === r.s.id) + 1;
          const sessTitle = generic ? ("Session " + (sessN || 1)) : rawT;
          const extra = [r.s.notes, r.s.note, r.s.location, r.s.room].filter(Boolean).join(" \u00b7 ");
          const link = r.s.meetingLink || r.s.link || "";
          return head.concat([e("div", { key: r.s.id, className: "thx-row tax-row" + (needs ? " need" : "") + (r.s.date === today ? " today" : "") },
            e("div", { className: "thx-hw" },
              e("span", { className: "thx-title", title: sessTitle }, e("i", { className: "tax-n" }, String(sessN || "")), sessTitle),
              extra || link ? e("small", null, extra, extra && link ? " · " : "", link ? e("a", { href: link, target: "_blank", rel: "noopener", onClick: (ev) => ev.stopPropagation() }, "Online link") : null) : null),
            e("div", { className: "thx-due" }, e("b", null, dayLabel(r.s.date)), e("small", null, (r.s.startTime || "") + (r.s.endTime ? " – " + r.s.endTime : "") + (r.s.date === today ? " · Today" : ""))),
            e("div", { className: "thx-subm" }, e("b", null, r.marked, e("span", null, " / " + ens.length)), e("i", null, e("em", { style: { width: pct + "%" } }))),
            e("div", { className: "thx-gr" }, e("b", { className: pPct == null ? "" : pPct >= 75 ? "tgl-ok" : "tgl-bad" }, pPct == null ? "—" : pPct + "%"), e("small", null, r.marked ? present + " present or late" : "Not taken yet")),
            e("div", null, e("span", { className: "thx-pill " + (upcoming ? "soon" : completed ? "open" : needs ? "closed tax-due" : "open") }, upcoming ? "Upcoming" : completed ? "Taken" : needs ? "To mark" : r.kind.l)),
            e("div", { className: "thx-acts" },
              upcoming ? e("button", { className: "thx-btn", disabled: true, title: "Available when the session starts" }, "Not started")
                : completed ? e("button", { className: "thx-btn", onClick: goMark }, "Edit")
                : e("button", { className: "thx-btn pri tax-markbtn", onClick: goMark }, "Take attendance"),
              e(RowMenu, { locked: isCourseLocked(courseS), items: [
                { label: "Edit session", icon: "edit", lockWhenDone: true, onClick: () => setForm(r.s) },
                { label: "Duplicate", icon: "dup", lockWhenDone: true, onClick: async () => { try { await addDoc(collection(db, "sessions"), { courseId: r.s.courseId, title: r.s.title, date: r.s.date, startTime: r.s.startTime, endTime: r.s.endTime, meetingLink: r.s.meetingLink || "", notes: r.s.notes || "", status: "Scheduled", createdBy: uid, createdAt: serverTimestamp() }); refreshTrainerStore(uid); } catch (er) { await showNoticeDialog({ tone: "danger", title: "Could not duplicate", message: fbErr(er) }); } } },
                { label: "Delete", icon: "del", danger: true, lockWhenDone: true, onClick: async () => { const ok = await showConfirmDialog({ title: "Delete session?", message: "This cannot be undone.", tone: "danger", confirmLabel: "Delete" }); if (!ok || ok.ok === false) return; try { await deleteDoc(doc(db, "sessions", r.s.id)); refreshTrainerStore(uid); } catch (er) { await showNoticeDialog({ tone: "danger", title: "Could not delete", message: fbErr(er) }); } } }
              ] }))
          )]);
        })
      )),
    form ? e(SessionForm, { courses, uid, go, edit: form.id ? form : { courseId: cid }, onClose: () => setForm(null) }) : null
  );
}

function isPhoneAtt() {
  try { return window.matchMedia("(max-width: 767px)").matches; } catch { return false; }
}
function chipLabel(s) {
  const d = dayLabel(s.date);
  const p = String(s.startTime || "").split(":");
  let clock = s.startTime || "";
  if (p.length >= 2) {
    let h = Number(p[0]); const m = p[1];
    const ap = h >= 12 ? "PM" : "AM";
    h = (h % 12) || 12;
    clock = h + ":" + m + " " + ap;
  }
  return d + " · " + clock;
}
function PhoneAttFlow({ pack, uid, go, sessionId, courseId }) {
  const courses = pack.courses || [];
  const [cid, setCid] = useState(courseId || resolveTrainerCourseId("attendance", { courses }) || courses[0]?.id || "");
  const sessAll = (pack.sessions || []).filter((s) => s.courseId === cid && s.status !== "Cancelled").slice().sort((a, b) => sessWhen(a) - sessWhen(b));
  const atts = onlyEnrolled(pack.attendance, (pack.enrollments || []).filter((en) => en.courseId === cid && String(en.status || "").toLowerCase() !== "cancelled"));
  const today = todayStr();
  const pickDefault = () => {
    if (sessionId && sessAll.some((s) => s.id === sessionId)) return sessionId;
    const toMark = sessAll.find((s) => {
      const mk = atts.filter((a) => a.sessionId === s.id && a.status).length;
      return mk === 0 && s.date >= today;
    }) || sessAll.find((s) => !atts.some((a) => a.sessionId === s.id && a.status)) || sessAll[0];
    return toMark?.id || "";
  };
  const [sid, setSid] = useState(pickDefault);
  useEffect(() => { setSid(pickDefault()); }, [cid, sessionId, sessAll.length]);
  const sess = sessAll.find((s) => s.id === sid) || sessAll[0];
  const course = courses.find((c) => c.id === cid);
  const locked = isCourseLocked(course);
  const ens = (pack.enrollments || []).filter((en) => en.courseId === cid && String(en.status || "").toLowerCase() !== "cancelled")
    .slice().sort((a, b) => String(a.studentName || "").localeCompare(String(b.studentName || "")));
  const savedMarks = {};
  (atts).filter((a) => a.sessionId === sess?.id).forEach((a) => { savedMarks[a.uid] = { status: a.status || "", note: a.note || "" }; });
  const [draft, setDraft] = useState(savedMarks);
  const [base, setBase] = useState(savedMarks);
  const [saving, setSaving] = useState(false);
  const [noteFor, setNoteFor] = useState("");
  useEffect(() => { setDraft(savedMarks); setBase(savedMarks); }, [sess?.id]);
  useEffect(() => {
    console.log("[ghz-attendance-phone]", cid, ens.length, sessAll.length, atts.filter((a) => a.courseId === cid).length);
  }, [cid, ens.length, sessAll.length]);
  const setSt = (id, st) => setDraft((p) => ({ ...p, [id]: { ...(p[id] || {}), status: st } }));
  const n = (st) => ens.filter((en) => draft[en.uid]?.status === st).length;
  const unmarked = ens.length - n("present") - n("late") - n("absent") - n("excused");
  const markedN = ens.length - unmarked;
  const save = async () => {
    if (!sess || locked) return;
    setSaving(true);
    const jobs = ens.map((en) => {
      const m = draft[en.uid] || {};
      if (!m.status) return Promise.resolve({ ok: true });
      return setDoc(doc(db, "attendance", sess.id + "_" + en.uid), {
        sessionId: sess.id, courseId: cid, uid: en.uid, studentName: en.studentName || "",
        status: m.status, note: m.note || "", markedBy: uid, markedAt: serverTimestamp()
      }).then(() => ({ ok: true })).catch((er) => ({ ok: false, er }));
    });
    const results = await Promise.all(jobs);
    setSaving(false);
    if (results.some((r) => !r.ok)) {
      await showNoticeDialog({ tone: "danger", title: "Could not save", message: "Try again." });
      return;
    }
    try { await updateDoc(doc(db, "sessions", sess.id), { status: "Completed" }); } catch (_) {}
    setBase(draft);
    refreshTrainerStore(uid);
  };
  return e("div", { className: "att3" },
    e("select", { className: "att3-course", value: cid, onChange: (ev) => { setCid(ev.target.value); setTrainerCourseId("attendance", ev.target.value); } },
      courses.map((c) => e("option", { key: c.id, value: c.id }, c.title || "Course"))
    ),
    e("div", { className: "att3-chips", role: "listbox", "aria-label": "Sessions" },
      sessAll.map((s) => {
        const mk = atts.filter((a) => a.sessionId === s.id && a.status).length;
        const st = s.date === today ? "today" : (mk ? "taken" : "mark");
        return e("button", { key: s.id, type: "button", className: "att3-chip" + (s.id === sess?.id ? " on" : ""), onClick: () => setSid(s.id) },
          e("i", { className: "att3-dot " + st }), chipLabel(s));
      })
    ),
    e("p", { className: "att3-tz" }, "Beirut time"),
    !sessAll.length ? e("div", { className: "th2-empty th2-empty-sess" }, e(Cal), e("p", null, "No sessions yet"), e("span", null, "Sessions appear here when the course has a schedule")) : null,
    sess ? e("div", { className: "att3-sum" },
      e("div", { className: "att3-counts" },
        e("span", { className: "c-p" }, "Present ", n("present")),
        e("span", { className: "c-l" }, "Late ", n("late")),
        e("span", { className: "c-a" }, "Absent ", n("absent")),
        e("span", { className: "c-n" }, "Not marked ", unmarked)
      ),
      e("div", { className: "att3-bar" }, e("i", { style: { width: (ens.length ? Math.round(markedN / ens.length * 100) : 0) + "%" } }))
    ) : null,
    sess ? e("div", { className: "att3-acts" },
      e("button", { type: "button", className: "att3-out", disabled: locked, onClick: () => setDraft((p) => { const n = { ...p }; ens.forEach((en) => { n[en.uid] = { ...(n[en.uid] || {}), status: "present" }; }); return n; }) }, "Mark all present"),
      e("button", { type: "button", className: "att3-out", disabled: locked, onClick: () => setDraft(base) }, "Reset")
    ) : null,
    e("div", { className: "att3-list" }, ens.map((en) => {
      const st = draft[en.uid]?.status || "";
      const info = attendancePct(cid, en.uid, pack);
      const pct = info.pct == null ? "—" : info.display + "%";
      return e("div", { key: en.uid, className: "att3-row" },
        e("span", { className: "att3-av" }, initials(en.studentName)),
        e("div", { className: "att3-meta" },
          e("strong", null, en.studentName || "Student"),
          e("span", null, "Attendance " + pct),
          st === "absent" ? e("button", { type: "button", className: "att3-note", onClick: () => setNoteFor(en.uid) }, "Add note") : null,
          noteFor === en.uid ? e("input", { className: "att3-note-in", value: draft[en.uid]?.note || "", placeholder: "Note", onChange: (ev) => setDraft((p) => ({ ...p, [en.uid]: { ...(p[en.uid] || {}), note: ev.target.value } })) }) : null
        ),
        e("div", { className: "att3-seg", role: "group", "aria-label": "Mark " + (en.studentName || "") },
          [["present", "P", "ok"], ["late", "L", "warn"], ["absent", "A", "bad"]].map(([k, lab, cls]) =>
            e("button", { key: k, type: "button", className: "att3-segb " + cls + (st === k ? " on" : ""), "aria-pressed": st === k, disabled: locked, onClick: () => setSt(en.uid, k) }, st === k ? lab + " ✓" : lab)
          )
        )
      );
    })),
    sess ? e("div", { className: "att3-savebar" },
      e("button", { type: "button", className: "att3-save", disabled: locked || saving, onClick: save }, saving ? "Saving…" : "Save attendance")
    ) : null
  );
}
function Page({ uid, go, sessionId, courseId }) {
  const [pack, setPack] = useState(getTrainerStore());
  const [phone, setPhone] = useState(isPhoneAtt);
  useEffect(() => subscribeTrainerStore(setPack), []);
  useEffect(() => { if (uid) loadTrainerStore(uid); }, [uid]);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const on = () => setPhone(mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  if (!pack || !pack.extrasReady) return e("div", { className: "th2" }, e("div", { className: "th2-hero" }, e("h2", { style: { margin: 0 } }, "Attendance"), e("div", { className: "th2-skline", style: { height: 140 } })));
  if (phone) return e(PhoneAttFlow, { pack, uid, go, sessionId, courseId });
  if (sessionId) return e(MarkPage, { pack, uid, go, sessionId });
  return e(ListPage, { pack, uid, go, courseId });
}

let root;
export function renderTrainerAttendanceV2(host, props) {
  if (!host) return false;
  try {
    if (!root) root = createRoot(host);
    root.render(e(Boundary, null, e(Page, props)));
    return true;
  } catch (er) {
    host.innerHTML = `<p class="th2-err">${friendlyError(er)} <button class="th2-btn" type="button" id="tav2r">Try again</button></p>`;
    host.querySelector("#tav2r")?.addEventListener("click", () => renderTrainerAttendanceV2(host, props));
    return false;
  }
}
