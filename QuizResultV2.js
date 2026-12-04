const esc = (s) => String(s ?? "").replace(/&/g,"&"+"amp;").replace(/</g,"&"+"lt;").replace(/"/g,"&"+"quot;");

function dueMs(q) {
  const d = String(q?.dueDate ?? "").trim();
  if (!d) return 0;
  const n = Date.parse(d.length <= 10 ? d + "T12:00:00" : d);
  return Number.isFinite(n) ? n : 0;
}

function itemKind(q, att) {
  const st = String(att?.status ?? "");
  if (st === "graded") return "graded";
  if (st === "partial") return "partial";
  if (att) return "submitted";
  const due = dueMs(q);
  const now = Date.now();
  if (due && due < now) return "missed";
  if (due && due - now <= 3 * 86400000) return "soon";
  return "take";
}

function kindLabel(k) {
  if (k === "graded") return "Graded";
  if (k === "partial") return "Partially graded";
  if (k === "submitted") return "Submitted";
  if (k === "missed") return "Missed";
  if (k === "soon") return "Due soon";
  return "Not started";
}

function toMs(v) {
  if (!v) return 0;
  if (typeof v.toMillis === "function") return v.toMillis();
  if (typeof v.toDate === "function") return v.toDate().getTime();
  if (typeof v.seconds === "number") return v.seconds * 1000;
  const n = Date.parse(String(v)); return Number.isFinite(n) ? n : 0;
}
function fmtWhen(v) {
  const ms = toMs(v); if (!ms) return "";
  const d = new Date(ms);
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) + " · " + d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}
function fmtDue(q) {
  const ms = toMs(q?.endAt) || (q?.dueDate ? Date.parse(String(q.dueDate).slice(0, 10) + "T23:59:00") : 0);
  return ms ? fmtWhen(ms) : "";
}

export function closeQuizResultV2() {
  try { document.removeEventListener("keydown", window.__qr2esc); } catch {}
  const el = document.getElementById("qr2Root");
  if (el) el.innerHTML = "";
}

export function renderQuizResultV2(opts) {
  const host = opts?.host;
  if (!host) return false;
  try {
    if (host.parentElement !== document.body) document.body.appendChild(host);
    const q = opts.quiz || {};
    const att = opts.attempt || null;
    const course = opts.course || {};
    const k = itemKind(q, att);
    const lim = Number(q?.timeLimitMinutes);
    const graded = String(att?.status ?? "") === "graded";
    const e = Number(att?.score);
    const m = Number(att?.maxScore);
    const sc = graded && Number.isFinite(e) && Number.isFinite(m) && m > 0 ? { e, m, pct: Math.round((e / m) * 100) } : null;
    const fb = typeof att?.feedback === "string" ? att.feedback : "";
    const list = (Array.isArray(opts.attempts) && opts.attempts.length ? opts.attempts : (att ? [att] : [])).slice().sort((x, y) => (Number(x.attemptNo) || 1) - (Number(y.attemptNo) || 1));
    const maxA = Math.max(1, Math.min(10, Math.floor(Number(q?.maxAttempts) || 1)));
    const nowMs = Date.now();
    const openNow = String(q?.status || "") === "Published" && !(toMs(q?.startAt) && nowMs < toMs(q.startAt)) && !((toMs(q?.endAt) || 0) && nowMs > toMs(q.endAt));
    const canRetake = openNow && list.length < maxA && !opts.readonly;
    const cls = k === "soon" ? "soon" : k === "missed" ? "miss" : k === "submitted" ? "sub" : k === "partial" ? "part" : k === "graded" ? "grad" : "take";

    host.innerHTML = `<div class="qr2-scrim" data-qr2-close></div>
      <aside class="qr2-draw" role="dialog" aria-modal="true">
        <div class="qr2-top">
          <div>
            <h2>${esc(q?.title || "Quiz")}</h2>
            <span class="qr2-chip">${esc(course?.title || q?.courseTitle || "Course")}</span>
            <span class="qr2-st ${cls}">${esc(kindLabel(k))}</span>
          </div>
          <button class="qr2-x" type="button" data-qr2-close aria-label="Close">×</button>
        </div>
        <div class="qr2-body">
          <div class="qr2-info">
            ${fmtDue(q) ? `<span>Closes ${esc(fmtDue(q))}</span>` : ""}
            ${Number.isFinite(lim) && lim > 0 ? `<span>Time limit ${esc(lim)} min</span>` : ""}
            ${maxA > 1 ? `<span>${esc(list.length)} of ${esc(maxA)} attempts used</span>` : ""}
          </div>
          ${sc ? `<div class="qr2-best"><small>${maxA > 1 ? "Your best score" : "Your score"}</small><p class="qr2-score">${esc(sc.e)} / ${esc(sc.m)} <em>${esc(sc.pct)}%</em></p>
            <div class="qz2-bar" style="height:10px;max-width:320px"><i style="width:${Math.max(0,Math.min(100,sc.pct))}%"></i></div></div>` : `<p class="qr2-wait">Your answers are saved. Your score will appear here as soon as it is marked.</p>`}
          ${fb ? `<blockquote class="qr2-quote">${esc(fb)}</blockquote>` : ""}
          ${list.length ? `<h3 class="qr2-h">Your attempts</h3><ul class="qr2-atts">${list.map((a) => {
            const g = String(a.status) === "graded" && Number(a.maxScore) > 0;
            const isBest = att && a.id === att.id && g && list.length > 1;
            return `<li class="${isBest ? "best" : ""}"><b>Attempt ${esc(Number(a.attemptNo) || 1)}</b><span>${esc(fmtWhen(a.submittedAt) || "—")}</span><strong>${g ? esc(a.score) + " / " + esc(a.maxScore) : "Being marked"}</strong>${isBest ? `<em>Counts</em>` : ""}</li>`;
          }).join("")}</ul>` : ""}
        </div>
        <div class="qr2-foot">${canRetake ? `<a class="btn" href="#quiz/${esc(q.id)}/take" data-qr2-close>Try again · attempt ${esc(list.length + 1)} of ${esc(maxA)}</a>` : ""}<button class="btn btn-ghost" type="button" data-qr2-close>Close</button></div>
      </aside>`;
    const close = () => { closeQuizResultV2(); opts.onClose?.(); };
    host.onclick = (ev) => { if (ev.target?.closest?.("[data-qr2-close]")) close(); };
    window.__qr2esc = (ev) => { if (ev.key === "Escape") close(); };
    document.addEventListener("keydown", window.__qr2esc);
    return true;
  } catch (e) {
    const code = (e?.code || "error") + ": " + (e?.message || e);
    host.innerHTML = `<div class="qr2-fail"><p>Could not open result (${esc(code)})</p><button class="btn btn-sm" type="button" data-qr2-close>Close</button></div>`;
    host.onclick = (ev) => { if (ev.target?.closest?.("[data-qr2-close]")) closeQuizResultV2(); };
    return false;
  }
}
