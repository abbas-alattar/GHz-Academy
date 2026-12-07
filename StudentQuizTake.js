import { friendlyError } from "./friendlyError.js?v=r2";
import { createElement as e, useEffect, useRef, useState } from "https://esm.sh/react@18.3.1";
import { createRoot } from "https://esm.sh/react-dom@18.3.1/client";
import { createPortal } from "https://esm.sh/react-dom@18.3.1";
import { db } from "./firebase-config.js?v=auth10";
import { collection, doc, getDocs, query, serverTimestamp, setDoc, where } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";
import { statusBadgeHtml } from "./portal-status.js?v=r2";

function fbErr(er) { return friendlyError(er); }

function clock(sec) {
  if (sec == null) return "—";
  const s = Math.max(0, Number(sec) || 0);
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}

function dueChip(q) {
  const d = String(q?.dueDate ?? "").trim();
  if (!d) return "Due —";
  try {
    const dt = new Date(d.length <= 10 ? d + "T12:00:00" : d);
    if (Number.isNaN(dt.getTime())) return "Due " + d;
    return "Due " + dt.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  } catch { return "Due " + d; }
}

function isTF(qq) {
  const opts = (qq?.options || []).map((x) => String(x).trim().toLowerCase());
  return qq?.type === "mcq" && opts.length === 2 && opts.includes("true") && opts.includes("false");
}

function Icon({ d }) {
  return e("svg", { viewBox: "0 0 24 24", width: 14, height: 14, fill: "none", stroke: "currentColor", strokeWidth: 2 },
    e("path", { d, strokeLinecap: "round", strokeLinejoin: "round" }));
}

function HeaderCard({ quiz, course, qs, limOk, lim, onBack }) {
  const pts = qs.reduce((n, x) => n + (Number(x.points) || 0), 0);
  return e("div", { className: "sq2-head" },
    e("button", { type: "button", className: "sq2-back", onClick: onBack }, "← Quizzes"),
    e("h1", null, quiz.title || "Quiz"),
    e("div", { className: "sq2-course" },
      e("span", null, course?.title || quiz.courseTitle || ""),
      e("span", { dangerouslySetInnerHTML: { __html: statusBadgeHtml(course || {}) } })
    ),
    e("div", { className: "sq2-chips" },
      e("span", { className: "sq2-chip" }, e(Icon, { d: "M12 8v4l3 3M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20z" }), limOk ? lim + " min" : "No limit"),
      e("span", { className: "sq2-chip" }, e(Icon, { d: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" }), qs.length + " questions"),
      e("span", { className: "sq2-chip" }, e(Icon, { d: "M12 8l2 6 6 .5-4.5 4 1.5 6-5-3-5 3 1.5-6L4 14.5 10 14z" }), pts + " pts"),
      e("span", { className: "sq2-chip" }, e(Icon, { d: "M8 7V3m8 4V3M3 11h18M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z" }), dueChip(quiz))
    ),
    quiz.instructions ? e("div", { className: "sq2-inst" }, quiz.instructions) : null
  );
}

function TakeApp({ quiz, course, uid, studentName, onBack, onSubmitted, attemptNo = 1, maxAttempts = 1 }) {
  const [phase, setPhase] = useState("load");
  const [qs, setQs] = useState([]);
  const [err, setErr] = useState("");
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState({});
  const [left, setLeft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [subErr, setSubErr] = useState("");
  const [doneNo, setDoneNo] = useState(0);
  const [timesUp, setTimesUp] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [score, setScore] = useState(null);
  const [warn, setWarn] = useState(null);       // null | "first" | "final"
  const [hidden, setHidden] = useState(false);  // questions hidden while the window is not focused
  const [needFs, setNeedFs] = useState(false);  // asked to return to full screen
  const tick = useRef(null);
  const strikes = useRef(0);
  const startedAt = useRef(0);
  const phaseRef = useRef("load");
  const lsKey = "ghz-qz-" + (quiz?.id || "") + "-" + (uid || "");
  const readLs = () => { try { return JSON.parse(localStorage.getItem(lsKey) || "null"); } catch { return null; } };
  const writeLs = (extra) => { try { localStorage.setItem(lsKey, JSON.stringify({ startedAt: startedAt.current, strikes: strikes.current, answers: answersRef.current, ...(extra || {}) })); } catch {} };
  const clearLs = () => { try { localStorage.removeItem(lsKey); } catch {} };
  const answersRef = useRef({});
  const qsRef = useRef([]);
  answersRef.current = answers;
  qsRef.current = qs;
  phaseRef.current = phase;
  const lim = Number(quiz?.timeLimitMinutes);
  const limOk = Number.isFinite(lim) && lim > 0;

  const loadQs = async () => {
    setPhase("load"); setErr("");
    try {
      if (String(quiz?.status || "") !== "Published") {
        setQs([]); setPhase("unavailable"); return;
      }
      const now = Date.now();
      const sAt = quiz?.startAt?.toDate ? quiz.startAt.toDate().getTime() : (quiz?.startAt ? new Date(quiz.startAt).getTime() : 0);
      const eAt = quiz?.endAt?.toDate ? quiz.endAt.toDate().getTime() : (quiz?.endAt ? new Date(quiz.endAt).getTime() : 0);
      if ((sAt && now < sAt) || (eAt && now > eAt)) { setQs([]); setPhase("unavailable"); return; }
      const snap = await getDocs(query(
        collection(db, "quizQuestions"),
        where("quizId", "==", quiz.id),
        where("courseId", "==", quiz.courseId)
      ));
      const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.order || 0) - (b.order || 0));
      setQs(rows);
      qsRef.current = rows;
      const saved = rows.length ? readLs() : null;
      if (saved && saved.startedAt) {
        // The student closed or reloaded the page during the quiz: that counts as leaving it.
        answersRef.current = saved.answers || {};
        setAnswers(saved.answers || {});
        strikes.current = Number(saved.strikes) || 0;
        startTimer(saved.startedAt);
        setPhase("take");
        setTimeout(() => strike("reopen"), 50);
        return;
      }
      setPhase(rows.length ? "confirm" : "unavailable");
    } catch (er) {
      setErr(fbErr(er));
      setPhase("error");
    }
  };
  useEffect(() => { loadQs(); return () => { if (tick.current) clearInterval(tick.current); }; }, [quiz?.id]);

  const startBtn = useRef(null);
  useEffect(() => {
    if (phase !== "confirm") return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    setTimeout(() => startBtn.current?.focus?.(), 20);
    const onKey = (ev) => { if (ev.key === "Escape") onBack?.(); };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [phase, onBack]);

  const startTimer = (fromMs) => {
    startedAt.current = fromMs;
    const now = Date.now();
    const eAt = quiz?.endAt?.toDate ? quiz.endAt.toDate().getTime() : (quiz?.endAt ? new Date(quiz.endAt).getTime() : 0);
    const untilEnd = eAt ? Math.max(1, Math.floor((eAt - now) / 1000)) : null;
    const tLim = limOk ? Math.max(1, Math.floor((fromMs + lim * 60000 - now) / 1000)) : null;
    const t = tLim != null && untilEnd != null ? Math.min(tLim, untilEnd) : (tLim != null ? tLim : untilEnd);
    setLeft(t); setIdx(0);
    if (tick.current) clearInterval(tick.current);
    if (t != null) {
      tick.current = setInterval(() => {
        setLeft((n) => {
          if (n == null) return n;
          if (n <= 1) {
            clearInterval(tick.current);
            setTimesUp(true);
            submit(true);
            return 0;
          }
          return n - 1;
        });
      }, 1000);
    }
  };
  const goFull = () => { try { const el = document.documentElement; if (!document.fullscreenElement && el.requestFullscreen) el.requestFullscreen().catch(() => {}); } catch {} };
  const begin = () => {
    strikes.current = 0;
    startTimer(Date.now());
    writeLs();
    setPhase("take");
    goFull();
  };

  // One warning: the first time the student leaves the quiz they are warned, the second time it is submitted.
  const strike = (why) => {
    if (phaseRef.current !== "take" && why !== "reopen") return;
    strikes.current += 1;
    writeLs();
    if (strikes.current >= 2) { setWarn("final"); submit(true); }
    else setWarn("first");
  };
  useEffect(() => { if (phase === "take" && startedAt.current) writeLs(); }, [answers, phase]);

  useEffect(() => {
    if (phase !== "take") return;
    document.body.classList.add("sq2-lock");
    let away = false, blurT = null;
    const leave = () => { if (away) return; away = true; setHidden(true); strike("left"); };
    const back = () => { if (blurT) { clearTimeout(blurT); blurT = null; } away = false; setHidden(false); };
    const onVis = () => { if (document.visibilityState === "hidden") leave(); else back(); };
    const onBlur = () => { setHidden(true); blurT = setTimeout(leave, 1200); };   // switched to another app or window
    const onFocus = () => back();
    const onFs = () => setNeedFs(!document.fullscreenElement && !!document.documentElement.requestFullscreen);
    const block = (ev) => ev.preventDefault();
    const onKey = (ev) => {
      const k = String(ev.key || "").toLowerCase();
      const mod = ev.ctrlKey || ev.metaKey;
      if (k === "printscreen" || (ev.metaKey && ev.shiftKey && ["3", "4", "5", "s"].includes(k)) || (mod && ["p", "s", "c", "x", "u"].includes(k))) {
        ev.preventDefault();
        if (k === "printscreen" || (ev.metaKey && ev.shiftKey)) {
          setHidden(true); setTimeout(() => setHidden(false), 1500);
          try { navigator.clipboard?.writeText?.(""); } catch {}
        }
      }
    };
    const onUnload = (ev) => { ev.preventDefault(); ev.returnValue = ""; return ""; };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    document.addEventListener("fullscreenchange", onFs);
    document.addEventListener("contextmenu", block);
    document.addEventListener("copy", block);
    document.addEventListener("cut", block);
    document.addEventListener("dragstart", block);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("keyup", onKey, true);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      if (blurT) clearTimeout(blurT);
      document.body.classList.remove("sq2-lock");
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("fullscreenchange", onFs);
      document.removeEventListener("contextmenu", block);
      document.removeEventListener("copy", block);
      document.removeEventListener("cut", block);
      document.removeEventListener("dragstart", block);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKey, true);
      window.removeEventListener("beforeunload", onUnload);
      try { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch {}
    };
  }, [phase]);

  const answeredN = () => qs.filter((x) => answers[x.id] != null && answers[x.id] !== "").length;
  const missingList = () => qsRef.current.filter((x) => answersRef.current[x.id] == null || answersRef.current[x.id] === "");

  const gradeAuto = (list, ans) => {
    let earned = 0, max = 0, auto = true;
    list.forEach((q) => {
      const pts = Number(q.points) || 0;
      max += pts;
      if (q.type !== "mcq" || q.correctIndex == null) { auto = false; return; }
      if (String(ans[q.id]) === String(q.correctIndex)) earned += pts;
    });
    if (!auto || !list.length) return null;
    return { e: earned, m: max, pct: max ? Math.round(earned / max * 100) : 0 };
  };

  const submit = async (auto) => {
    if (busy) return;
    const list = qsRef.current;
    const ans = answersRef.current;
    const missing = list.filter((x) => ans[x.id] == null || ans[x.id] === "");
    if (!auto && missing.length) { setConfirm(true); return; }
    setBusy(true); setSubErr(""); setConfirm(false);
    try {
      // Count the attempts really saved (the page's list can be out of date) and use the next free number.
      let nextNo = attemptNo;
      try {
        const mine = await getDocs(query(collection(db, "quizAttempts"), where("uid", "==", uid), where("quizId", "==", quiz.id)));
        nextNo = mine.size + 1;
      } catch (_) {}
      if (nextNo > Math.max(1, maxAttempts)) { setBusy(false); setSubErr(maxAttempts > 1 ? "You have used all " + maxAttempts + " attempts for this quiz." : "You have already submitted this quiz."); return; }
      const id = nextNo > 1 ? quiz.id + "_" + uid + "_" + nextNo : quiz.id + "_" + uid;
      await setDoc(doc(db, "quizAttempts", id), {
        ...(nextNo > 1 ? { attemptNo: nextNo } : {}),
        quizId: quiz.id,
        courseId: quiz.courseId,
        uid,
        studentName: studentName || "",
        answers: ans,
        status: "submitted",
        submittedAt: serverTimestamp()
      });
      import("./student-dash-data.js?v=stu11-r3z").then((m) => m.addQuizAttemptLocal?.({ id, quizId: quiz.id, courseId: quiz.courseId, uid, status: "submitted", attemptNo: nextNo, submittedAt: { toMillis: () => Date.now(), seconds: Math.floor(Date.now() / 1000) } })).catch(() => {});
      import("./notify.js?v=r4").then((m) => m.notifyQuizSubmitted({ attemptId: id, courseId: quiz.courseId, quizTitle: quiz.title, studentName: studentName || "" })).catch(() => {});
      if (tick.current) clearInterval(tick.current);
      clearLs();
      setScore(gradeAuto(list, ans));
      setDoneNo(nextNo);
      setPhase("done");
      onSubmitted?.();
    } catch (er) {
      setSubErr(fbErr(er));
    }
    setBusy(false);
  };

  if (phase === "load") {
    return e("div", { className: "sq2" }, e("div", { className: "sq2-head", style: { minHeight: 120 } }));
  }
  if (phase === "error") {
    return e("div", { className: "sq2 sq2-fail" },
      e("button", { type: "button", className: "sq2-back", onClick: onBack }, "← Quizzes"),
      e("p", { className: "banner" }, err),
      e("button", { type: "button", className: "sq2-btn pri", onClick: loadQs }, "Try again"));
  }
  if (phase === "unavailable") {
    return e("div", { className: "sq2" },
      e("button", { type: "button", className: "sq2-back", onClick: onBack }, "← Quizzes"),
      e("div", { className: "sq2-head" }, e("p", null, "This quiz is not available yet")));
  }
  if (phase === "confirm") {
    const pts = qs.reduce((n, x) => n + (Number(x.points) || 0), 0);
    const svg = (d) => e("svg", { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" }, e("path", { d }));
    const modal = createPortal(
      e("div", { className: "sq2-veil", role: "dialog", "aria-modal": "true", "aria-labelledby": "sq2Ready" },
        e("div", { className: "sq2-modal" },
          e("div", { className: "sq2-play", "aria-hidden": true }, svg("M8 5v14l11-7z")),
          e("h2", { id: "sq2Ready" }, "Ready to start?"),
          e("p", { className: "sq2-modtitle" }, quiz.title || "Quiz"),
          e("div", { className: "sq2-chips", style: { justifyContent: "center", marginBottom: 12 } },
            e("span", { className: "sq2-chip" }, limOk ? lim + " min" : "No limit"),
            e("span", { className: "sq2-chip" }, qs.length + " questions"),
            e("span", { className: "sq2-chip" }, pts + " pts")
          ),
          e("p", null, limOk
            ? ("You have " + lim + " minutes. The timer starts now and cannot be paused.")
            : "There is no time limit. Once you start, you can submit when you are ready."),
          e("ul", { className: "sq2-rules" },
            e("li", null, e("span", { className: "sq2-ruleico" }, svg("M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z")), maxAttempts > 1 ? " Attempt " + attemptNo + " of " + maxAttempts + " · your highest score counts" : " One attempt only"),
            e("li", null, e("span", { className: "sq2-ruleico" }, svg("M12 8v4l3 3M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20z")), " Auto-submit when time ends"),
            e("li", null, e("span", { className: "sq2-ruleico" }, svg("M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2zM17 21v-8H7v8M7 3v5h8")), " Answers are saved as you go"),
            e("li", { className: "sq2-rule-warn" }, e("span", { className: "sq2-ruleico" }, svg("M12 9v4M12 17h.01M10.3 4.9L2.5 19h19L13.7 4.9a2 2 0 00-3.4 0z")), " Stay on this page: leaving it (another tab, another app, or closing the browser) is allowed once with a warning. The second time, your quiz is submitted automatically."),
            e("li", null, e("span", { className: "sq2-ruleico" }, svg("M3 7V5a2 2 0 012-2h2M17 3h2a2 2 0 012 2v2M21 17v2a2 2 0 01-2 2h-2M7 21H5a2 2 0 01-2-2v-2")), " The quiz opens in full screen. Copying, printing and screenshots are not allowed.")
          ),
          e("div", { className: "sq2-modal-acts" },
            e("button", { type: "button", className: "sq2-btn ghost", onClick: onBack }, "Cancel"),
            e("button", { type: "button", className: "sq2-btn pri sq2-start", ref: startBtn, onClick: begin }, svg("M8 5v14l11-7z"), " Start quiz")
          )
        )
      ),
      document.body
    );
    return e("div", { className: "sq2" }, e(HeaderCard, { quiz, course, qs, limOk, lim, onBack }), modal);
  }
  if (phase === "done") {
    return e("div", { className: "sq2" },
      e("div", { className: "sq2-done" },
        e("div", { className: "sq2-ok" }, "✓"),
        e("h2", null, "Quiz submitted"),
        e("p", { className: "sq2-done-sub" }, "Well done, " + (String(studentName || "").split(" ")[0] || "your answers are saved") + (studentName ? ". Your answers are saved." : ".")),
        score
          ? e("div", { className: "sq2-done-score" }, e("b", null, score.e + " / " + score.m), e("span", null, score.pct + "%"))
          : e("p", { className: "sq2-done-note" }, "Your score will appear in Quizzes and Grades as soon as it is marked."),
        e("div", { className: "sq2-done-chips" },
          e("span", null, "Attempt " + (doneNo || attemptNo) + " of " + Math.max(1, maxAttempts)),
          maxAttempts > 1 ? e("span", null, Math.max(0, maxAttempts - (doneNo || attemptNo)) + " attempt" + (Math.max(0, maxAttempts - (doneNo || attemptNo)) === 1 ? "" : "s") + " left") : null,
          maxAttempts > 1 ? e("span", { className: "hl" }, "Your highest score counts") : null),
        e("div", { className: "sq2-done-acts" },
          e("button", { className: "sq2-btn", type: "button", onClick: onBack }, "Back to quizzes"),
          maxAttempts > (doneNo || attemptNo) ? e("button", { className: "sq2-btn pri", type: "button", onClick: () => { try { const h = "#quiz/" + quiz.id + "/take"; if (location.hash === h) window.__openStudentQuizTake?.(quiz.id); else location.hash = h; } catch (_) {} } }, "Try again") : null)
      )
    );
  }

  const qq = qs[idx] || qs[0];
  const nAns = answeredN();
  const tone = left == null ? "" : left <= 30 ? " red" : left <= 120 ? " amber" : "";
  const curAns = qq ? answers[qq.id] : null;
  const tf = qq && isTF(qq);
  const textLen = typeof curAns === "string" ? curAns.length : 0;
  const missing = missingList();

  const mark = [studentName || "", new Date().toLocaleDateString("en-GB")].filter(Boolean).join(" · ");
  return e("div", { className: "sq2 sq2-exam" + (hidden ? " sq2-hide" : ""), onCopy: (ev) => ev.preventDefault() },
    e("div", { className: "sq2-wm", "aria-hidden": true }, Array.from({ length: 24 }, (_, i) => e("span", { key: i }, mark))),
    e("div", { className: "sq2-bar" },
      e("div", { className: "sq2-bar-row" },
        e("h2", null, quiz.title || "Quiz"),
        e("span", { className: "sq2-timer" + tone }, clock(left))
      ),
      e("div", { className: "sq2-prog" },
        e("span", null, nAns + " of " + qs.length + " answered"),
        e("div", { className: "sq2-pbar" }, e("i", { style: { width: (qs.length ? Math.round(nAns / qs.length * 100) : 0) + "%" } }))
      )
    ),
    qq ? e("article", { className: "sq2-q" },
      e("div", { className: "sq2-qtop" },
        e("span", { className: "sq2-badge" }, String(idx + 1)),
        e("span", { className: "sq2-pts" }, (Number(qq.points) || 0) + " pts")
      ),
      e("p", null, qq.text || ""),
      tf
        ? e("div", { className: "sq2-tf" }, (qq.options || []).map((o, oi) =>
            e("button", { key: oi, type: "button", className: String(curAns) === String(oi) ? "sel" : "", onClick: () => setAnswers({ ...answers, [qq.id]: oi }) }, o)))
        : qq.type === "mcq"
          ? (qq.options || []).map((o, oi) => e("button", { key: oi, type: "button", className: "sq2-opt" + (String(curAns) === String(oi) ? " sel" : ""), onClick: () => setAnswers({ ...answers, [qq.id]: oi }) },
            e("span", { className: "sq2-radio" }), e("span", null, o)))
          : e("div", null,
              e("textarea", { className: "sq2-ta", value: curAns || "", maxLength: 4000, onChange: (ev) => setAnswers({ ...answers, [qq.id]: ev.target.value }) }),
              e("div", { className: "sq2-count" }, textLen + " / 4000")
            )
    ) : null,
    e("div", { className: "sq2-dots" }, qs.map((x, i) => e("button", {
      key: x.id, type: "button", "aria-label": "Question " + (i + 1),
      className: "sq2-dot" + (answers[x.id] != null && answers[x.id] !== "" ? " on" : "") + (i === idx ? " cur" : ""),
      onClick: () => setIdx(i)
    }))),
    subErr ? e("p", { className: "banner" }, subErr) : null,
    e("div", { className: "sq2-nav" },
      e("button", { type: "button", className: "sq2-btn ghost", disabled: idx <= 0, onClick: () => setIdx(Math.max(0, idx - 1)) }, "Previous"),
      idx < qs.length - 1
        ? e("button", { type: "button", className: "sq2-btn pri", onClick: () => setIdx(Math.min(qs.length - 1, idx + 1)) }, "Next")
        : e("button", { type: "button", className: "sq2-btn pri", disabled: busy, onClick: () => submit(false) }, busy ? "Submitting…" : "Submit quiz")
    ),
    timesUp ? createPortal(e("div", { className: "sq2-over" }, "Time's up, submitting your answers…"), document.body) : null,
    hidden && !warn ? createPortal(e("div", { className: "sq2-shield" }, e("div", null, e("b", null, "Quiz hidden"), e("p", null, "Come back to this page to continue."))), document.body) : null,
    warn === "first" ? createPortal(e("div", { className: "sq2-confirm sq2-warnbox", role: "alertdialog", "aria-modal": "true" },
      e("div", { className: "box" },
        e("div", { className: "sq2-warnico" }, "⚠️"),
        e("h3", null, "You left the quiz"),
        e("p", null, "Leaving this page is allowed only once. If you leave again (another tab, another app, or closing the browser), your quiz will be submitted automatically with your current answers."),
        e("div", { className: "sq2-modal-acts", style: { marginTop: 16 } },
          e("button", { type: "button", className: "sq2-btn pri", onClick: () => { setWarn(null); setHidden(false); goFull(); } }, "Continue the quiz"))
      )), document.body) : null,
    warn === "final" && phase !== "done" ? createPortal(e("div", { className: "sq2-over" }, e("div", { style: { textAlign: "center", padding: 20 } },
      e("p", null, subErr ? "Your answers could not be sent yet." : "You left the quiz a second time. Submitting your answers…"),
      subErr ? e("button", { type: "button", className: "sq2-btn pri", style: { marginTop: 12 }, onClick: () => submit(true) }, "Try again") : null)), document.body) : null,
    needFs && !warn && !hidden ? createPortal(e("div", { className: "sq2-confirm" },
      e("div", { className: "box" },
        e("h3", null, "Full screen required"),
        e("p", null, "Please return to full screen to continue the quiz."),
        e("div", { className: "sq2-modal-acts", style: { marginTop: 16 } },
          e("button", { type: "button", className: "sq2-btn pri", onClick: () => { setNeedFs(false); goFull(); } }, "Return to full screen"))
      )), document.body) : null,
    confirm ? createPortal(e("div", { className: "sq2-confirm" },
      e("div", { className: "box" },
        e("p", null, "You have " + missing.length + " unanswered question" + (missing.length === 1 ? "" : "s")),
        e("p", { style: { color: "#64748b", fontSize: ".9rem" } }, "Unanswered: " + missing.map((x) => qs.indexOf(x) + 1).join(", ")),
        e("div", { className: "sq2-modal-acts", style: { marginTop: 16 } },
          e("button", { type: "button", className: "sq2-btn ghost", onClick: () => setConfirm(false) }, "Review"),
          e("button", { type: "button", className: "sq2-btn pri", onClick: () => submit(true) }, "Submit anyway")
        )
      )
    ), document.body) : null
  );
}

let root, rootHost;
export function renderStudentQuizTake(host, opts = {}) {
  if (!host) return false;
  try {
    // The page writes a loading skeleton into the host before each quiz, which breaks a React root
    // that is still attached. Start a fresh root every time a quiz (or a retake) opens.
    if (root) { try { root.unmount(); } catch (_) {} root = null; }
    host.innerHTML = "";
    root = createRoot(host); rootHost = host;
    root.render(e(TakeApp, { ...(opts || {}), key: (opts?.quiz?.id || "") + "#" + (opts?.attemptNo || 1) }));
    return true;
  } catch (er) {
    host.innerHTML = `<p class="banner">${friendlyError(er)}</p><button class="btn btn-sm" type="button" id="sqtRetry">Retry</button>`;
    host.querySelector("#sqtRetry")?.addEventListener("click", () => renderStudentQuizTake(host, opts));
    return false;
  }
}
export function unmountStudentQuizTake() {
  try { root?.unmount?.(); } catch {}
  root = null;
}
