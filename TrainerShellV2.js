import { createElement as e, Component } from "https://esm.sh/react@18.3.1";
import { createRoot } from "https://esm.sh/react-dom@18.3.1/client";
import { loadTrainerStore, getTrainerStore } from "./TrainerStore.js?v=ag1z";

class Boundary extends Component {
  constructor(p) { super(p); this.state = { err: null }; }
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err) { console.error("TrainerShellV2", err); }
  render() {
    if (this.state.err) {
      return e("div", { className: "tr2" },
        e("p", { className: "tr2-err" }, String(this.state.err?.message || this.state.err),
          e("button", { type: "button", className: "tr2-btn", onClick: () => { this.setState({ err: null }); this.props.onRetry?.(); } }, "Try again")));
    }
    return this.props.children;
  }
}

const titles = {
  courses: "My courses", homework: "Homework", quizzes: "Quizzes", grades: "Grades",
  attendance: "Attendance", announcements: "Announcements", roster: "Roster", coursecontent: "Course content",
  hwavg: "Homework averages", qzavg: "Quiz averages", notifications: "Notifications", profile: "Profile"
};

function parseHash() {
  const raw = (location.hash || "#courses").replace(/^#/, "");
  const qi = raw.indexOf("?");
  const path = (qi >= 0 ? raw.slice(0, qi) : raw) || "courses";
  const params = new URLSearchParams(qi >= 0 ? raw.slice(qi + 1) : "");
  if (path.indexOf("course/") === 0) return { view: "coursecontent", courseId: path.split("/")[1], params, path };
  if (path.indexOf("roster/") === 0) return { view: "roster", courseId: path.split("/")[1], params, path };
  if (path.indexOf("homework-averages") === 0) {
    const parts = path.split("/");
    return { view: "hwavg", courseId: parts[1] || "", params, path };
  }
  if (path.indexOf("quiz-averages") === 0) {
    const parts = path.split("/");
    return { view: "qzavg", courseId: parts[1] || "", params, path };
  }
  if (path.indexOf("homework/") === 0) return { view: "homework", assignmentId: path.split("/")[1], params, path };
  if (path.indexOf("quiz/") === 0) return { view: "quizzes", quizId: path.split("/")[1], params, path };
  if (path.indexOf("grades/") === 0) return { view: "grades", courseId: path.split("/")[1], params, path };
  if (path.indexOf("attendance/") === 0) return { view: "attendance", sessionId: path.split("/")[1], params, path };
  const map = { courses: "courses", homework: "homework", quizzes: "quizzes", grades: "grades", attendance: "attendance", announcements: "announcements", notifications: "notifications", profile: "profile", profilev2: "profile" };
  return { view: map[path] || "courses", params, path };
}

// Address bar shows the course's current name (slug); the internal id never changes. Display only.
function findCourse(key) {
  const list = (getTrainerStore() || {}).courses || [];
  return list.find((c) => c.id === key) || list.find((c) => c.slug && c.slug === key) || null;
}
async function resolveInfo(info, uid) {
  const key = info.courseId || info.params.get("course") || "";
  if (!key || findCourse(key)) return info;
  try { await loadTrainerStore(uid); } catch (_) {}
  // loadTrainerStore returns at once while the first load is still running, so wait for the course list itself.
  const t0 = Date.now();
  while (!findCourse(key) && Date.now() - t0 < 15000) {
    const st = getTrainerStore();
    if (st && st.loading === false) break;
    await new Promise((r) => setTimeout(r, 120));
  }
  return info;
}
function idFor(info) {
  const key = info.courseId || info.params.get("course") || "";
  const c = key ? findCourse(key) : null;
  return c ? c.id : key;
}
function prettyUrl(info) {
  try {
    const key = info.courseId || info.params.get("course") || "";
    const c = key ? findCourse(key) : null;
    if (!c || !c.slug || c.slug === c.id) return;
    const cur = location.hash || "";
    let next = cur;
    if (info.courseId) next = next.replace("/" + encodeURIComponent(info.courseId), "/" + encodeURIComponent(c.slug)).replace("/" + info.courseId, "/" + c.slug);
    if (info.params.get("course")) next = next.replace("course=" + info.params.get("course"), "course=" + encodeURIComponent(c.slug));
    if (next !== cur) history.replaceState(history.state, "", next);
  } catch (_) {}
}

function paintFail(host, err) {
  if (!host) return;
  host.innerHTML = `<div class="tr2-timeout"><h3>This section could not load</h3><p>${String(err?.message || err || "Unknown error")}</p><button type="button" class="tr2-btn pri" data-tr2-retry="1">Retry</button></div>`;
  host.querySelector("[data-tr2-retry]")?.addEventListener("click", () => {
    try { window.__ghzTrainerGo?.(location.hash || "#courses"); } catch (e) { console.warn("[ghz-reload]", "trainer section retry", e); }
  });
}
async function runSection(host, loader) {
  try {
    const fn = await loader();
    if (typeof fn === "function") fn();
  } catch (err) {
    console.error(err);
    paintFail(host, err);
  }
}

export function bootTrainerShellV2({ uid, name } = {}) {
  try { window.__trainerBooted = true; } catch {}
  const go = (hash) => {
    const h = hash.startsWith("#") ? hash : "#" + hash;
    if ((location.hash || "") === h) {
      showR(parseHash());
      return;
    }
    history.pushState({ view: h }, "", h);
    showR(parseHash());
  };
  window.__ghzTrainerGo = go;
  window.__ghzTrainerLeave = null;
  const showR = async (info) => {
    info = await resolveInfo(info, uid);
    const cid = idFor(info);
    if (info.courseId && cid !== info.courseId) info = { ...info, courseId: cid };
    else if (info.params.get("course") && cid !== info.params.get("course")) { const q = new URLSearchParams(info.params); q.set("course", cid); info = { ...info, params: q }; }
    show(info);
    prettyUrl(info);
  };

  const show = (info) => {
    const nameV = info.view;
    document.querySelectorAll("[id^=view-]").forEach((s) => s.classList.add("hidden"));
    const el = document.getElementById("view-" + nameV);
    if (el) el.classList.remove("hidden");
    document.querySelectorAll(".side nav a").forEach((a) => {
      const on = a.dataset.view === nameV || (nameV === "coursecontent" && a.dataset.view === "courses") || (nameV === "roster" && a.dataset.view === "courses") || (nameV === "hwavg" && a.dataset.view === "homework") || (nameV === "qzavg" && a.dataset.view === "quizzes");
      a.classList.toggle("on", !!on);
    });
    const t = document.getElementById("pageTitle");
    const label = titles[nameV] || "Trainer";
    if (t) t.textContent = label;
    const tm = document.getElementById("tmTitle") || document.querySelector(".tm-title");
    if (tm) tm.textContent = label;
    const cid = info.courseId || info.params.get("course") || "";
    if (nameV === "courses") {
      runSection(document.getElementById("tr2CoursesRoot"), () => import("./TrainerCoursesV2.js?v=r3st").then((m) => () => m.renderTrainerCoursesV2(document.getElementById("tr2CoursesRoot"), { uid, go, name })));
    }
    if (nameV === "coursecontent" && cid) {
      const host = document.getElementById("cc1Root");
      runSection(host, () => import("./CourseContentV1.js?v=docx2-r7").then((m) => () => { m.renderCourseContentV1({ host, loading: true }); m.renderCourseContentV1({ host, courseId: cid, role: "trainer", uid, name }); }));
    }
    if (nameV === "roster" && cid) {
      const host = document.getElementById("cr1Root");
      runSection(host, () => import("./CourseRosterV1.js?v=2-r2").then((m) => () => { m.renderCourseRosterV1({ host, loading: true }); m.renderCourseRosterV1({ host, courseId: cid, role: "trainer", uid, backHref: "#courses" }); }));
    }
    if (nameV === "homework") runSection(document.getElementById("tr2HwRoot"), () => import("./TrainerHomeworkV2.js?v=r6sz").then((m) => () => m.renderTrainerHomeworkV2(document.getElementById("tr2HwRoot"), { uid, go, assignmentId: info.assignmentId, courseId: cid })));
    if (nameV === "hwavg") runSection(document.getElementById("tr2HwAvgRoot"), () => import("./HomeworkAveragesV1.js?v=r3z").then((m) => () => m.renderHomeworkAveragesV1(document.getElementById("tr2HwAvgRoot"), { uid, go, courseId: info.courseId || "", courses: getTrainerStore()?.courses || [] })));
    if (nameV === "quizzes") runSection(document.getElementById("tr2QuizRoot"), () => import("./TrainerQuizzesV2.js?v=r2qqbat2sz").then((m) => () => m.renderTrainerQuizzesV2(document.getElementById("tr2QuizRoot"), { uid, go, quizId: info.quizId, courseId: cid })));
    if (nameV === "qzavg") runSection(document.getElementById("tr2QzAvgRoot"), () => import("./QuizAveragesV1.js?v=r2qz").then((m) => () => m.renderQuizAveragesV1(document.getElementById("tr2QzAvgRoot"), { uid, go, courseId: info.courseId || "", courses: getTrainerStore()?.courses || [] })));
    if (nameV === "grades") runSection(document.getElementById("tr2GradesRoot"), () => import("./TrainerGradesV2.js?v=proj3-r2-r4-r5-r8gc").then((m) => () => m.renderTrainerGradesV2(document.getElementById("tr2GradesRoot"), { uid, go, courseId: info.courseId || "", listCourse: cid })));
    if (nameV === "attendance") runSection(document.getElementById("tr2AttRoot"), () => import("./TrainerAttendanceV2.js?v=r4lock").then((m) => () => m.renderTrainerAttendanceV2(document.getElementById("tr2AttRoot"), { uid, go, courseId: cid, sessionId: info.sessionId || "" })));
    if (nameV === "announcements") runSection(document.getElementById("tr2AnnRoot"), () => import("./TrainerSectionsV2.js?v=r2sz").then((m) => () => m.renderTrainerAnnouncementsSection(document.getElementById("tr2AnnRoot"), { uid, name })));
    if (nameV === "profile") {
      runSection(document.getElementById("tr2ProfileRoot"), () => Promise.all([
        import("./ProfileV2.js?v=r2z"),
        import("./firebase-config.js?v=auth10"),
        import("https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js")
      ]).then(([m, fb, fs]) => () => m.renderProfileV2({
        host: document.getElementById("tr2ProfileRoot"),
        uid, role: "trainer", db: fb.db, email: "",
        fs: { getDoc: fs.getDoc, doc: fs.doc, updateDoc: fs.updateDoc, setDoc: fs.setDoc, deleteDoc: fs.deleteDoc, serverTimestamp: fs.serverTimestamp }
      })));
    }
  };

  document.querySelectorAll(".side nav a[data-view]").forEach((a) => {
    a.onclick = (ev) => {
      ev.preventDefault();
      go(a.getAttribute("href") || ("#" + a.dataset.view));
    };
  });
  const shell = document.querySelector(".portal") || document.body;
  if (!shell.dataset.ghzNav) {
    shell.dataset.ghzNav = "1";
    shell.addEventListener("click", async (ev) => {
      const el = ev.target.closest("[data-nav], [data-back]");
      if (!el || !shell.contains(el)) return;
      ev.preventDefault();
      ev.stopPropagation();
      const hash = el.getAttribute("data-nav") || el.getAttribute("data-back") || "";
      if (!hash) return;
      const leave = window.__ghzTrainerLeave;
      if (typeof leave === "function") {
        const ok = await leave();
        if (ok === false) return;
      }
      go(hash);
    });
  }
  window.addEventListener("hashchange", () => showR(parseHash()));
  window.addEventListener("popstate", () => showR(parseHash()));
  window.addEventListener("ghz-notify-nav", (ev) => {
    const h = ev.detail?.hash || ev.detail?.href;
    if (h) go(String(h).replace(/^\.\//, "").replace(/^.*#/, "#").replace(/^#/, "") || "courses");
  });

  loadTrainerStore(uid);
  import("./TrainerResultBox.js?v=r3st").then((m) => m.bootTrainerResultBoxes({ uid, name, go })).catch(() => {});
  const pack = getTrainerStore();
  try {
    window.__ghzDash = { courseList: pack?.courses || [], assignments: pack?.assignments || [], quizzes: pack?.quizzes || [], announcements: pack?.announcements || [] };
  } catch (_) {}
  showR(parseHash());
  return true;
}

let root;
export function renderTrainerShellError(host, err, retry) {
  if (!host) return;
  if (!root) root = createRoot(host);
  root.render(e(Boundary, { onRetry: retry }, e("p", { className: "tr2-err" }, String(err?.message || err))));
}
