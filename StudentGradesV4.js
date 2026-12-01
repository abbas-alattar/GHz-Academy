import { createElement as e, useEffect, useMemo, useState, Component } from "https://esm.sh/react@18.3.1";
import { createRoot } from "https://esm.sh/react-dom@18.3.1/client";
import { parseScore, computeAverage, fmt1, formatScore as fmt, gradeCalc, averageTip, scoresFromDoc, resultFromStored } from "./gradeCalc.js?v=r4qg";
import { getCourseResult } from "./student-dash-data.js?v=stu11-r2q";
import { exportStudentGradesPdf } from "./AdminPdfExport.js?v=r5-r7-r8";

const asArray = (x) => Array.isArray(x) ? x : [];
const roots = new WeakMap();
const printState = { popup: "" };

class Boundary extends Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err) { console.error("StudentGradesV4", err?.code || err?.message || err); }
  render() {
    if (this.state.err) {
      const code = this.state.err?.code || this.state.err?.message || String(this.state.err);
      return e("div", { className: "sg4-load-fail" },
        e("p", { className: "banner" }, "Grades could not load"),
        e("p", { className: "banner" }, String(code)),
        e("button", { type: "button", className: "btn btn-sm", onClick: () => { this.setState({ err: null }); this.props.onRetry?.(); } }, "Try again"),);
    }
    return this.props.children;
  }
}

function passMarkOf(scheme) {
  const n = Number(scheme?.passMark);
  return Number.isFinite(n) ? n : 60;
}
function isCompleted(c) {
  const s = String(c?.status ?? c?.courseStatus ?? "").trim();
  return /^completed$/i.test(s);
}
function dateMs(raw) {
  if (raw == null || raw === "") return 0;
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (raw && typeof raw.toMillis === "function") return raw.toMillis();
  if (raw && typeof raw.seconds === "number") return raw.seconds * 1000;
  const s = String(raw);
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime();
  const n = Date.parse(s);
  return Number.isFinite(n) ? n : 0;
}
function fmtWhen(raw) {
  const ms = dateMs(raw);
  if (!ms) return "";
  try { return new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }); } catch { return ""; }
}
function icoPrint() {
  return e("svg", { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2", "aria-hidden": true },
    e("path", { d: "M6 9V2h12v7" }),
    e("path", { d: "M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2" }),
    e("path", { d: "M6 14h12v8H6z" }));
}
function studentMeta(opts) {
  const s = opts.student || {};
  const id = s.studentId || s.id7 || "";
  return {
    who: [s.name || "Student", id ? String(id).padStart(7, "0").slice(-7) : ""].filter(Boolean).join(" · ")
  };
}
function trainerLabel(c) {
  const raw = Array.isArray(c.trainerNames) && c.trainerNames.length ? c.trainerNames : [c.trainerName || c.instructor];
  const seen = new Set();
  const out = [];
  raw.forEach((n) => {
    const t = String(n || "").trim();
    const k = t.toLowerCase();
    if (t && !seen.has(k)) { seen.add(k); out.push(t); }
  });
  return out.join(", ") || "—";
}
function componentLabel(title) {
  const t = String(title || "").toLowerCase();
  if (/attend/.test(t)) return "Attendance";
  if (/home|hw/.test(t)) return "Homework";
  if (/quiz/.test(t)) return "Quizzes";
  return String(title || "Component");
}
function liveGrade(course) {
  if (!isCompleted(course)) return { avg: null, passed: null, values: {}, unpublished: true, status: "In progress" };
  const scheme = course.scheme;
  if (!scheme) return { avg: null, passed: null, values: {}, unpublished: false, status: "loading" };
  const res = resultFromStored(scheme, course.gradeDoc, course.status);
  if (res.unpublished || res.missing) return { avg: null, passed: null, values: res.values || {}, unpublished: true, status: "Not saved yet" };
  return { avg: res.avg, passed: res.passed, values: res.values || {}, unpublished: false, status: res.status, pass: res.pass };
}
function rowsForCourse(course) {
  const scheme = course.scheme;
  const comps = Array.isArray(scheme?.components) ? scheme.components : [];
  const live = liveGrade(course);
  const vals = live.values || course.vals || {};
  const pass = passMarkOf(scheme);
  const avg = live.avg;
  const passed = live.unpublished ? null : live.passed;
  const tip = live.tip || averageTip(scheme, vals);
  const rows = comps.map((c) => {
    const w = Number(c.weight) || 0;
    const v = parseScore(vals[c.id]);
    const pts = ((v == null ? 0 : v) * w) / 100;
    return { section: c.title || "Section", weight: w + "%", score: v == null ? "—" : fmt1(v), weighted: fmt1(pts), result: fmt1(pts) };
  });
  rows.push({
    section: "Final average",
    weight: "100%",
    score: avg == null ? "—" : fmt1(avg),
    weighted: passed == null ? "—" : (passed ? "Passed" : "Failed"),
    result: passed == null ? "—" : (passed ? "Passed" : "Failed")
  });
  return { rows, avg, passed: live.unpublished ? null : live.passed, pass, comps, values: vals, tip: live.tip, unpublished: !!live.unpublished, status: live.status };
}
async function printCourses(opts, list) {
  const preview = window.open("", "_blank");
  if (!preview) { printState.popup = "Allow popups to view the PDF"; return false; }
  printState.popup = "";
  try {
    preview.document.open();
    preview.document.write("<!DOCTYPE html><title>Preparing PDF...</title><body style=\"font-family:IBM Plex Sans,sans-serif;color:#0F2747;padding:40px\">Preparing PDF...</body>");
    preview.document.close();
  } catch (_) {}
  const meta = studentMeta(opts);
  const done = (list || []).filter(isCompleted);
  const courses = done.map((c) => {
    const pack = rowsForCourse(c);
    const comps = pack.rows.slice(0, -1).map((r) => ({ section: componentLabel(r.section), weight: r.weight, score: r.score, weighted: r.weighted }));
    return { title: c.title || "Course", trainer: trainerLabel(c), rows: comps, avg: pack.avg, passed: pack.passed, pass: pack.pass, completed: true };
  });
  const s = opts.student || {};
  try {
    await exportStudentGradesPdf({
      courses,
      studentName: s.name || "Student",
      studentId: s.studentId || s.id7 || "",
      previewWin: preview
    });
  } catch (err) {
    printState.popup = String(err?.message || err);
    try { if (!preview.closed) preview.close(); } catch (_) {}
    return false;
  }
  return true;
}

function ensureCss() {
  if (document.getElementById("sgr-css")) return;
  const link = document.createElement("link");
  link.id = "sgr-css";
  link.rel = "stylesheet";
  link.href = "./StudentGradesRecord.css?v=r2";
  document.head.appendChild(link);
}

class CardBound extends Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err) { console.error("StudentGradesV4 row", this.props.title, err?.code || err?.message || err); }
  render() {
    if (this.state.err) {
      return e("div", { className: "sgr-row" },
        e("div", { className: "sgr-course" }, e("div", { className: "sgr-cn" }, this.props.title || "Course"),
          e("div", { className: "sgr-cm sgr-bad" }, "This course could not be shown. Please refresh the page.")));
    }
    return this.props.children;
  }
}

function CourseRow({ course, opts, onPopup }) {
  const [open, setOpen] = useState(false);
  const pack = rowsForCourse(course);
  const { avg, pass, comps } = pack;
  const vals = pack.values || course.vals || {};
  const result = pack.unpublished || pack.passed == null ? null : (pack.passed ? "ok" : "bad");
  const delta = avg == null ? null : Math.round((Number(avg) - pass) * 10) / 10;
  const deltaTxt = delta == null ? "" : (delta >= 0 ? fmt(delta) + " points above the pass mark" : fmt(Math.abs(delta)) + " points below the pass mark");
  const canOpen = !pack.unpublished && comps.length > 0;
  const id = "sgr-d-" + String(course.id || course.title || "").replace(/[^a-z0-9]/gi, "");
  return e("div", { className: "sgr-item" + (open ? " is-open" : "") },
    e("div", { className: "sgr-row" },
      e("div", { className: "sgr-course" },
        e("div", { className: "sgr-cn" }, course.title || "Course"),
        e("div", { className: "sgr-cm" }, "Trainer(s): " + trainerLabel(course))),
      e("div", { className: "sgr-c sgr-pm" }, e("span", { className: "sgr-lbl" }, "Pass mark"), fmt(pass)),
      e("div", { className: "sgr-c sgr-avg " + (result || "") }, e("span", { className: "sgr-lbl" }, "Average"), pack.unpublished ? "—" : fmt(avg)),
      e("div", { className: "sgr-c" }, result
        ? e("span", { className: "sgr-res " + result }, result === "ok" ? "PASSED" : "FAILED")
        : e("span", { className: "sgr-res wait" }, "NOT PUBLISHED")),
      e("div", { className: "sgr-c sgr-act" }, canOpen
        ? e("button", { type: "button", className: "sgr-more", "aria-expanded": open, "aria-controls": id, onClick: () => setOpen(!open) }, open ? "Hide ▴" : "Details ▾")
        : null)
    ),
    course.schemeErr ? e("p", { className: "sgr-note sgr-bad" }, "Part of this course's grades could not load. Please refresh the page.") : null,
    open && canOpen ? e("div", { className: "sgr-det", id },
      e("div", { className: "sgr-parts" }, comps.map((c, i) => {
        const v = parseScore(vals[c.id]);
        return e("div", { className: "sgr-part", key: String(c.id || c.title || i) },
          e("div", { className: "l" }, componentLabel(c.title)),
          e("div", { className: "v" }, v == null ? "—" : fmt(v)),
          e("div", { className: "w" }, "weight " + (Number(c.weight) || 0) + "%"));
      })),
      e("div", { className: "sgr-detfoot" },
        e("span", null, deltaTxt),
        e("button", { type: "button", className: "sgr-link", onClick: async () => { await printCourses(opts, [course]); onPopup(printState.popup); } }, icoPrint(), " Print this course"))
    ) : null
  );
}

function ProgressRow({ course }) {
  // Courses that are not completed show only how the grade is made up (no scores).
  const comps = Array.isArray(course.scheme?.components) ? course.scheme.components : [];
  return e("div", { className: "sgr-ip" },
    e("div", { className: "sgr-ip-top" },
      e("div", null,
        e("div", { className: "sgr-cn" }, course.title || "Course"),
        e("div", { className: "sgr-cm" }, "Trainer(s): " + trainerLabel(course) + (course.scheme ? " · Pass mark " + fmt(passMarkOf(course.scheme)) : ""))),
      e("span", { className: "sgr-tag" }, "Grades after completion")),
    comps.length
      ? e("div", { className: "sgr-dist" },
          e("span", { className: "sgr-dist-l" }, "Grade distribution"),
          comps.map((c, i) => e("span", { className: "sgr-w", key: String(c.id || c.title || i) },
            componentLabel(c.title), e("b", null, (Number(c.weight) || 0) + "%"))))
      : e("div", { className: "sgr-dist" }, e("span", { className: "sgr-cm" }, course.schemeErr ? "Grade distribution could not load. Please refresh the page." : "Grade distribution not set yet.")));
}

function App({ opts }) {
  const [popup, setPopup] = useState(printState.popup);
  const courses = asArray(opts.courses);
  useEffect(() => { ensureCss(); }, []);
  const done = useMemo(() => {
    // Most recently updated grades first (trainer save time), then the latest course end date.
    const updated = (c) => {
      const g = c.gradeDoc || {};
      return dateMs(g.updatedAt) || dateMs(g.savedAt) || dateMs(g.publishedAt) || dateMs(g.gradedAt) || 0;
    };
    return courses.filter(isCompleted).slice().sort((a, b) => updated(b) - updated(a) || dateMs(b.endDate || b.end || b.endOn) - dateMs(a.endDate || a.end || a.endOn));
  }, [courses]);
  const open = useMemo(() => courses.filter((c) => !isCompleted(c)).slice().sort((a, b) => dateMs(a.startDate || a.start || a.startOn) - dateMs(b.startDate || b.start || b.startOn)), [courses]);
  const avgs = done.map((c) => liveGrade(c).avg).filter((n) => n != null);
  const overall = avgs.length ? Math.round((avgs.reduce((s, n) => s + n, 0) / avgs.length) * 10) / 10 : null;
  const passedN = done.filter((c) => liveGrade(c).passed === true).length;
  const failedN = done.filter((c) => liveGrade(c).passed === false).length;

  const header = (busy) => e("div", { className: "sgr-hd" },
    e("div", null, e("h2", null, "Academic Record"), e("p", null, "Final results of completed courses")),
    e("button", { type: "button", className: "sgr-print", disabled: busy || !done.length, title: done.length ? "Print all grades" : "Available when a course is completed",
      onClick: async () => { await printCourses(opts, done); setPopup(printState.popup); } }, icoPrint(), " Print record"));
  const kpi = (label, value, cls) => e("div", { className: "sgr-num" }, label, e("b", { className: cls || "" }, value));

  if (opts.loading) {
    return e("div", { className: "sgr" }, e("div", { className: "sgr-paper" }, header(true),
      e("div", { className: "sgr-sum" }, kpi("Overall average", "…"), kpi("Completed", "…"), kpi("Passed", "…"), kpi("Failed", "…")),
      e("div", { className: "sgr-sec" }, e("div", { className: "sgr-sk" }), e("div", { className: "sgr-sk" }), e("div", { className: "sgr-sk" }))));
  }

  return e("div", { className: "sgr" },
    e("div", { className: "sgr-paper" },
      header(false),
      opts.stale ? e("p", { className: "sgr-note" }, "Updating grades…") : null,
      popup ? e("p", { className: "sgr-note sgr-bad" }, popup) : null,
      e("div", { className: "sgr-sum" },
        kpi("Overall average", overall == null ? "—" : fmt(overall)),
        kpi("Completed", String(done.length)),
        kpi("Passed", String(passedN), "ok"),
        kpi("Failed", String(failedN), "bad")),
      e("div", { className: "sgr-sec" },
        e("h3", null, "Completed courses"),
        done.length ? e("div", { className: "sgr-table", role: "table" },
          e("div", { className: "sgr-row sgr-th" },
            e("div", null, "Course"), e("div", { className: "sgr-c sgr-pm" }, "Pass mark"), e("div", { className: "sgr-c" }, "Average"), e("div", { className: "sgr-c" }, "Result"), e("div", { className: "sgr-c sgr-act" }, "")),
          done.map((c, i) => e(CardBound, { key: "d-" + String(c.id || "") + "-" + i, title: c.title }, e(CourseRow, { course: c, opts, onPopup: setPopup })))
        ) : e("p", { className: "sgr-empty" }, "No completed courses yet. Your final results will appear here once a course is completed.")),
      open.length ? e("div", { className: "sgr-sec" },
        e("h3", null, "In progress"),
        open.map((c, i) => e(CardBound, { key: "o-" + i + "-" + (c.id || c.title || "x"), title: c.title }, e(ProgressRow, { course: c })))) : null,
      e("p", { className: "sgr-foot" }, "Grades appear here once a course is marked completed.")
    )
  );
}

export function renderStudentGradesV4(opts = {}) {
  const host = opts?.host;
  if (!host) return false;
  try {
    let root = roots.get(host);
    // If something replaced the page's content, start a fresh view instead of updating a detached one.
    if (root && !host.querySelector(".sgr")) { try { root.unmount(); } catch (_) {} roots.delete(host); root = null; }
    if (!root) { root = createRoot(host); roots.set(host, root); }
    root.render(e(Boundary, null, e(App, { opts })));
    opts.onReady?.();
    return true;
  } catch (err) {
    console.error("StudentGradesV4", err?.code || err?.message || err);
    try {
      host.innerHTML = "<p class=\"banner\">Grades could not load<br>" + String(err?.code || err?.message || err) + "</p><button class=\"btn btn-sm\" type=\"button\" id=\"sg4Retry\">Retry</button>";
      document.getElementById("sg4Retry")?.addEventListener("click", () => opts?.onRetry?.());
    } catch (_) {}
    return false;
  }
}
