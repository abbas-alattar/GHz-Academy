// Grades submitted quiz attempts automatically when every question is multiple choice / true-false.
// Runs in the trainer portal (trainers may write scores). The highest graded attempt is what counts.
import { db } from "./firebase-config.js?v=auth10";
import { doc, getDoc, updateDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";
import { isCourseLocked } from "./course-lock.js";

const done = new Set();
export async function autoGradeQuizAttempts(pack, uid) {
  if (!pack || !uid) return false;
  const atts = (pack.quizAttempts || []).filter((a) => a && a.status === "submitted" && !done.has(a.id));
  if (!atts.length) return false;
  const byQuiz = {};
  atts.forEach((a) => { (byQuiz[a.quizId] = byQuiz[a.quizId] || []).push(a); });
  let changed = false;
  for (const qid of Object.keys(byQuiz)) {
    const list = byQuiz[qid];
    list.forEach((a) => done.add(a.id));
    const qz = (pack.quizzes || []).find((x) => x.id === qid);
    const course = (pack.courses || []).find((c) => c.id === qz?.courseId);
    const qs = (pack.quizQuestions || []).filter((x) => x.quizId === qid);
    if (!qz || !qs.length || isCourseLocked(course) || !qs.every((x) => x.type === "mcq")) continue;
    let key = {};
    try { const kd = await getDoc(doc(db, "quizKeys", qid)); key = kd.exists() ? (kd.data().answers || {}) : {}; } catch (_) { continue; }
    if (!qs.every((x) => key[x.id] != null)) continue;
    const maxScore = qs.reduce((n, x) => n + Number(x.points || 0), 0);
    for (const a of list) {
      const questionScores = {};
      qs.forEach((x) => { questionScores[x.id] = Number((a.answers || {})[x.id]) === Number(key[x.id]) ? Number(x.points || 0) : 0; });
      const score = Object.values(questionScores).reduce((n, v) => n + v, 0);
      try {
        await updateDoc(doc(db, "quizAttempts", a.id), { questionScores, score, maxScore, status: "graded", gradedBy: uid, gradedAt: serverTimestamp() });
        import("./notify.js?v=r2").then((m) => m.notifyQuizGraded({ attemptId: a.id, studentUid: a.uid, quizId: qid, quizTitle: qz.title, courseId: qz.courseId, courseTitle: course?.title || "", score, maxPoints: maxScore })).catch(() => {});
        changed = true;
      } catch (_) {}
    }
  }
  return changed;
}
