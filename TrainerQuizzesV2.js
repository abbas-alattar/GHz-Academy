import { notifyQuizGraded, notifyQuizPosted } from "./notify.js?v=r2";
import { friendlyError } from "./friendlyError.js?v=r2";
import { createElement as e, useEffect, useMemo, useRef, useState, Component } from "https://esm.sh/react@18.3.1";
import { createRoot } from "https://esm.sh/react-dom@18.3.1/client";
import { createPortal } from "https://esm.sh/react-dom@18.3.1";
import { db } from "./firebase-config.js?v=auth10";
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, Timestamp, updateDoc, where } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";
import { getTrainerStore, loadTrainerStore, refreshTrainerStore, subscribeTrainerStore, setTrainerCourseId } from "./TrainerStore.js";
import { isCourseLocked } from "./course-lock.js";
import { showConfirmDialog } from "./ConfirmDialog.js";
import { exportAdminPdf } from "./AdminPdfExport.js?v=r9";
import { CourseSelect, pickCreateCourseId, StatusBadge } from "./TrainerHomeworkV2.js?v=r6";
import { RowMenu } from "./TrainerRowMenu.js";
import { attemptsFor, pickBest, attemptNo, collapseBest } from "./quiz-best.js";

const QZ_KEY = "ghz-trainer-qz-course";
function fbErr(er) { return friendlyError(er); }
function isPublished(q) { return String(q?.status || "") === "Published"; }
function isActiveCourse(c) { return c?.status === "Open" || c?.status === "Closed"; }
function initials(n) { return String(n || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0].toUpperCase()).join("") || "?"; }
function Plus() { return e("svg", { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2 }, e("path", { d: "M12 5v14M5 12h14" })); }
function Eye({ off }) {
  return e("svg", { width: 14, height: 14, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2 },
    off ? e("path", { d: "M17.94 17.94A10.94 10.94 0 0 1 12 20c-5 0-9.27-3.11-11-8 1.02-2.86 2.9-5.17 5.24-6.61M9.9 4.24A10.94 10.94 0 0 1 12 4c5 0 9.27 3.11 11 8a11.7 11.7 0 0 1-2.16 3.19M1 1l22 22M14.12 14.12A3 3 0 0 1 9.88 9.88" })
      : [e("path", { key: "a", d: "M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" }), e("circle", { key: "b", cx: 12, cy: 12, r: 3 })]);
}
function KpiIco({ kind }) {
  const p = {
    list: [e("rect", { key: 1, x: 8, y: 2, width: 8, height: 4, rx: 1 }), e("path", { key: 2, d: "M16 4h2a2 2 0 012 2v14a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2h2" })],
    check: [e("path", { key: 1, d: "M9 11l3 3L22 4" }), e("path", { key: 2, d: "M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11" })],
    chart: [e("path", { key: 1, d: "M3 3v18h18" }), e("path", { key: 2, d: "M7 14v4M12 9v9M17 11v7" })],
    users: [e("path", { key: 1, d: "M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2" }), e("circle", { key: 2, cx: 9, cy: 7, r: 4 })]
  };
  return e("svg", { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8 }, p[kind]);
}
function fmtDate(v) {
  if (!v) return "—";
  const d = new Date(String(v).length > 12 ? v : v + "T00:00");
  if (isNaN(d)) return "—";
  const wd = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][d.getDay()];
  const mo = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][d.getMonth()];
  return wd + " " + d.getDate() + " " + mo;
}
function kindOf(q) {
  if (q.type === "mcq" && (q.options || []).join("|") === "True|False") return "tf";
  if (q.type === "text" && Number(q.points) >= 5) return "essay";
  if (q.type === "text") return "short";
  return "mcq";
}
function blankQ(kind) {
  if (kind === "tf") return { type: "mcq", text: "", options: ["True", "False"], points: 1, correct: 0, kind: "tf" };
  if (kind === "short") return { type: "text", text: "", points: 2, kind: "short" };
  if (kind === "essay") return { type: "text", text: "", points: 10, kind: "essay" };
  return { type: "mcq", text: "", options: ["", ""], points: 1, correct: 0, kind: "mcq" };
}

class Boundary extends Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err) { console.error("TrainerQuizzesV2", err); }
  render() {
    if (this.state.err) return e("div", { className: "th2" }, e("p", { className: "th2-err" }, String(this.state.err?.message || this.state.err)), e("button", { className: "th2-btn", onClick: () => this.setState({ err: null }) }, "Try again"));
    return this.props.children;
  }
}

function toLocalParts(ts, fallbackTime) {
  if (!ts) return { date: "", time: fallbackTime || "" };
  try {
    const d = ts.toDate ? ts.toDate() : (typeof ts === "string" ? new Date(ts.length <= 10 ? ts + "T" + (fallbackTime || "00:00") : ts) : new Date(ts));
    if (isNaN(d)) return { date: "", time: fallbackTime || "" };
    const pad = (n) => String(n).padStart(2, "0");
    return { date: d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()), time: pad(d.getHours()) + ":" + pad(d.getMinutes()) };
  } catch { return { date: "", time: fallbackTime || "" }; }
}
function stampFrom(date, time) {
  if (!date) return null;
  const d = new Date(date + "T" + (time || "00:00") + ":00");
  if (isNaN(d)) return null;
  return Timestamp.fromDate(d);
}
function fmtOpenLine(date, time) {
  if (!date) return "";
  try {
    const d = new Date(date + "T" + (time || "00:00"));
    if (isNaN(d)) return "";
    return d.toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  } catch { return date; }
}
function QuizForm({ form, courses, uid, onClose, onSaved }) {
  const start0 = toLocalParts(form.startAt || form.availableFrom, "00:00");
  const end0 = toLocalParts(form.endAt || (form.dueDate ? form.dueDate : null), form.dueTime || "23:59");
  const [f, setF] = useState({
    id: form.id, title: form.title || "", instructions: form.instructions || "",
    courseId: form.courseId && isActiveCourse(courses.find((c) => c.id === form.courseId)) ? form.courseId : pickCreateCourseId(courses, form.courseId),
    timeLimitMinutes: form.timeLimitMinutes ?? "",
    startDate: start0.date, startTime: start0.time || "00:00",
    endDate: end0.date || form.dueDate || "", endTime: end0.time || "23:59",
    status: form.status || "Published", questions: form.questions || [blankQ("mcq")],
    maxAttempts: Math.max(1, Math.min(10, Number(form.maxAttempts) || 1))
  });
  const [err, setErr] = useState({});
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const titleRef = useRef(null);
  const course = courses.find((c) => c.id === f.courseId);
  const locked = isCourseLocked(course);
  const noActive = !courses.some(isActiveCourse);
  const tot = (f.questions || []).reduce((n, q) => n + Number(q.points || 0), 0);
  const qBody = useRef(null);
  useEffect(() => { requestAnimationFrame(() => titleRef.current?.focus()); }, []);
  const close = () => onClose();
  const startMs = f.startDate ? new Date(f.startDate + "T" + (f.startTime || "00:00")).getTime() : 0;
  const endMs = f.endDate ? new Date(f.endDate + "T" + (f.endTime || "23:59")).getTime() : 0;
  const save = async () => {
    if (locked || noActive) return;
    const eobj = {};
    if (!f.courseId) eobj.courseId = "Choose a course";
    if (!String(f.title).trim()) eobj.title = "Title is required";
    if (!(f.questions || []).length) eobj.q = "Add at least one question";
    if (f.startDate && f.endDate && endMs <= startMs) eobj.sched = "End must be after start";
    (f.questions || []).forEach((q, i) => {
      if (!String(q.text || "").trim()) eobj["q" + i] = "Question text is required";
      if (!Number(q.points)) eobj["qp" + i] = "Points required";
      if (q.type === "mcq" && (q.correct == null || q.correct === "")) eobj["qc" + i] = "Pick a correct option";
    });
    setErr(eobj);
    if (Object.keys(eobj).length) {
      requestAnimationFrame(() => qBody.current?.querySelector(".th2-ferr")?.scrollIntoView({ block: "center" }));
      return;
    }
    setBusy(true);
    const startAt = stampFrom(f.startDate, f.startTime || "00:00");
    const endAt = stampFrom(f.endDate, f.endTime || "23:59");
    const payload = {
      courseId: f.courseId,
      title: f.title.trim(),
      instructions: String(f.instructions || "").trim(),
      timeLimitMinutes: f.timeLimitMinutes === "" || f.timeLimitMinutes == null ? null : Number(f.timeLimitMinutes),
      dueDate: f.endDate || "",
      startAt, endAt,
      status: f.status || "Draft",
      maxAttempts: Math.max(1, Math.min(10, Math.floor(Number(f.maxAttempts) || 1))),
      createdBy: uid
    };
    try {
      let qid = f.id;
      if (qid) await updateDoc(doc(db, "quizzes", qid), payload);
      else {
        const ref = await addDoc(collection(db, "quizzes"), { ...payload, createdAt: serverTimestamp() });
        qid = ref.id;
      }
      if (payload.status === "Published") notifyQuizPosted({ id: qid, courseId: payload.courseId, title: payload.title });
      // Keep existing question ids so students' saved answers still match after an edit.
      const old = await getDocs(query(collection(db, "quizQuestions"), where("courseId", "==", f.courseId), where("quizId", "==", qid)));
      const keep = new Set(f.questions.map((q) => q.id).filter(Boolean));
      for (const d of old.docs) if (!keep.has(d.id)) await deleteDoc(d.ref);
      const oldIds = new Set(old.docs.map((d) => d.id));
      const answers = {};
      for (let i = 0; i < f.questions.length; i++) {
        const q = f.questions[i];
        const body = { quizId: qid, courseId: f.courseId, order: i, type: q.type, text: q.text, points: Number(q.points || 1) };
        if (q.type === "mcq") body.options = (q.options || []).slice(0, 8);
        if (q.type === "text" && q.accepted) body.accepted = String(q.accepted);
        if (q.type === "text" && q.model) body.model = String(q.model);
        let qidNew;
        if (q.id && oldIds.has(q.id)) { await setDoc(doc(db, "quizQuestions", q.id), body); qidNew = q.id; }
        else { const ref = await addDoc(collection(db, "quizQuestions"), body); qidNew = ref.id; }
        if (q.type === "mcq") answers[qidNew] = Number(q.correct || 0);
      }
      await setDoc(doc(db, "quizKeys", qid), { courseId: f.courseId, answers });
      setSaved(true);
      onSaved?.();
      setTimeout(() => onClose(), 800);
    } catch (er) { setErr({ form: fbErr(er) }); }
    setBusy(false);
  };
  const setQ = (i, patch) => { const n = f.questions.slice(); n[i] = { ...n[i], ...patch }; setF({ ...f, questions: n }); };
  const addQ = (k) => {
    setF({ ...f, questions: [...f.questions, blankQ(k)] });
    requestAnimationFrame(() => {
      const els = qBody.current?.querySelectorAll(".th2-qbuild");
      const last = els?.[els.length - 1];
      last?.scrollIntoView({ block: "center" });
      last?.querySelector("textarea, input")?.focus();
    });
  };
  const preview = [f.startDate ? "Opens " + fmtOpenLine(f.startDate, f.startTime) : "", f.endDate ? "closes " + fmtOpenLine(f.endDate, f.endTime) : "", Number(f.timeLimitMinutes) > 0 ? f.timeLimitMinutes + " min per attempt" : "No time limit"].filter(Boolean).join(" · ");
  const letters = "ABCDEFGH";
  const body = e("div", { className: "th2-dlg-scrim", onClick: (ev) => { if (ev.target === ev.currentTarget) close(); } },
    saved ? e("div", { className: "th2-savedbox" }, "Saved") : null,
    e("div", { className: "th2-dlg hfx qfx", role: "dialog", "aria-labelledby": "qzFormTitle" },
      e("div", { className: "th2-dlg-h" }, e("div", { className: "th2-dlg-ico", "aria-hidden": true }, e("svg", { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2 }, e("circle", { cx: 12, cy: 12, r: 10 }), e("path", { d: "M9.1 9a3 3 0 015.8 1c0 2-3 3-3 3M12 17h.01" }))), e("div", null, e("h3", { id: "qzFormTitle" }, f.id ? "Edit quiz" : "Create quiz"), e("p", null, course?.title || "Choose a course")), e("button", { className: "th2-dlg-x", onClick: close, "aria-label": "Close" }, "×")),
      e("div", { className: "th2-dlg-b", ref: qBody },
        locked ? e("div", { className: "th2-lockban" }, "This course is completed — quizzes can't be added") : null,
        e("div", { className: "th2-sec" }, e("h4", null, e("b", null, "Basics"), e("small", null, "Course, title and instructions")),
          e("div", { className: "th2-dlg-f" }, e("label", null, "Course"), e(CourseSelect, { courses, cid: f.courseId, hideAll: true, disableLocked: true, onPick: (id) => setF({ ...f, courseId: id }) }), noActive ? e("p", { className: "th2-ferr" }, "No active course available") : null, err.courseId ? e("span", { className: "th2-ferr" }, err.courseId) : null),
          e("div", { className: "th2-dlg-f" }, e("label", null, "Title"), e("input", { ref: titleRef, value: f.title, onChange: (ev) => setF({ ...f, title: ev.target.value }) }), err.title ? e("span", { className: "th2-ferr" }, err.title) : null),
          e("div", { className: "th2-dlg-f" }, e("label", null, "Instructions"), e("textarea", { rows: 4, maxLength: 2000, value: f.instructions, onChange: (ev) => setF({ ...f, instructions: ev.target.value }) }), e("span", { className: "th2-count" + (String(f.instructions).length > 1900 ? " th2-count-warn" : "") }, String(f.instructions || "").length + " / 2000"))
        ),
        e("div", { className: "th2-sec" }, e("h4", null, e("b", null, "Schedule & attempts"), e("small", null, "When it's open, time limit and how many tries")),
          e("div", { className: "th2-2col" },
            e("div", { className: "th2-dlg-f" }, e("label", null, "Start date"), e("input", { type: "date", value: f.startDate, onChange: (ev) => setF({ ...f, startDate: ev.target.value }) })),
            e("div", { className: "th2-dlg-f" }, e("label", null, "Start time"), e("input", { type: "time", value: f.startTime, onChange: (ev) => setF({ ...f, startTime: ev.target.value }) })),
            e("div", { className: "th2-dlg-f" }, e("label", null, "End date"), e("input", { type: "date", value: f.endDate, onChange: (ev) => setF({ ...f, endDate: ev.target.value }) })),
            e("div", { className: "th2-dlg-f" }, e("label", null, "End time"), e("input", { type: "time", value: f.endTime, onChange: (ev) => setF({ ...f, endTime: ev.target.value }) }))
          ),
          e("div", { className: "th2-2col" },
            e("div", { className: "th2-dlg-f" }, e("label", null, "Time limit (minutes)"), e("input", { type: "number", min: 0, placeholder: "No limit", value: f.timeLimitMinutes ?? "", onChange: (ev) => setF({ ...f, timeLimitMinutes: ev.target.value }) }), e("p", { className: "th2-hint" }, "Leave empty for no time limit")),
            e("div", { className: "th2-dlg-f" }, e("label", null, "Attempts allowed"),
              e("div", { className: "qfx-step" },
                e("button", { type: "button", "aria-label": "Fewer attempts", disabled: (Number(f.maxAttempts) || 1) <= 1, onClick: () => setF({ ...f, maxAttempts: Math.max(1, (Number(f.maxAttempts) || 1) - 1) }) }, "−"),
                e("strong", null, String(Number(f.maxAttempts) || 1)),
                e("button", { type: "button", "aria-label": "More attempts", disabled: (Number(f.maxAttempts) || 1) >= 10, onClick: () => setF({ ...f, maxAttempts: Math.min(10, (Number(f.maxAttempts) || 1) + 1) }) }, "+")),
              e("p", { className: "th2-hint" }, (Number(f.maxAttempts) || 1) > 1 ? "Students can take it " + (Number(f.maxAttempts) || 1) + " times · the highest score counts" : "Students can take it once"))
          ),
          err.sched ? e("p", { className: "th2-ferr" }, err.sched) : null,
          e("p", { className: "th2-hint" }, preview || "Set a start and end so students know when this quiz is open")
        ),
        e("div", { className: "th2-sec" }, e("h4", null, e("b", null, "Visibility"), e("small", null, "Who can see this quiz")),
          e("div", { className: "hfx-vis" },
            e("button", { type: "button", className: f.status === "Published" ? "on" : "", onClick: () => setF({ ...f, status: "Published" }) }, e("i", null), e("b", null, "Publish"), e("small", null, "Students see it when it opens and get notified")),
            e("button", { type: "button", className: f.status === "Draft" ? "on" : "", onClick: () => setF({ ...f, status: "Draft" }) }, e("i", null), e("b", null, "Save as draft"), e("small", null, "Hidden until you publish it")))
        ),
        e("div", { className: "th2-sec" }, e("h4", null, e("b", null, "Questions"), e("small", null, (f.questions || []).length + " question" + ((f.questions || []).length === 1 ? "" : "s") + " · " + tot + " points total")),
        (f.questions || []).map((q, i) => e("div", { key: i, className: "th2-qbuild k-" + kindOf(q) },
          e("div", { className: "th2-qbuild-h" },
            e("span", { className: "th2-drag qfx-qno", "aria-hidden": true }, "Q" + (i + 1)),
            e("div", { className: "th2-kindpills" },
              [["mcq", "Multiple choice"], ["tf", "True / False"], ["short", "Short answer"], ["essay", "Essay"]].map(([k, l]) =>
                e("button", { type: "button", key: k, className: kindOf(q) === k ? "on" : "", onClick: () => { const nq = blankQ(k); nq.text = q.text; nq.points = q.points; setQ(i, nq); } }, l))),
            e("textarea", { placeholder: "Type your question…", rows: 2, value: q.text, onChange: (ev) => setQ(i, { text: ev.target.value }) }),
            e("span", { className: "th2-pts" }, e("input", { type: "number", min: 1, value: q.points, onChange: (ev) => setQ(i, { points: Number(ev.target.value) }) }), " pts")
          ),
          err["q" + i] ? e("span", { className: "th2-ferr" }, err["q" + i]) : null,
          err["qc" + i] ? e("span", { className: "th2-ferr" }, err["qc" + i]) : null,
          kindOf(q) === "tf" ? e("div", { className: "th2-tf2" }, (q.options || ["True", "False"]).map((o, oi) => e("button", { type: "button", key: oi, className: Number(q.correct) === oi ? "on" : "", onClick: () => setQ(i, { correct: oi }) }, o))) : null,
          kindOf(q) === "mcq" ? e("div", { className: "th2-opts" },
            (q.options || []).map((o, oi) => e("div", { key: oi, className: "th2-optrow" },
              e("span", { className: "th2-let" }, letters[oi] || oi),
              e("input", { value: o, placeholder: "Option " + (letters[oi] || oi + 1), onChange: (ev) => { const op = (q.options || []).slice(); op[oi] = ev.target.value; setQ(i, { options: op }); } }),
              e("button", { type: "button", className: "th2-oktog" + (Number(q.correct) === oi ? " on" : ""), onClick: () => setQ(i, { correct: oi }), "aria-label": "Mark as correct answer", title: "Mark as correct answer" }, Number(q.correct) === oi ? "✓ Correct" : "Mark correct"),
              (q.options || []).length > 2 ? e("button", { type: "button", className: "th2-btn", onClick: () => { const op = (q.options || []).filter((_, n) => n !== oi); setQ(i, { options: op, correct: Math.min(Number(q.correct) || 0, op.length - 1) }); } }, "×") : null
            )),
            (q.options || []).length < 8 ? e("button", { type: "button", className: "th2-btn", onClick: () => setQ(i, { options: [...(q.options || []), ""] }) }, "+ Add option") : null
          ) : null,
          kindOf(q) === "short" ? e("div", { className: "th2-dlg-f" }, e("label", null, "Accepted answer (optional)"), e("input", { value: q.accepted || "", onChange: (ev) => setQ(i, { accepted: ev.target.value }) }), e("p", { className: "th2-hint" }, "Leave empty for manual grading")) : null,
          kindOf(q) === "essay" ? e("div", { className: "th2-dlg-f" }, e("label", null, "Model answer (trainer only)"), e("textarea", { rows: 3, value: q.model || "", onChange: (ev) => setQ(i, { model: ev.target.value }) }), e("p", { className: "th2-hint" }, "Manual grading")) : null,
          e("div", { className: "th2-qfoot" },
            e("button", { type: "button", className: "th2-btn", onClick: () => { const n = f.questions.slice(); if (i) { const t = n[i - 1]; n[i - 1] = n[i]; n[i] = t; setF({ ...f, questions: n }); } } }, "↑"),
            e("button", { type: "button", className: "th2-btn", onClick: () => { const n = f.questions.slice(); if (i < n.length - 1) { const t = n[i + 1]; n[i + 1] = n[i]; n[i] = t; setF({ ...f, questions: n }); } } }, "↓"),
            e("button", { type: "button", className: "th2-btn", onClick: () => { const n = f.questions.slice(); n.splice(i, 0, { ...q, id: undefined, options: (q.options || []).slice() }); setF({ ...f, questions: n }); } }, "Duplicate"),
            e("button", { type: "button", className: "th2-btn", onClick: async () => {
              if (String(q.text || "").trim()) {
                const ok = await showConfirmDialog({ title: "Delete question?", message: q.text, tone: "danger", confirmLabel: "Delete" });
                if (!ok) return;
              }
              setF({ ...f, questions: f.questions.filter((_, n) => n !== i) });
            } }, "Delete")
          )
        )),
        e("div", { className: "th2-addbar" }, [["mcq", "Multiple choice"], ["tf", "True / False"], ["short", "Short answer"], ["essay", "Essay"]].map(([k, l]) => e("button", { type: "button", key: k, className: "th2-addtile", onClick: () => addQ(k) }, l))),
        err.q ? e("p", { className: "th2-ferr" }, err.q) : null,
        err.form ? e("p", { className: "th2-ferr" }, err.form) : null
        )
      ),
      e("div", { className: "th2-dlg-ft" },
        e("span", { className: "th2-hint", style: { marginRight: "auto" } }, (f.questions || []).length + " questions · " + tot + " points"),
        e("button", { className: "th2-btn", onClick: close }, "Cancel"),
        e("button", { className: "th2-btn pri", disabled: locked || busy || noActive, onClick: save }, busy ? "Saving…" : f.id ? "Save changes" : f.status === "Published" ? "Publish quiz" : "Save draft"))
    )
  );
  return createPortal(body, document.body);
}

function id7(en) {
  const s = String(en?.studentId || en?.id7 || "").replace(/\D/g, "");
  return s ? s.padStart(7, "0").slice(-7) : "—";
}
function qTypeLabel(qq) {
  const k = kindOf(qq);
  return k === "tf" ? "True/False" : k === "essay" ? "Essay" : k === "short" ? "Short answer" : "Multiple choice";
}
function fmtWhen(v) {
  if (!v) return "";
  try {
    const d = v.toDate ? v.toDate() : new Date(v);
    if (isNaN(d)) return "";
    return d.toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  } catch { return ""; }
}
function timeTaken(at) {
  const sec = Number(at?.timeTakenSec ?? at?.durationSec ?? at?.elapsedSec);
  if (Number.isFinite(sec) && sec > 0) {
    const m = Math.floor(sec / 60), s = Math.round(sec % 60);
    return m ? m + "m " + s + "s" : s + "s";
  }
  return "";
}
function Review({ pack, quiz, uid, go }) {
  const course = (pack.courses || []).find((c) => c.id === quiz.courseId) || {};
  useEffect(() => { if (quiz.courseId) setTrainerCourseId("quizzes", quiz.courseId); }, [quiz.courseId]);
  const locked = isCourseLocked(course);
  const ens = (pack.enrollments || []).filter((en) => en.courseId === quiz.courseId && String(en.status || "").toLowerCase() !== "cancelled");
  const atts = (pack.quizAttempts || []).filter((a) => a.quizId === quiz.id);
  const questions = (pack.quizQuestions || []).filter((q) => q.quizId === quiz.id).slice().sort((a, b) => (a.order || 0) - (b.order || 0));
  const maxAll = questions.reduce((s, q) => s + Number(q.points || 0), 0) || Number(atts[0]?.maxScore) || 0;
  const [sel, setSel] = useState(ens[0]?.uid || "");
  const [filter, setFilter] = useState("All");
  const [q, setQ] = useState("");
  const [scores, setScores] = useState({});
  const [notes, setNotes] = useState({});
  const [key, setKey] = useState({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    getDoc(doc(db, "quizKeys", quiz.id)).then((s) => setKey(s.exists() ? (s.data().answers || {}) : {})).catch((er) => setErr(fbErr(er)));
  }, [quiz.id]);
  const rowKind = (at) => !at ? "missing" : at.status === "graded" ? "graded" : at.status === "partial" ? "partial" : "submitted";
  const [attSel, setAttSel] = useState("");
  const [view, setView] = useState("students");
  const rows = ens.map((en) => {
    const list = attemptsFor(atts, en.uid, quiz.id);
    const pend = list.find((a) => a.status !== "graded");
    const best = pickBest(list);
    const at = pend || best || null;
    return { en, at, list, best, kind: rowKind(at) };
  });
  const vis = rows.filter((r) => {
    const hay = ((r.en.studentName || "") + " " + id7(r.en)).toLowerCase();
    if (q && !hay.includes(q.toLowerCase())) return false;
    if (filter === "To grade") return r.kind === "submitted" || r.kind === "partial";
    if (filter === "Graded") return r.kind === "graded";
    if (filter === "Missing") return r.kind === "missing";
    return true;
  });
  const cur0 = vis.find((r) => r.en.uid === sel) || vis[0];
  useEffect(() => { setAttSel(""); }, [cur0?.en?.uid]);
  const cur = cur0 ? { ...cur0, at: (cur0.list || []).find((a) => a.id === attSel) || cur0.at } : null;
  const maxA = Math.max(1, Number(quiz.maxAttempts) || 1);
  useEffect(() => { if (cur?.at) setScores({ ...(cur.at.questionScores || {}) }); }, [cur?.at?.id]);
  const graded = atts.filter((a) => a.status === "graded");
  const avgPts = graded.length ? graded.reduce((n, a) => n + Number(a.score || 0), 0) / graded.length : 0;
  const avgPct = maxAll ? Math.round(avgPts / maxAll * 100) : 0;
  const hi = graded.length ? Math.max(...graded.map((a) => Number(a.score || 0))) : 0;
  const buckets = [0, 0, 0, 0, 0];
  const bands = [[0, 49], [50, 59], [60, 69], [70, 79], [80, 100]];
  graded.forEach((a) => {
    const p = maxAll ? Math.round(Number(a.score || 0) / maxAll * 100) : 0;
    const i = p < 50 ? 0 : p < 60 ? 1 : p < 70 ? 2 : p < 80 ? 3 : 4;
    buckets[i]++;
  });
  const liveScore = () => {
    if (!cur?.at) return 0;
    let s = 0;
    questions.forEach((qq) => {
      if (qq.type === "mcq") {
        const chosen = (cur.at.answers || {})[qq.id];
        s += Number(chosen) === Number(key[qq.id]) ? Number(qq.points || 0) : 0;
      } else s += Number(scores[qq.id] || 0);
    });
    return s;
  };
  const save = async (next) => {
    if (!cur?.at || locked) return;
    setBusy(true); setErr("");
    const questionScores = { ...scores };
    questions.forEach((qq) => {
      if (qq.type === "mcq") {
        const chosen = (cur.at.answers || {})[qq.id];
        questionScores[qq.id] = Number(chosen) === Number(key[qq.id]) ? Number(qq.points || 0) : 0;
      }
    });
    const score = questions.reduce((s, qq) => s + Number(questionScores[qq.id] || 0), 0);
    const all = questions.every((qq) => questionScores[qq.id] != null);
    try {
      await updateDoc(doc(db, "quizAttempts", cur.at.id), {
        questionScores, score: Number(score), maxScore: Number(maxAll),
        gradedBy: uid, gradedAt: serverTimestamp(),
        status: all ? "graded" : "partial"
      });
      if (all) notifyQuizGraded({ attemptId: cur.at.id, studentUid: cur.en.uid, quizId: quiz.id, quizTitle: quiz.title, courseId: quiz.courseId, score: Number(score), maxPoints: Number(maxAll) });
      setSaved(true);
      try { window.__ghzBumpActive?.(); } catch (_) {}
      refreshTrainerStore(uid);
      setTimeout(() => setSaved(false), 900);
      if (next) {
        const i = vis.findIndex((r) => r.en.uid === cur.en.uid);
        const n = vis[i + 1] || vis[0];
        if (n) setSel(n.en.uid);
      }
    } catch (er) { setErr(fbErr(er)); }
    setBusy(false);
  };
  useEffect(() => {
    const onKey = (ev) => {
      if (ev.key === "ArrowDown") { ev.preventDefault(); const i = vis.findIndex((r) => r.en.uid === cur?.en.uid); if (vis[i + 1]) setSel(vis[i + 1].en.uid); }
      if (ev.key === "ArrowUp") { ev.preventDefault(); const i = vis.findIndex((r) => r.en.uid === cur?.en.uid); if (vis[i - 1]) setSel(vis[i - 1].en.uid); }
      if ((ev.ctrlKey || ev.metaKey) && ev.key === "Enter") { ev.preventDefault(); save(true); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const csv = () => {
    const lines = [["Student", "ID", "Status", "Score", "Percent"].join(",")].concat(rows.map((r) => {
      const sc = (r.best || r.at)?.score; const pct = maxAll ? Math.round(Number(sc || 0) / maxAll * 100) : "";
      return [JSON.stringify(r.en.studentName || ""), id7(r.en), r.kind, sc ?? "", pct].join(",");
    }));
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "quiz-results.csv"; a.click();
  };
  const pdf = () => exportAdminPdf({
    page: quiz.title + " results",
    columns: [{ key: "n", label: "Student" }, { key: "id", label: "ID" }, { key: "st", label: "Status" }, { key: "sc", label: "Score" }, { key: "p", label: "Percent" }],
    rows: rows.map((r) => ({ n: r.en.studentName || "", id: id7(r.en), st: r.kind, sc: (r.best || r.at)?.score ?? "—", p: maxAll && (r.best || r.at) ? Math.round(Number((r.best || r.at).score || 0) / maxAll * 100) + "%" : "—" }))
  });
  const pts = questions.reduce((n, x) => n + Number(x.points || 0), 0);
  const live = liveScore();
  const livePct = maxAll ? Math.round(live / maxAll * 100) : 0;
  const bump = (qid, max, d) => {
    const curV = Number(scores[qid] || 0);
    const next = Math.max(0, Math.min(max, curV + d));
    setScores({ ...scores, [qid]: next });
  };
  return e("div", { className: "th2 th2-qrev" },
    saved ? e("div", { className: "th2-savedbox" }, "Saved") : null,
    e("div", { className: "th2-hero th2-qrev-head" },
      e("div", { className: "th2-qrev-top" },
        e("div", { style: { minWidth: 0 } },
          e("button", { type: "button", className: "th2-backpill", "data-nav": course?.id ? ("quizzes?course=" + course.id) : "quizzes", "aria-label": "Back to Quizzes" }, "← Quizzes"),
          e("h2", { style: { margin: "10px 0 6px" } }, quiz.title),
          e("div", { className: "th2-optrow" }, e("span", { className: "th2-sub" }, course.title || ""), e(StatusBadge, { course })),
          e("div", { className: "th2-qrev-chips" },
            e("span", { className: "th2-chip" }, "Due " + fmtDate(quiz.dueDate)),
            e("span", { className: "th2-chip" }, (Number(quiz.timeLimitMinutes) > 0 ? quiz.timeLimitMinutes + " min" : "No limit")),
            e("span", { className: "th2-chip" }, questions.length + " questions"),
            e("span", { className: "th2-chip" }, pts + " pts")
          )
        ),
        e("div", { className: "th2-avg-acts" },
          e("button", { type: "button", className: "th2-btn", onClick: csv }, "Export CSV"),
          e("button", { type: "button", className: "th2-btn", onClick: pdf }, "View PDF"))
      ),
      locked ? e("div", { className: "th2-lockban" }, "This course is completed — grades are locked") : null,
      e("div", { className: "th2-stats" },
        [["Attempts", atts.length, "users"], ["Graded", graded.length, "check"], ["Average score", (graded.length ? avgPct + "% · " + Math.round(avgPts * 10) / 10 + " / " + maxAll : "—"), "chart"], ["Highest", hi + " / " + maxAll, "list"]].map(([l, v, k]) =>
          e("div", { className: "th2-tile th2-kpi", key: l }, e("span", { className: "th2-kpiico" }, e(KpiIco, { kind: k })), e("div", null, e("b", null, String(v)), e("span", null, l))))
      ),
      e("div", { className: "th2-dist" },
        e("h3", null, "Score distribution"),
        e("div", { className: "th2-distbars" }, bands.map((b, i) => {
          const n = buckets[i]; const h = Math.max(4, Math.round((n / Math.max(1, ...buckets)) * 90));
          return e("div", { key: i, className: "th2-distcol" },
            e("span", { className: "th2-distn" }, String(n)),
            e("i", { style: { height: h + "px" } }),
            e("small", null, b[0] + "–" + b[1]));
        }))
      )
    ),
    e("div", { className: "qzx-viewbar" },
      e("div", { className: "tax-view" },
        e("button", { type: "button", className: view === "students" ? "on" : "", onClick: () => setView("students") }, "Grade by student"),
        e("button", { type: "button", className: view === "attempts" ? "on" : "", onClick: () => setView("attempts") }, "All attempts (" + atts.length + ")")),
      e("small", null, Math.max(1, Number(quiz.maxAttempts) || 1) > 1 ? (Math.max(1, Number(quiz.maxAttempts) || 1) + " attempts allowed · the highest graded attempt counts") : "1 attempt allowed")),
    view === "attempts" ? e("div", { className: "thx-table qzx-atable" },
      e("div", { className: "thx-row thx-h qzx-arow" }, e("div", null, "Student"), e("div", null, "Attempt"), e("div", null, "Submitted"), e("div", null, "Score"), e("div", null, "Status"), e("div", null, "")),
      !atts.length ? e("div", { className: "thx-empty" }, e("b", null, "No attempts yet")) :
      rows.flatMap((r) => (r.list || []).map((a) => {
        const counts = r.best && r.best.id === a.id && a.status === "graded";
        const mx = Number(a.maxScore) || maxAll;
        const pc = a.status !== "submitted" && mx ? Math.round(Number(a.score || 0) / mx * 100) : null;
        return e("div", { key: a.id, className: "thx-row qzx-arow" + (counts ? " best" : ""), onClick: () => { setSel(r.en.uid); setAttSel(a.id); setView("students"); } },
          e("div", { className: "thx-hw" }, e("b", { className: "thx-title" }, r.en.studentName || "Student"), e("small", null, id7(r.en))),
          e("div", null, e("b", null, "Attempt " + attemptNo(a)), e("small", null, "of " + Math.max(1, Number(quiz.maxAttempts) || 1))),
          e("div", { className: "thx-due" }, e("b", null, fmtWhen(a.submittedAt) || "—"), timeTaken(a) ? e("small", null, "Took " + timeTaken(a)) : null),
          e("div", { className: "thx-subm" }, e("b", null, a.status === "submitted" ? "—" : (a.score ?? 0), a.status === "submitted" ? null : e("span", null, " / " + mx)), pc != null ? e("small", null, pc + "%") : null),
          e("div", null, e("span", { className: "thx-pill " + (a.status === "graded" ? "open" : a.status === "partial" ? "soon" : "closed") }, a.status === "graded" ? "Graded" : a.status === "partial" ? "Partly graded" : "To grade")),
          e("div", null, counts ? e("span", { className: "qzx-counts" }, "✓ Counts") : (r.list.length > 1 && a.status === "graded" ? e("small", { className: "qzx-sm" }, "Not counted") : null))
        );
      }))
    ) :
    e("div", { className: "th2-split" },
      e("div", { className: "th2-list th2-qrev-list" },
        e("div", { className: "th2-qrev-prog" }, graded.length + " of " + ens.length + " graded"),
        e("input", { placeholder: "Search students", value: q, onChange: (ev) => setQ(ev.target.value) }),
        e("div", { className: "th2-fchips" }, ["All", "To grade", "Graded", "Missing"].map((x) => e("button", { type: "button", key: x, className: "th2-fchip" + (filter === x ? " on" : ""), onClick: () => setFilter(x) }, x))),
        e("div", { className: "th2-qrev-scroll" }, vis.map((r) => {
          const shownAt = r.best && r.best.status === "graded" ? r.best : r.at;
          const sc = shownAt?.score; const mx = shownAt?.maxScore || maxAll; const pct = mx ? Math.round(Number(sc || 0) / mx * 100) : 0;
          return e("button", { type: "button", key: r.en.uid, className: "th2-stu" + (cur?.en.uid === r.en.uid ? " on" : ""), onClick: () => setSel(r.en.uid) },
            e("span", { className: "th2-av" }, initials(r.en.studentName)),
            e("div", { style: { minWidth: 0, flex: 1 } }, e("strong", { className: "th2-ell" }, r.en.studentName || "Student"), e("small", null, id7(r.en))),
            e("span", { className: "th2-pill " + r.kind }, r.kind === "missing" ? "Missing" : r.kind === "graded" ? "Graded" : r.kind === "partial" ? "Partial" : "To grade"),
            (r.list || []).length > 1 ? e("span", { className: "qzx-attn", title: r.list.length + " attempts" }, "×" + r.list.length) : null,
            shownAt && sc != null ? e("div", { className: "th2-scmini" }, e("span", null, sc + " / " + mx), e("i", null, e("b", { style: { width: pct + "%", background: pct >= 70 ? "#16a34a" : pct >= 50 ? "#d97706" : "#dc2626" } }))) : null
          );
        }))
      ),
      e("div", { className: "th2-panel th2-qrev-panel" },
        !cur ? e("p", null, "Select a student") : !cur.at ? e("div", { className: "th2-empty" }, e("div", { style: { fontSize: 28 } }, "⏱"), e("p", null, "No attempt yet")) : e("div", { className: "th2-qrev-body" },
          e("div", { className: "th2-qrev-stuhead" },
            e("div", null,
              e("h3", { style: { margin: 0 } }, cur.en.studentName || "Student"),
              e("p", { className: "th2-sub" }, id7(cur.en) + (fmtWhen(cur.at.submittedAt) ? " · " + fmtWhen(cur.at.submittedAt) : "") + (timeTaken(cur.at) ? " · Time taken " + timeTaken(cur.at) : ""))
            ),
            e("div", { className: "th2-scorebig " + (livePct >= 70 ? "pass" : "fail") }, live + " / " + maxAll + " · " + livePct + "%")
          ),
          (cur.list || []).length > 1 || maxA > 1 ? e("div", { className: "qzx-atts" },
            e("span", { className: "qzx-attl" }, "Attempts " + (cur.list || []).length + " of " + maxA),
            (cur.list || []).map((a) => {
              const isBest = cur.best && a.id === cur.best.id && a.status === "graded";
              const lbl = "Attempt " + attemptNo(a) + (a.status === "graded" && a.maxScore ? " · " + a.score + "/" + a.maxScore : a.status === "graded" ? "" : " · to grade");
              return e("button", { type: "button", key: a.id, className: (a.id === cur.at.id ? "on " : "") + (isBest ? "best" : ""), onClick: () => setAttSel(a.id) }, lbl, isBest ? e("b", null, "Counts") : null);
            })) : null,
          questions.map((qq, qi) => {
            const ans = (cur.at.answers || {})[qq.id];
            const auto = qq.type === "mcq";
            const ok = auto && Number(ans) === Number(key[qq.id]);
            const chosen = auto ? (qq.options?.[Number(ans)] ?? ans) : ans;
            const correct = auto ? (qq.options?.[Number(key[qq.id])] ?? key[qq.id]) : null;
            const maxP = Number(qq.points || 0);
            return e("article", { key: qq.id, className: "th2-qcard" },
              e("div", { className: "th2-qcard-top" },
                e("span", { className: "th2-qno" }, String(qi + 1)),
                e("strong", { style: { flex: 1 } }, qq.text || "Question"),
                e("span", { className: "th2-chip" }, qTypeLabel(qq)),
                e("span", { className: "th2-chip" }, maxP + " pts")
              ),
              e("div", { className: "th2-ans " + (auto ? (ok ? "ok" : "bad") : "") },
                e("span", { className: "th2-ansl" }, "Student answer", auto ? (ok ? " ✓" : " ✗") : ""),
                e("div", null, String(chosen ?? "—"))
              ),
              auto ? e("div", { className: "th2-ans ok" }, e("span", { className: "th2-ansl" }, "Correct answer"), e("div", null, String(correct ?? "—"))) : null,
              auto ? e("span", { className: "th2-chip" }, (ok ? maxP : 0) + " / " + maxP)
                : e("div", { className: "th2-man" },
                    e("div", { className: "th2-step" },
                      e("button", { type: "button", className: "th2-btn", disabled: locked, onClick: () => bump(qq.id, maxP, -1) }, "−"),
                      e("input", { type: "number", min: 0, max: maxP, disabled: locked, value: scores[qq.id] ?? "", onChange: (ev) => {
                        const n = ev.target.value === "" ? null : Number(ev.target.value);
                        if (n != null && (!Number.isFinite(n) || n < 0 || n > maxP)) return;
                        setScores({ ...scores, [qq.id]: n });
                      } }),
                      e("span", null, "/ " + maxP),
                      e("button", { type: "button", className: "th2-btn", disabled: locked, onClick: () => bump(qq.id, maxP, 1) }, "+")
                    ),
                    e("textarea", { placeholder: "Optional comment", value: notes[qq.id] || "", onChange: (ev) => setNotes({ ...notes, [qq.id]: ev.target.value }) })
                  )
            );
          }),
          err ? e("p", { className: "th2-err" }, err) : null,
          e("div", { className: "th2-qrev-foot" },
            e("strong", null, live + " / " + maxAll),
            e("button", { type: "button", className: "th2-btn", disabled: !vis.length, onClick: () => { const i = vis.findIndex((r) => r.en.uid === cur.en.uid); if (vis[i - 1]) setSel(vis[i - 1].en.uid); } }, "Prev"),
            e("button", { type: "button", className: "th2-btn", disabled: !vis.length, onClick: () => { const i = vis.findIndex((r) => r.en.uid === cur.en.uid); if (vis[i + 1]) setSel(vis[i + 1].en.uid); } }, "Next"),
            e("button", { type: "button", className: "th2-btn pri", disabled: locked || busy || !cur.at, onClick: () => save(false) }, busy ? "Saving…" : "Save grade"),
            e("button", { type: "button", className: "th2-btn", disabled: locked || busy || !cur.at, onClick: () => save(true) }, "Save & next student"),
            e("small", { className: "th2-sub" }, "↑ ↓ · Ctrl+Enter")
          )
        )
      )
    )
  );
}

function Page({ uid, go, quizId, courseId }) {
  const [pack, setPack] = useState(getTrainerStore());
  const [cid, setCid] = useState(() => { try { const v = sessionStorage.getItem(QZ_KEY); return v && v !== "__all" ? v : ""; } catch { return ""; } });
  const [allChosen, setAllChosen] = useState(() => { try { return sessionStorage.getItem(QZ_KEY) === "__all"; } catch { return false; } });
  const [qq, setQq] = useState("");
  useEffect(() => { if (courseId) { setCid(courseId); setTrainerCourseId("quizzes", courseId); try { sessionStorage.setItem(QZ_KEY, courseId); } catch {} } }, [courseId]);
  const [form, setForm] = useState(null);
  const [visFilter, setVisFilter] = useState("All");
  const [menu, setMenu] = useState("");
  useEffect(() => subscribeTrainerStore(setPack), []);
  useEffect(() => { if (uid) loadTrainerStore(uid); }, [uid]);
  const pick = (id) => { setCid(id); setAllChosen(!id); setTrainerCourseId("quizzes", id); try { sessionStorage.setItem(QZ_KEY, id || "__all"); } catch {}; go(id ? ("quizzes?course=" + id) : "quizzes"); };
  const courses = pack?.courses || [];
  useEffect(() => {
    if (cid || allChosen || courseId || !courses.length) return;
    const first = courses.find(isActiveCourse) || courses.find((c) => !isCourseLocked(c)) || courses[0];
    if (first) { setCid(first.id); setTrainerCourseId("quizzes", first.id); }
  }, [courses.length, cid, allChosen, courseId]);
  const quizzes = pack?.quizzes || [];
  const atts = pack?.quizAttempts || [];
  const qqs = pack?.quizQuestions || [];
  const ens = pack?.enrollments || [];
  const course = (id) => courses.find((c) => c.id === id);
  const createDisabled = !!cid && isCourseLocked(course(cid));
  // Auto-grade attempts on quizzes made only of multiple-choice / true-false questions,
  // so every attempt has a score and the highest one counts without manual grading.
  const autoDone = useRef(new Set());
  useEffect(() => {
    if (!pack?.extrasReady || !uid) return;
    const todo = atts.filter((a) => a.status === "submitted" && !autoDone.current.has(a.id));
    if (!todo.length) return;
    let live = true;
    (async () => {
      let changed = false;
      const byQuiz = {};
      todo.forEach((a) => { (byQuiz[a.quizId] = byQuiz[a.quizId] || []).push(a); });
      for (const qid of Object.keys(byQuiz)) {
        const qz = quizzes.find((x) => x.id === qid);
        const qs = qqs.filter((x) => x.quizId === qid);
        byQuiz[qid].forEach((a) => autoDone.current.add(a.id));
        if (!qz || !qs.length || isCourseLocked(course(qz.courseId)) || !qs.every((x) => x.type === "mcq")) continue;
        let key = {};
        try { const kd = await getDoc(doc(db, "quizKeys", qid)); key = kd.exists() ? (kd.data().answers || {}) : {}; } catch (_) { continue; }
        if (!qs.every((x) => key[x.id] != null)) continue;
        const maxScore = qs.reduce((n, x) => n + Number(x.points || 0), 0);
        for (const a of byQuiz[qid]) {
          const questionScores = {};
          qs.forEach((x) => { questionScores[x.id] = Number((a.answers || {})[x.id]) === Number(key[x.id]) ? Number(x.points || 0) : 0; });
          const score = Object.values(questionScores).reduce((n, v) => n + v, 0);
          try {
            await updateDoc(doc(db, "quizAttempts", a.id), { questionScores, score, maxScore, status: "graded", gradedBy: uid, gradedAt: serverTimestamp() });
            notifyQuizGraded({ attemptId: a.id, studentUid: a.uid, quizId: qid, quizTitle: qz.title, courseId: qz.courseId, score, maxPoints: maxScore });
            changed = true;
          } catch (_) {}
        }
      }
      if (live && changed) refreshTrainerStore(uid);
    })();
    return () => { live = false; };
  }, [pack?.extrasReady, atts.length, atts.filter((a) => a.status === "submitted").length]);
  const counts = useMemo(() => {
    const o = {};
    courses.forEach((c) => {
      o[c.id] = {
        items: quizzes.filter((x) => x.courseId === c.id).length,
        students: ens.filter((en) => en.courseId === c.id && String(en.status || "").toLowerCase() !== "cancelled").length
      };
    });
    return o;
  }, [courses, quizzes, ens]);
  const tms = (v) => v?.toMillis ? v.toMillis() : v?.seconds ? v.seconds * 1000 : (v ? new Date(v).getTime() || 0 : 0);
  const winOf = (q) => {
    if (!isPublished(q)) return "draft";
    const now = Date.now(), sa = tms(q.startAt), ea = tms(q.endAt) || (q.dueDate ? new Date(q.dueDate + "T23:59:59").getTime() : 0);
    if (sa && now < sa) return "upcoming";
    if (ea && now > ea) return "closed";
    return "open";
  };
  const awaiting = (q) => atts.filter((a) => a.quizId === q.id && a.status !== "graded").length;
  const doneC = (q) => isCourseLocked(course(q.courseId));
  const inCourse = quizzes.filter((q) => !cid || q.courseId === cid);
  const tabTest = { All: (q) => !doneC(q), "To grade": (q) => !doneC(q) && awaiting(q) > 0, Open: (q) => !doneC(q) && winOf(q) === "open", Upcoming: (q) => !doneC(q) && winOf(q) === "upcoming", Closed: (q) => !doneC(q) && winOf(q) === "closed", Draft: (q) => !doneC(q) && winOf(q) === "draft", Completed: doneC };
  const tabCount = Object.fromEntries(Object.keys(tabTest).map((k) => [k, inCourse.filter(tabTest[k]).length]));
  useEffect(() => {
    const lk = !!cid && isCourseLocked(courses.find((c) => c.id === cid));
    if (lk && visFilter !== "Completed") setVisFilter("Completed");
    if (!lk && cid && visFilter === "Completed") setVisFilter("All");
  }, [cid, courses.length]);
  const rank = (q) => ({ open: 0, upcoming: 1, closed: 2, draft: 3 }[winOf(q)] ?? 4) + (doneC(q) ? 10 : 0);
  let list = inCourse.filter(tabTest[visFilter] || tabTest.All).sort((a, b) => (rank(a) - rank(b)) || ((tms(a.endAt) || 0) - (tms(b.endAt) || 0)));
  if (qq) list = list.filter((q) => ((q.title || "") + " " + (course(q.courseId)?.title || "")).toLowerCase().includes(qq.toLowerCase()));
  const totalAwait = quizzes.filter((q) => !cid || q.courseId === cid).reduce((n, q) => n + awaiting(q), 0);
  const graded = atts.filter((a) => a.status === "graded" && quizzes.some((q) => q.id === a.quizId && (!cid || q.courseId === cid)));
  const bestG = collapseBest(atts.filter((a) => inCourse.some((q) => q.id === a.quizId))).filter((a) => a.status === "graded" && Number(a.maxScore) > 0);
  const avg = bestG.length ? Math.round(100 * bestG.reduce((n, a) => n + Number(a.score || 0) / Number(a.maxScore), 0) / bestG.length) + "%" : "—";
  const partN = atts.filter((a) => quizzes.some((q) => q.id === a.quizId && (!cid || q.courseId === cid))).length;
  const stuN = ens.filter((en) => (!cid || en.courseId === cid) && String(en.status || "").toLowerCase() !== "cancelled").length;
  const pubQ = inCourse.filter((q) => isPublished(q) && winOf(q) !== "upcoming");
  const pairN = new Set(atts.filter((a) => pubQ.some((q) => q.id === a.quizId)).map((a) => a.uid + "|" + a.quizId)).size;
  const slots = pubQ.reduce((n, q) => n + ens.filter((en) => en.courseId === q.courseId && String(en.status || "").toLowerCase() !== "cancelled").length, 0);
  const part = slots ? Math.round(100 * pairN / slots) : "—";

  const openForm = async (quiz) => {
    if (!quiz) { setForm({ courseId: pickCreateCourseId(courses, cid), status: "Published", questions: [blankQ("mcq")] }); return; }
    const qs = qqs.filter((x) => x.quizId === quiz.id).sort((a, b) => (a.order || 0) - (b.order || 0));
    let answers = {};
    try { const kd = await getDoc(doc(db, "quizKeys", quiz.id)); answers = kd.exists() ? (kd.data().answers || {}) : {}; } catch {}
    setForm({ ...quiz, questions: qs.length ? qs.map((x) => ({ ...x, correct: answers[x.id] || 0, kind: kindOf(x) })) : [blankQ("mcq")] });
  };
  const dup = async (q) => {
    if (isCourseLocked(course(q.courseId))) return;
    await addDoc(collection(db, "quizzes"), { courseId: q.courseId, title: (q.title || "Quiz") + " (copy)", instructions: q.instructions || "", timeLimitMinutes: q.timeLimitMinutes ?? null, dueDate: q.dueDate || "", maxAttempts: Math.max(1, Number(q.maxAttempts) || 1), status: "Draft", createdBy: uid, createdAt: serverTimestamp() });
    refreshTrainerStore(uid);
  };
  const del = async (q) => {
    const ok = await showConfirmDialog({ title: "Delete quiz?", message: q.title, tone: "danger", confirmLabel: "Delete" });
    if (!ok) return;
    await deleteDoc(doc(db, "quizzes", q.id));
    refreshTrainerStore(uid);
  };
  const togglePub = async (q) => {
    if (isCourseLocked(course(q.courseId))) return;
    if (isPublished(q)) {
      const has = atts.some((a) => a.quizId === q.id);
      if (has) {
        const ok = await showConfirmDialog({ title: "Unpublish quiz?", message: "Students with attempts will no longer see this quiz until you publish it again.", tone: "danger", confirmLabel: "Unpublish" });
        if (!ok) return;
      }
      await updateDoc(doc(db, "quizzes", q.id), { status: "Draft" });
    } else {
      await updateDoc(doc(db, "quizzes", q.id), { status: "Published" });
      notifyQuizPosted({ id: q.id, courseId: q.courseId, title: q.title });
    }
    refreshTrainerStore(uid);
  };

  if (quizId) {
    if (!pack) return e("div", { className: "th2" }, e("div", { className: "th2-skline" }));
    const quiz = quizzes.find((x) => x.id === quizId);
    if (!quiz) return e("div", { className: "th2" }, e("button", { type: "button", className: "th2-back", "data-nav": "quizzes", "aria-label": "Back to Quizzes" }, "← Quizzes"), e("p", null, "Quiz not found."));
    if (quiz.courseId) setTrainerCourseId("quizzes", quiz.courseId);
    return e(Review, { pack, quiz, uid, go });
  }

  const newQuiz = () => { if (!createDisabled) openForm(); };
  const fmtShort = (v) => { const t = tms(v); if (!t) return ""; const d = new Date(t); return d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }) + " · " + d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }); };
  const relQ = (q) => {
    const w = winOf(q), now = Date.now(), sa = tms(q.startAt), ea = tms(q.endAt) || (q.dueDate ? new Date(q.dueDate + "T23:59:59").getTime() : 0);
    const days = (ms) => Math.max(1, Math.round(Math.abs(ms) / 86400000));
    if (w === "upcoming") return "Opens in " + days(sa - now) + " day" + (days(sa - now) === 1 ? "" : "s");
    if (w === "closed") return "Closed " + days(now - ea) + " day" + (days(now - ea) === 1 ? "" : "s") + " ago";
    if (w === "open" && ea) { const d = Math.floor((ea - now) / 86400000); return d <= 0 ? "Closes today" : "Closes in " + d + " day" + (d === 1 ? "" : "s"); }
    return w === "draft" ? "Not published" : "Always open";
  };
  const table = () => {
    if (pack?.quizErr && pack?.extrasReady) return e("div", { className: "th2-err" }, pack.quizErr, " ", e("button", { className: "th2-btn", onClick: () => refreshTrainerStore(uid) }, "Try again"));
    const head = e("div", { className: "thx-row thx-h qzx-row" }, e("div", null, "Quiz"), e("div", null, "Available"), e("div", null, "Taken"), e("div", null, "Graded"), e("div", null, "Status"), e("div", null, "Actions"));
    if (!pack || !pack.extrasReady) return e("div", { className: "thx-table" }, head, [1,2,3].map((i) => e("div", { key: i, className: "thx-row thx-skrow" }, e("div", { className: "thx-sk" }))));
    if (!list.length) {
      const filtered = inCourse.length > 0;
      return e("div", { className: "thx-empty" },
        e("span", { className: "thx-eico" }, e(KpiIco, { kind: "list" })),
        e("b", null, filtered ? "Nothing matches this filter" : "No quizzes yet"),
        e("p", null, filtered ? "Try another tab or clear the search." : "Create a quiz; it reaches your students when you publish it."),
        filtered ? e("button", { type: "button", className: "th2-btn", onClick: () => { setVisFilter("All"); setQq(""); } }, "Show all quizzes")
          : e("button", { type: "button", className: "th2-create", disabled: createDisabled, onClick: newQuiz }, e(Plus), " Create quiz"));
    }
    return e("div", { className: "thx-table" }, head,
      list.map((qz) => {
        const c = course(qz.courseId);
        const qs = qqs.filter((x) => x.quizId === qz.id);
        const total = ens.filter((en) => en.courseId === qz.courseId && String(en.status || "").toLowerCase() !== "cancelled").length;
        const mine = atts.filter((a) => a.quizId === qz.id);
        const takers = new Set(mine.map((a) => a.uid)).size;
        const grN = mine.filter((a) => a.status === "graded").length;
        const need = awaiting(qz);
        const pct = total ? Math.round(takers / total * 100) : 0;
        const pub = isPublished(qz);
        const lockedC = isCourseLocked(c);
        const w = winOf(qz);
        const maxA = Math.max(1, Number(qz.maxAttempts) || 1);
        const stL = { open: "Open", upcoming: "Upcoming", closed: "Closed", draft: "Draft" }[w];
        const stK = { open: "open", upcoming: "soon", closed: "closed", draft: "draft" }[w];
        const pts = qs.reduce((n, x) => n + Number(x.points || 0), 0);
        return e("div", { key: qz.id, className: "thx-row qzx-row" + (need ? " need" : "") },
          e("div", { className: "thx-hw" },
            e("button", { type: "button", className: "thx-title", title: qz.title, onClick: () => go("quiz/" + qz.id) }, qz.title || "Quiz"),
            e("small", { title: c?.title || "" }, c?.title || qz.courseId),
            e("span", { className: "qzx-chips" },
              e("i", null, qs.length + " question" + (qs.length === 1 ? "" : "s")),
              pts ? e("i", null, pts + " pts") : null,
              e("i", null, qz.timeLimitMinutes ? qz.timeLimitMinutes + " min" : "No time limit"),
              e("i", { className: maxA > 1 ? "hl" : "" }, maxA > 1 ? maxA + " attempts" : "1 attempt"))),
          e("div", { className: "thx-due" + (w === "closed" ? " over" : "") }, e("b", null, w === "upcoming" ? "Opens " + (fmtShort(qz.startAt) || "—") : (fmtShort(qz.endAt) || (qz.dueDate ? fmtDate(qz.dueDate) : "No end date"))), e("small", null, relQ(qz))),
          e("div", { className: "thx-subm" }, e("b", null, takers, e("span", null, " / " + total)), e("i", null, e("em", { style: { width: pct + "%" } })), mine.length > takers ? e("small", { className: "qzx-sm" }, mine.length + " attempts") : null),
          e("div", { className: "thx-gr" }, e("b", null, grN, e("span", null, " / " + mine.length)), need ? e("span", { className: "thx-need" }, need + " to grade") : e("small", null, mine.length && grN === mine.length ? "All graded" : "—")),
          e("div", null, e("span", { className: "thx-pill " + stK }, stL)),
          e("div", { className: "thx-acts" },
            e("button", { type: "button", className: "thx-btn" + (need ? " pri" : ""), onClick: () => go("quiz/" + qz.id) }, need ? "Grade" : "Review"),
            e(RowMenu, { locked: lockedC, items: [
              { label: "Edit", icon: "edit", lockWhenDone: true, onClick: () => openForm(qz) },
              { label: pub ? "Unpublish" : "Publish", icon: pub ? "unpublish" : "publish", lockWhenDone: true, onClick: () => togglePub(qz) },
              { label: "Duplicate", icon: "dup", lockWhenDone: true, onClick: () => dup(qz) },
              { label: "Delete", icon: "del", danger: true, lockWhenDone: true, onClick: () => del(qz) }
            ] }))
        );
      })
    );
  };
  const curC = cid ? course(cid) : null;
  const gPct = partN ? Math.round(100 * graded.length / partN) : 0;
  return e("div", { className: "th2 thx" },
    e("div", { className: "th2-head" },
      e("div", null, e("h2", null, "Quizzes"), e("p", null, "Create, schedule and grade quizzes")),
      e("div", { className: "th2-head-acts" },
        e("button", { type: "button", className: "th2-btn th2-avgbtn", onClick: () => { if (cid) go("quiz-averages/" + cid); else go("quiz-averages"); } }, e(KpiIco, { kind: "chart" }), " Quiz averages"),
        e("button", { className: "th2-create", disabled: createDisabled, title: createDisabled ? "Course is completed" : "", onClick: newQuiz }, e(Plus), " Create quiz")
      )
    ),
    e("div", { className: "thx-course" },
      e("label", null, "Course"),
      e(CourseSelect, { courses, cid, counts, countNoun: "quiz", onPick: pick }),
      e("span", { className: "thx-meta" }, curC ? ((counts[cid]?.students || 0) + " students · " + inCourse.length + " quizzes") : (courses.length + " courses · " + inCourse.length + " quizzes"))
    ),
    e("div", { className: "thx-bar" },
      e("div", { className: "thx-tabs", role: "tablist" }, Object.keys(tabTest).map((t) =>
        e("button", { key: t, type: "button", role: "tab", "aria-selected": visFilter === t, className: (visFilter === t ? "on" : "") + (t === "To grade" && tabCount[t] ? " hot" : ""), onClick: () => setVisFilter(t) }, t, e("span", null, String(tabCount[t]))))),
      e("div", { className: "thx-search" },
        e("svg", { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2 }, e("circle", { cx: 11, cy: 11, r: 7 }), e("path", { d: "M21 21l-4.3-4.3" })),
        e("input", { placeholder: "Search quizzes", value: qq, onChange: (ev) => setQq(ev.target.value) }))
    ),
    e("div", { className: "thx-stats" },
      e("div", { className: "thx-stat" }, e("strong", null, String(inCourse.length)), e("span", null, "Quizzes"), e("small", null, tabCount.Open + " open · " + tabCount.Upcoming + " upcoming · " + tabCount.Draft + " draft")),
      e("div", { className: "thx-stat" + (totalAwait ? " hot" : "") }, e("strong", { className: "v" }, String(totalAwait)), e("span", null, "To grade"), e("small", null, totalAwait ? "Attempts waiting for you" : "You're all caught up")),
      e("div", { className: "thx-stat" }, e("strong", { className: "a" }, part === "—" ? "—" : part + "%"), e("span", null, "Participation"), e("small", null, "Students who took the quizzes")),
      e("div", { className: "thx-stat" }, e("strong", { className: "g" }, String(avg)), e("span", null, "Average score"), e("small", { className: "qzx-sm" }, "Best attempt per student"), e("div", { className: "thx-meter" }, e("i", { style: { width: gPct + "%" } })), e("small", null, gPct + "% of attempts graded"))
    ),
    table(),
    form ? e(QuizForm, { form, courses, uid, onClose: () => setForm(null), onSaved: () => refreshTrainerStore(uid) }) : null
  );
}

let root;
export function renderTrainerQuizzesV2(host, props) {
  if (!host) return false;
  try {
    if (!root) root = createRoot(host);
    root.render(e(Boundary, null, e(Page, props)));
    return true;
  } catch (err) {
    host.innerHTML = `<p class="th2-err">${String(err?.message || err)} <button type="button" class="th2-btn" id="tq2r">Try again</button></p>`;
    host.querySelector("#tq2r")?.addEventListener("click", () => renderTrainerQuizzesV2(host, props));
    return false;
  }
}
