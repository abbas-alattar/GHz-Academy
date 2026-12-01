// Quiz attempts helper: a student may have several attempts on one quiz.
// The attempt that counts is the highest graded score; if nothing is graded yet, the latest attempt.
function ms(v) { return v?.toMillis ? v.toMillis() : v?.seconds ? v.seconds * 1000 : (v ? new Date(v).getTime() || 0 : 0); }
function pct(a) {
  const m = Number(a?.maxScore), s = Number(a?.score);
  return Number.isFinite(m) && m > 0 && Number.isFinite(s) ? s / m : -1;
}
function isScored(a) { return a && (a.status === "graded" || a.status === "partial"); }
export function attemptNo(a) { return Number(a?.attemptNo) || 1; }
export function maxAttemptsOf(q) { const n = Math.floor(Number(q?.maxAttempts)); return Number.isFinite(n) && n >= 1 ? Math.min(n, 10) : 1; }
export function pickBest(list) {
  const arr = (list || []).filter(Boolean);
  if (!arr.length) return null;
  const scored = arr.filter((a) => a.status === "graded");
  const pool = scored.length ? scored : arr.filter(isScored).length ? arr.filter(isScored) : arr;
  return pool.slice().sort((x, y) => (pct(y) - pct(x)) || (ms(y.submittedAt) - ms(x.submittedAt)) || (attemptNo(y) - attemptNo(x)))[0];
}
export function attemptsFor(atts, uid, quizId) {
  return (atts || []).filter((x) => x && x.quizId === quizId && (uid == null || x.uid === uid)).sort((a, b) => attemptNo(a) - attemptNo(b));
}
export function bestAttempt(atts, uid, quizId) { return pickBest(attemptsFor(atts, uid, quizId)); }
// One attempt per (student, quiz): the best one, with __n = how many attempts the student made.
export function collapseBest(atts) {
  const by = new Map();
  (atts || []).forEach((a) => { if (!a) return; const k = (a.uid || "") + "|" + (a.quizId || ""); if (!by.has(k)) by.set(k, []); by.get(k).push(a); });
  const out = [];
  by.forEach((list) => { const b = pickBest(list); if (b) out.push(Object.assign(Object.create(null), b, { __n: list.length })); });
  return out;
}
export function nextAttemptId(quizId, uid, n) { return n <= 1 ? quizId + "_" + uid : quizId + "_" + uid + "_" + n; }
