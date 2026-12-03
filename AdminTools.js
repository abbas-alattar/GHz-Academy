/** Admin productivity tools: Today inbox, payment review panel, student profile,
 *  global search index, activity log and CSV export. Plain JS, loaded by admin.html. */
import { db } from "./firebase-config.js?v=auth10";
import { collection, getDocs } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";
import { ask } from "./dialogs.js?v=r2";

const COLS = ["users", "courses", "registrations", "enrollments", "certificates", "inquiries", "sessions", "gradeScores", "attendance", "assignments", "quizzes", "submissions", "quizAttempts", "announcements", "courseMaterials"];
let cache = null, cacheAt = 0, inflight = null;

export function invalidate() { cache = null; cacheAt = 0; }
export async function getData(force) {
  if (!force && cache && Date.now() - cacheAt < 30000) return cache;
  if (inflight) return inflight;
  inflight = (async () => {
    const parts = await Promise.allSettled(COLS.map((c) => getDocs(collection(db, c))));
    const out = {};
    COLS.forEach((c, i) => { out[c] = parts[i].status === "fulfilled" ? parts[i].value.docs.map((d) => ({ id: d.id, ...d.data() })) : []; });
    cache = out; cacheAt = Date.now(); inflight = null;
    return out;
  })();
  try { return await inflight; } finally { inflight = null; }
}

/* ---------- helpers ---------- */
export const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export function tsMs(v) { try { if (!v) return 0; if (v.toMillis) return v.toMillis(); if (v.toDate) return v.toDate().getTime(); if (typeof v.seconds === "number") return v.seconds * 1000; const t = new Date(v).getTime(); return isNaN(t) ? 0 : t; } catch { return 0; } }
function ymdMs(s) { const m = String(s || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? new Date(+m[1], +m[2] - 1, +m[3]).getTime() : (tsMs(s) || NaN); }
export function ago(ms) {
  if (!ms) return "";
  const s = Math.max(0, Date.now() - ms);
  if (s < 60000) return "just now";
  if (s < 3600000) return Math.round(s / 60000) + " min ago";
  if (s < 86400000) return Math.round(s / 3600000) + " h ago";
  const d = Math.round(s / 86400000);
  return d === 1 ? "yesterday" : d + " days ago";
}
export function fmtDay(ms) { return ms ? new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—"; }
function fmtDayTime(ms) { return ms ? new Date(ms).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—"; }
const initials = (n) => String(n || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
const avBg = (n) => { let h = 0; String(n || "").split("").forEach((c) => { h = (h * 17 + c.charCodeAt(0)) % 360; }); return `linear-gradient(135deg,hsl(${h},62%,42%),hsl(${(h + 40) % 360},70%,56%))`; };
const money = (a, cur) => { const n = Number(a); return Number.isFinite(n) && n > 0 ? n.toLocaleString("en-US") + " " + (cur || "USD") : "Free"; };
const digits = (p) => String(p || "").replace(/[^\d]/g, "");
export function unpackPay(r) {
  const raw = String(r?.paymentRef || "").trim();
  let conf = raw, ghz = String(r?.paymentReference || "").trim(), sender = String(r?.paymentSender || "").trim(), note = String(r?.paymentNote || "").trim(), at = "";
  if (raw.startsWith("{")) { try { const o = JSON.parse(raw); conf = String(o.conf || ""); ghz = String(o.ghz || ghz); sender = String(o.sender || sender); note = String(o.note || note); at = String(o.at || ""); } catch (_) {} }
  return { conf, ghz, sender, note, at };
}
const paySentMs = (r) => tsMs(r.paymentSubmittedAt) || tsMs(unpackPay(r).at) || tsMs(r.paymentDate);
const submittedMs = (r) => tsMs(r.paymentSubmittedAt) || tsMs(unpackPay(r).at) || tsMs(r.paymentDate) || tsMs(r.createdAt);
const userName = (u) => u?.name || u?.fullName || u?.displayName || u?.email || "Student";
const STATUS = {
  payment_submitted: ["Needs review", "warn"], pending_payment: ["Awaiting payment", "mute"], enrolled: ["Confirmed", "ok"], confirmed: ["Confirmed", "ok"],
  rejected: ["Rejected", "bad"], cancelled: ["Cancelled", "bad"], expired: ["Expired", "mute"], refunded: ["Refunded", "mute"]
};
const pill = (st) => { const [t, k] = STATUS[st] || [st || "—", "mute"]; return `<span class="at-pill ${k}">${esc(t)}</span>`; };
const I = {
  x: '<path d="M6 6l12 12M18 6L6 18"/>', check: '<path d="M5 13l4 4L19 7"/>', card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>',
  chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', award: '<circle cx="12" cy="8" r="6"/><path d="M8.5 13.5L7 22l5-2 5 2-1.5-8.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', flag: '<path d="M4 22V4h12l-2 4 2 4H4"/>', mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>', book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/>',
  wa: '<path d="M3 21l1.6-4.7A8.5 8.5 0 1 1 8 19.6z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1.5-1.5-2-1-1 1c-1-.5-2-1.5-2.5-2.5l1-1-1-2z"/>',
  warn: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/>', grade: '<path d="M4 19h16"/><path d="M8 17V7h8v10"/>', ext: '<path d="M14 4h6v6M20 4l-9 9M19 14v6H4V5h6"/>',
  dl: '<path d="M12 4v11M7 10l5 5 5-5M4 20h16"/>', list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>'
};
const ico = (k, s = 18) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[k] || ""}</svg>`;
const changed = () => { try { window.dispatchEvent(new CustomEvent("ghz-admin-changed")); } catch (_) {} };
const toast = (m, k) => { try { window.__ghzRegActions?.toast(m, k); } catch (_) {} };

/* ---------- navigation ---------- */
export const go = (name) => { try { window.__ghzShowView?.(name); } catch (_) {} };
export const goCourse = (id, tab) => {
  if (tab) try { sessionStorage.setItem("ghz-courses-tab", tab); } catch (_) {}
  go("courses");
  try { window.dispatchEvent(new CustomEvent("ghz-highlight-course", { detail: { id: id || "" } })); } catch (_) {}
};
const goCourseContent = (id) => { location.hash = "#course/" + encodeURIComponent(id); };
const goCerts = (courseId, q) => { go("certificates"); try { window.dispatchEvent(new CustomEvent("ghz-open-cert", { detail: { courseId: courseId || "", q: q || "" } })); } catch (_) {} };
const goRegs = (q, courseId) => { go("regs"); try { window.dispatchEvent(new CustomEvent("ghz-filter-regs", { detail: { q: q || "", courseId: courseId || "" } })); } catch (_) {} };

/* ---------- drawer shell ---------- */
function drawer(cls, onClose) {
  document.querySelectorAll(".at-drawer").forEach((d) => d.__close?.());
  const wrap = document.createElement("div");
  wrap.className = "at-drawer " + cls;
  wrap.innerHTML = `<div class="at-scrim"></div><aside class="at-panel" role="dialog" aria-modal="true"></aside>`;
  document.body.appendChild(wrap);
  const prevFocus = document.activeElement;
  const close = () => {
    wrap.classList.remove("on");
    document.removeEventListener("keydown", wrap.__key, true);
    setTimeout(() => wrap.remove(), 220);
    try { prevFocus?.focus?.(); } catch (_) {}
    onClose?.();
  };
  wrap.__close = close;
  wrap.querySelector(".at-scrim").addEventListener("click", close);
  requestAnimationFrame(() => wrap.classList.add("on"));
  return { wrap, panel: wrap.querySelector(".at-panel"), close };
}
const typing = (e) => !!(e.target && e.target.closest && e.target.closest("input, textarea, select, [contenteditable=true]"));

/* =========================================================
   1. Payment review panel
   ========================================================= */
import { REJECT_REASONS } from "./reg-reasons.js";
const REASONS = REJECT_REASONS.filter((x) => x.message);
export async function openReview(startId) {
  const { panel, wrap, close } = drawer("at-review");
  panel.innerHTML = `<div class="at-load"><span></span><span></span><span></span></div>`;
  let data = await getData(true);
  const byUid = (uid) => data.users.find((u) => u.id === uid || u.uid === uid);
  const courseOf = (id) => data.courses.find((c) => c.id === id) || {};
  let queue = data.registrations.filter((r) => r.status === "payment_submitted").sort((a, b) => submittedMs(a) - submittedMs(b));
  let i = 0;
  if (startId) {
    const k = queue.findIndex((r) => r.id === startId);
    if (k >= 0) i = k;
    else { const one = data.registrations.find((r) => r.id === startId); if (one) { queue = [one, ...queue]; i = 0; } }
  }
  let done = 0, busy = false, rejecting = false;

  const checks = (r) => {
    const out = [];
    const p = unpackPay(r), c = courseOf(r.courseId);
    const price = Number(c.price), amt = Number(r.amount);
    if (Number.isFinite(price) && Number.isFinite(amt) && price !== amt) out.push(["warn", "Amount " + money(amt, r.currency) + " differs from the course price " + money(price, c.currency)]);
    if (p.sender && r.studentName && !p.sender.toLowerCase().split(/\s+/).some((w) => w.length > 2 && r.studentName.toLowerCase().includes(w))) out.push(["info", "Sent by “" + p.sender + "”, not the student’s name"]);
    if (!p.conf && !p.ghz) out.push(["warn", "No transfer code or confirmation number given"]);
    const other = data.registrations.filter((x) => x.id !== r.id && x.uid === r.uid && x.courseId === r.courseId && (x.status === "enrolled" || x.status === "confirmed"));
    if (other.length) out.push(["warn", "This student is already enrolled in this course"]);
    if (p.ghz) {
      const dup = data.registrations.filter((x) => x.id !== r.id && unpackPay(x).ghz === p.ghz);
      if (dup.length) out.push(["warn", "Transfer code " + p.ghz + " was also used by " + dup.map((x) => x.studentName || "another registration").join(", ")]);
    }
    return out;
  };
  const row = (k, v, mono) => v ? `<div class="at-kv"><span>${esc(k)}</span><b class="${mono ? "mono" : ""}">${esc(v)}${mono ? ` <button type="button" class="at-copy" data-copy="${esc(v)}" aria-label="Copy">${ico("copy", 14)}</button>` : ""}</b></div>` : "";

  const paint = () => {
    const pending = queue.filter((r) => r.status === "payment_submitted");
    const r = queue[i];
    if (!r) {
      panel.innerHTML = `<header class="at-h"><div><small>Payment review</small><h2>All caught up</h2></div><button type="button" class="at-x" data-act="close" aria-label="Close">${ico("x")}</button></header>
        <div class="at-empty"><span class="at-ok-big">${ico("check", 30)}</span><h3>${done ? done + " payment" + (done === 1 ? "" : "s") + " handled" : "No payments waiting"}</h3><p>New payments will show up here and on the dashboard.</p>
        <button type="button" class="at-btn" data-act="regs">Open all registrations</button></div>`;
      return;
    }
    const u = byUid(r.uid) || {}, c = courseOf(r.courseId), p = unpackPay(r);
    const name = r.studentName || userName(u);
    const isPending = r.status === "payment_submitted";
    const ch = checks(r);
    panel.innerHTML = `
      <header class="at-h">
        <div><small>Payment review${pending.length ? " · " + (pending.indexOf(r) + 1 || "–") + " of " + pending.length : ""}</small><h2>${esc(money(r.amount, r.currency))}</h2></div>
        <div class="at-hacts">
          ${pending.length > 1 ? `<button type="button" class="at-btn ghost sm" data-act="all">Approve all ${pending.length}</button>` : ""}
          <button type="button" class="at-x" data-act="close" aria-label="Close">${ico("x")}</button>
        </div>
      </header>
      <div class="at-body">
        <button type="button" class="at-who" data-act="profile">
          <span class="at-av" style="background:${avBg(name)}">${esc(initials(name))}</span>
          <span class="at-who-t"><b>${esc(name)}</b><small>${esc([u.studentId || r.studentId, r.studentEmail || u.email].filter(Boolean).join(" · "))}</small></span>
          <span class="at-link">Profile ›</span>
        </button>
        <div class="at-card">
          <div class="at-ct">${ico("book", 16)} Course</div>
          <b class="at-course">${esc(r.courseTitle || c.title || r.courseId)}</b>
          <small class="at-mut">${esc([c.startDate ? "Starts " + fmtDay(ymdMs(c.startDate)) : "", "Price " + money(c.price, c.currency)].filter(Boolean).join(" · "))}</small>
        </div>
        <div class="at-card">
          <div class="at-ct">${ico("card", 16)} Payment ${pill(r.status)}</div>
          ${row("Method", r.paymentMethod || "—")}
          ${row("Transfer code", p.ghz, true)}
          ${row("Confirmation no.", p.conf, true)}
          ${row("Sender", p.sender)}
          ${row("Note from student", p.note)}
          ${row("Submitted", submittedMs(r) ? fmtDayTime(submittedMs(r)) + " · " + ago(submittedMs(r)) : "")}
          ${row("Phone", r.phone || u.phone)}
        </div>
        ${ch.length ? `<div class="at-checks">${ch.map(([k, t]) => `<div class="at-check ${k}">${ico(k === "warn" ? "warn" : "flag", 16)}<span>${esc(t)}</span></div>`).join("")}</div>` : `<div class="at-checks"><div class="at-check good">${ico("check", 16)}<span>Amount matches the course price and a reference was given</span></div></div>`}
        ${rejecting ? `<div class="at-reject">
          <label for="atRj">Reason sent to the student</label>
          <div class="at-chips">${REASONS.map((t) => `<button type="button" class="at-chip" data-reason="${esc(t.message)}" title="${esc(t.message)}">${esc(t.label)}</button>`).join("")}</div>
          <textarea id="atRj" rows="4" placeholder="Pick a reason above or write your own message. The student sees exactly this text."></textarea>
          <p class="at-rj-hint">The student sees this message on their registration and in their notification. You can edit it before sending.</p>
          <div class="at-rj-acts"><button type="button" class="at-btn ghost" data-act="rj-cancel">Back</button><button type="button" class="at-btn bad" data-act="rj-send">Reject and notify</button></div>
        </div>` : ""}
      </div>
      <footer class="at-f">
        ${isPending ? `
          <button type="button" class="at-btn ghost" data-act="reject" ${rejecting ? "disabled" : ""}><kbd>R</kbd> Reject</button>
          <button type="button" class="at-btn ghost" data-act="skip" ${queue.length < 2 ? "disabled" : ""}><kbd>S</kbd> Skip</button>
          <button type="button" class="at-btn ok" data-act="approve" ${rejecting ? "disabled" : ""}><kbd>A</kbd> Approve</button>`
        : `<span class="at-mut">This registration is ${esc((STATUS[r.status] || [r.status])[0].toLowerCase())}.</span><button type="button" class="at-btn ghost" data-act="regs">Open registrations</button>`}
      </footer>`;
    if (rejecting) setTimeout(() => { const rj = panel.querySelector(".at-reject"); rj?.scrollIntoView({ block: "end", behavior: "smooth" }); panel.querySelector("#atRj")?.focus({ preventScroll: true }); }, 30);
    else panel.querySelector('[data-act="approve"]')?.focus();
  };

  const advance = () => {
    const left = queue.filter((r) => r.status === "payment_submitted");
    if (!left.length) { i = queue.length; paint(); return; }
    let n = i;
    for (let k = 1; k <= queue.length; k++) { const j = (i + k) % queue.length; if (queue[j].status === "payment_submitted") { n = j; break; } }
    i = n; paint();
  };
  const act = async (a, el) => {
    const r = queue[i];
    if (a === "close") return close();
    if (a === "regs") { close(); go("regs"); return; }
    if (a === "profile" && r) { close(); openStudentProfile(r.uid); return; }
    if (busy) return;
    if (a === "skip") { rejecting = false; advance(); return; }
    if (a === "reject") { rejecting = true; paint(); return; }
    if (a === "rj-cancel") { rejecting = false; paint(); return; }
    if (a === "approve" && r) {
      busy = true; el?.classList.add("busy");
      const ok = await window.__ghzRegActions?.confirm(r, { quiet: true, noReload: true });
      busy = false;
      if (ok) { r.status = "enrolled"; done++; toast("Approved · " + (r.studentName || "student") + " is enrolled."); invalidate(); advance(); window.__ghzRegActions?.reload(); changed(); }
      else paint();
      return;
    }
    if (a === "rj-send" && r) {
      const note = panel.querySelector("#atRj")?.value.trim() || "";
      if (!note) { panel.querySelector("#atRj")?.focus(); panel.querySelector(".at-reject")?.classList.add("need"); return; }
      busy = true;
      const ok = await window.__ghzRegActions?.reject(r, note, { quiet: true, noReload: true });
      busy = false;
      if (ok) { r.status = "rejected"; done++; rejecting = false; toast("Rejected · the student was notified."); invalidate(); advance(); window.__ghzRegActions?.reload(); changed(); }
      return;
    }
    if (a === "all") {
      const left = queue.filter((x) => x.status === "payment_submitted");
      if (!await ask("Approve all " + left.length + " payments and enroll these students?")) return;
      busy = true;
      let n = 0;
      for (const x of left) {
        const b = panel.querySelector('[data-act="all"]'); if (b) b.textContent = "Approving " + (n + 1) + " of " + left.length + "…";
        if (await window.__ghzRegActions?.confirm(x, { quiet: true, noReload: true })) { x.status = "enrolled"; n++; done++; }
      }
      busy = false; invalidate();
      toast(n + " payment" + (n === 1 ? "" : "s") + " approved.");
      window.__ghzRegActions?.reload(); changed();
      i = queue.length; paint();
    }
  };
  panel.addEventListener("click", (e) => {
    const cp = e.target.closest("[data-copy]");
    if (cp) { navigator.clipboard?.writeText(cp.dataset.copy).then(() => toast("Copied")).catch(() => {}); return; }
    const rs = e.target.closest("[data-reason]");
    if (rs) { const ta = panel.querySelector("#atRj"); if (ta) { ta.value = rs.dataset.reason; ta.focus(); } return; }
    const b = e.target.closest("[data-act]");
    if (b && !b.disabled) act(b.dataset.act, b);
  });
  wrap.__key = (e) => {
    if (e.key === "Escape") { e.preventDefault(); if (rejecting) { rejecting = false; paint(); } else close(); return; }
    if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === "a") { e.preventDefault(); act("approve", panel.querySelector('[data-act="approve"]')); }
    else if (k === "r") { e.preventDefault(); act("reject"); }
    else if (k === "s" || e.key === "ArrowRight") { e.preventDefault(); act("skip"); }
    else if (e.key === "ArrowLeft" && queue.length > 1) { e.preventDefault(); rejecting = false; i = (i - 1 + queue.length) % queue.length; paint(); }
  };
  document.addEventListener("keydown", wrap.__key, true);
  paint();
}

/* =========================================================
   2. Student profile
   ========================================================= */
export async function openStudentProfile(uid) {
  if (!uid) return;
  const { panel, wrap, close } = drawer("at-profile");
  panel.innerHTML = `<div class="at-load"><span></span><span></span><span></span></div>`;
  const data = await getData();
  const u = data.users.find((x) => x.id === uid || x.uid === uid) || { id: uid };
  const name = userName(u);
  const regs = data.registrations.filter((r) => r.uid === uid).sort((a, b) => tsMs(b.createdAt) - tsMs(a.createdAt));
  const ens = data.enrollments.filter((e) => e.uid === uid);
  const courseOf = (id) => data.courses.find((c) => c.id === id) || { id, title: id };
  const att = data.attendance.filter((a) => a.uid === uid);
  const grades = data.gradeScores.filter((g) => g.uid === uid);
  const allCerts = data.certificates.filter((c) => c.uid === uid);
  // Count like the student sees it: valid (not revoked) certificates, one per course.
  const isArch = (c) => String(courseOf(c.courseId).status || "") === "Archived";
  const validCerts = (() => { const seen = new Set(); return allCerts.filter((c) => String(c.status || "issued") === "issued").sort((a, b) => tsMs(b.issuedAt) - tsMs(a.issuedAt)).filter((c) => { const k = String(c.courseId || c.id); if (seen.has(k)) return false; seen.add(k); return true; }); })();
  const revokedCerts = allCerts.filter((c) => String(c.status) === "revoked");
  const certs = validCerts.filter((c) => !isArch(c));
  const archCerts = validCerts.filter(isArch);
  const paid = regs.filter((r) => r.status === "enrolled" || r.status === "confirmed").reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const present = att.filter((a) => /present|late/i.test(a.status || "")).length;
  const attPct = att.length ? Math.round(present / att.length * 100) : null;
  const avg = (g) => { const n = Number(g.average ?? g.total ?? g.final ?? g.score); return Number.isFinite(n) ? n : null; };
  const gAvg = grades.map(avg).filter((n) => n != null);
  const avgAll = gAvg.length ? Math.round(gAvg.reduce((a, b) => a + b, 0) / gAvg.length) : null;
  const wa = digits(u.phone || regs[0]?.phone);
  const lastMs = tsMs(u.lastActiveAt) || tsMs(u.lastLoginAt);

  const courseRows = ens.map((en) => {
    const c = courseOf(en.courseId);
    const a = att.filter((x) => x.courseId === en.courseId);
    const p = a.filter((x) => /present|late/i.test(x.status || "")).length;
    const g = grades.find((x) => x.courseId === en.courseId);
    const ct = certs.find((x) => x.courseId === en.courseId && (x.status || "issued") === "issued");
    return `<div class="at-row">
      <div class="at-row-m"><b>${esc(c.title || en.courseId)}</b><small>${esc([c.status === "Completed" ? "Completed" : c.status === "Open" ? "Ongoing" : c.status === "Coming soon" ? "Scheduled" : c.status, en.enrolledAt ? "Enrolled " + fmtDay(tsMs(en.enrolledAt)) : ""].filter(Boolean).join(" · "))}</small></div>
      <div class="at-row-s"><span title="Attendance">${ico("cal", 14)} ${a.length ? p + "/" + a.length : "—"}</span><span title="Grade">${ico("grade", 14)} ${g && avg(g) != null ? avg(g) + "%" : "—"}</span>${ct ? `<span class="at-pill ok" title="Certificate">${ico("award", 12)} ${esc(ct.certificateId || ct.id)}</span>` : ""}</div>
      <button type="button" class="at-btn ghost sm" data-course="${esc(en.courseId)}">Open</button>
    </div>`;
  }).join("");
  const regRows = regs.map((r) => {
    const p = unpackPay(r);
    return `<div class="at-row">
      <div class="at-row-m"><b>${esc(r.courseTitle || courseOf(r.courseId).title)}</b><small>${esc([fmtDay(tsMs(r.createdAt)), r.paymentMethod, p.ghz, r.receiptNo ? "Receipt " + r.receiptNo : ""].filter(Boolean).join(" · "))}</small></div>
      <div class="at-row-s"><b>${esc(money(r.amount, r.currency))}</b>${pill(r.status)}</div>
      ${r.status === "payment_submitted" ? `<button type="button" class="at-btn ok sm" data-review="${esc(r.id)}">Review</button>` : `<span></span>`}
    </div>`;
  }).join("");

  panel.innerHTML = `
    <header class="at-ph">
      <button type="button" class="at-x light" data-act="close" aria-label="Close">${ico("x")}</button>
      <span class="at-av lg" style="background:${avBg(name)}">${esc(initials(name))}</span>
      <div class="at-ph-t">
        <h2>${esc(name)}</h2>
        <div class="at-ph-meta">${u.studentId ? `<button type="button" class="at-idchip" data-copy="${esc(u.studentId)}">${esc(u.studentId)} ${ico("copy", 12)}</button>` : ""}${u.active === false ? `<span class="at-pill bad">Deactivated</span>` : `<span class="at-pill ok">Active</span>`}</div>
        <p>${esc([u.email, u.phone].filter(Boolean).join(" · "))}</p>
        <p class="at-dim">${esc(["Joined " + fmtDay(tsMs(u.createdAt)), lastMs ? "Last active " + ago(lastMs) : "Never signed in"].join(" · "))}</p>
      </div>
      <div class="at-ph-acts">
        ${u.email ? `<a class="at-btn light sm" href="mailto:${esc(u.email)}">${ico("mail", 15)} Email</a>` : ""}
        ${wa ? `<a class="at-btn light sm" href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener">${ico("wa", 15)} WhatsApp</a>` : ""}
        <button type="button" class="at-btn light sm" data-act="classic">${ico("ext", 15)} Documents &amp; details</button>
      </div>
    </header>
    <div class="at-body">
      <div class="at-tiles">
        <div class="at-tile"><span>${ico("book", 16)}</span><b>${ens.length}</b><small>Courses</small></div>
        <div class="at-tile"><span>${ico("card", 16)}</span><b>${esc(paid ? paid.toLocaleString("en-US") : "0")}</b><small>Paid (USD)</small></div>
        <div class="at-tile"><span>${ico("cal", 16)}</span><b>${attPct == null ? "—" : attPct + "%"}</b><small>Attendance</small></div>
        <div class="at-tile"><span>${ico("grade", 16)}</span><b>${avgAll == null ? "—" : avgAll + "%"}</b><small>Average grade</small></div>
        <div class="at-tile"><span>${ico("award", 16)}</span><b>${certs.length}</b><small>Certificates</small></div>
      </div>
      <section class="at-sec"><h3>Courses</h3>${courseRows || `<p class="at-none">Not enrolled in any course yet.</p>`}</section>
      <section class="at-sec"><h3>Registrations &amp; payments</h3>${regRows || `<p class="at-none">No registrations yet.</p>`}</section>
      ${certs.length || revokedCerts.length || archCerts.length ? `<section class="at-sec"><h3>Certificates</h3>${revokedCerts.map((c) => `<div class="at-row"><div class="at-row-m"><b>${esc(c.courseTitle || courseOf(c.courseId).title)}</b><small>${esc([c.certificateId || c.id, "Revoked"].join(" · "))}</small></div><div class="at-row-s"><span class="at-pill bad">Revoked</span></div><span></span></div>`).join("")}${archCerts.map((c) => `<div class="at-row"><div class="at-row-m"><b>${esc(c.courseTitle || courseOf(c.courseId).title)}</b><small>${esc([c.certificateId || c.id, "Not shown to the student"].join(" · "))}</small></div><div class="at-row-s"><span class="at-pill mute">Course archived</span></div><span></span></div>`).join("")}${certs.map((c) => `<div class="at-row"><div class="at-row-m"><b>${esc(c.courseTitle || courseOf(c.courseId).title)}</b><small>${esc([c.certificateId || c.id, c.issuedAt ? "Issued " + fmtDay(tsMs(c.issuedAt)) : "", c.average != null ? "Average " + c.average + "%" : ""].filter(Boolean).join(" · "))}</small></div><div class="at-row-s"></div><a class="at-btn ghost sm" href="./verify.html?id=${encodeURIComponent(c.certificateId || c.id)}" target="_blank" rel="noopener">Verify</a></div>`).join("")}</section>` : ""}
    </div>`;
  panel.addEventListener("click", (e) => {
    const cp = e.target.closest("[data-copy]");
    if (cp) { navigator.clipboard?.writeText(cp.dataset.copy).then(() => toast("Copied")).catch(() => {}); return; }
    const rv = e.target.closest("[data-review]");
    if (rv) { openReview(rv.dataset.review); return; }
    const co = e.target.closest("[data-course]");
    if (co) { close(); goCourse(co.dataset.course); return; }
    const b = e.target.closest("[data-act]");
    if (!b) return;
    if (b.dataset.act === "close") close();
    if (b.dataset.act === "classic") { close(); window.__ghzOpenStudent?.(uid); }
  });
  wrap.__key = (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } };
  document.addEventListener("keydown", wrap.__key, true);
}

/* =========================================================
   3. Today inbox (rendered inside the dashboard)
   ========================================================= */
export function todayItems(d) {
  const items = [];
  const now = Date.now();
  const live = (c) => c.status === "Open" || c.status === "Coming soon" || c.status === "Closed";
  const sub = d.registrations.filter((r) => r.status === "payment_submitted").sort((a, b) => submittedMs(a) - submittedMs(b));
  if (sub.length) items.push({ k: "pay", tone: "amber", icon: "card", n: sub.length, title: sub.length + " payment" + (sub.length === 1 ? "" : "s") + " to review", sub: "Oldest sent " + ago(submittedMs(sub[0])) + " · " + (sub[0].studentName || ""), btn: "Review", run: () => openReview() });
  const msgs = d.inquiries.filter((m) => m.status === "new");
  if (msgs.length) items.push({ k: "msg", tone: "sky", icon: "chat", n: msgs.length, title: msgs.length + " unread message" + (msgs.length === 1 ? "" : "s"), sub: msgs.slice(0, 2).map((m) => m.name || m.email).join(", "), btn: "Open inbox", run: () => go("messages") });
  d.courses.filter((c) => live(c) && !(c.trainerIds || (c.trainerId ? [c.trainerId] : [])).length).forEach((c) => items.push({ k: "tr-" + c.id, tone: "purple", icon: "user", title: "No trainer for " + (c.title || "a course"), sub: c.startDate ? "Starts " + fmtDay(ymdMs(c.startDate)) : "Assign a trainer before it starts", btn: "Assign", run: () => goCourse(c.id) }));
  d.courses.filter((c) => live(c)).forEach((c) => {
    const st = ymdMs(c.startDate);
    if (!Number.isFinite(st)) return;
    const days = Math.round((st - now) / 86400000);
    const ses = d.sessions.filter((s) => s.courseId === c.id);
    if (days >= 0 && days <= 14 && !ses.length) items.push({ k: "se-" + c.id, tone: "blue", icon: "cal", title: (c.title || "A course") + " starts " + (days === 0 ? "today" : days === 1 ? "tomorrow" : "in " + days + " days"), sub: "No sessions scheduled yet", btn: "Add sessions", run: () => goCourseContent(c.id) });
    if (days < 0 && c.status === "Coming soon") items.push({ k: "st-" + c.id, tone: "amber", icon: "clock", title: (c.title || "A course") + " has started", sub: "Still marked Scheduled, change it to Ongoing", btn: "Update", run: () => goCourse(c.id, "Scheduled") });
  });
  d.courses.filter((c) => c.status === "Completed").forEach((c) => {
    const ens = d.enrollments.filter((e) => e.courseId === c.id);
    const issued = d.certificates.filter((x) => x.courseId === c.id && (x.status || "issued") === "issued");
    const graded = c.gradesSaved || d.gradeScores.some((g) => g.courseId === c.id);
    if (graded && ens.length > issued.length) items.push({ k: "ce-" + c.id, tone: "green", icon: "award", n: ens.length - issued.length, title: (ens.length - issued.length) + " certificate" + (ens.length - issued.length === 1 ? "" : "s") + " to issue", sub: (c.title || "Course") + " · grades are saved", btn: "Issue", run: () => goCerts(c.id) });
  });
  const stale = d.registrations.filter((r) => r.status === "pending_payment" && now - tsMs(r.createdAt) > 3 * 86400000);
  if (stale.length) items.push({ k: "stale", tone: "mute", icon: "clock", n: stale.length, title: stale.length + " registration" + (stale.length === 1 ? "" : "s") + " waiting for payment", sub: "Started more than 3 days ago, consider a reminder", btn: "View", run: () => goRegs("", "") });
  return items;
}
export async function renderToday(host, bundle) {
  if (!host) return;
  let d = null;
  if (bundle && bundle.users && bundle.courses) {
    const rows = (k) => (bundle[k] && bundle[k].ok ? bundle[k].rows : []);
    d = { users: rows("users"), courses: rows("courses"), registrations: rows("registrations"), enrollments: rows("enrollments"), certificates: rows("certificates"), inquiries: rows("inquiries"), sessions: rows("sessions"), gradeScores: [] };
    try { const full = await getData(); d.gradeScores = full.gradeScores; } catch (_) {}
  } else d = await getData();
  const items = todayItems(d);
  host.__items = items;
  host.innerHTML = `<div class="at-today">
    <div class="at-today-h"><div><h3>Today</h3><p>${items.length ? items.length + " thing" + (items.length === 1 ? "" : "s") + " need your attention" : "Nothing needs your attention"}</p></div>
    ${items.some((x) => x.k === "pay") ? `<span class="at-kbdhint">Tip: in review, <kbd>A</kbd> approves, <kbd>R</kbd> rejects</span>` : ""}</div>
    ${items.length ? `<div class="at-today-list">${items.slice(0, 8).map((it, i) => `
      <div class="at-ti ${it.tone}">
        <span class="at-ti-ic">${ico(it.icon, 18)}</span>
        <div class="at-ti-t"><b>${esc(it.title)}</b>${it.sub ? `<small>${esc(it.sub)}</small>` : ""}</div>
        <button type="button" class="at-btn ${it.k === "pay" ? "ok" : "ghost"} sm" data-ti="${i}">${esc(it.btn)}</button>
      </div>`).join("")}</div>${items.length > 8 ? `<p class="at-more">+${items.length - 8} more</p>` : ""}`
    : `<div class="at-today-ok"><span>${ico("check", 20)}</span><div><b>You're all caught up</b><small>No payments, messages or course issues waiting.</small></div></div>`}
  </div>`;
  if (!host.__bound) {
    host.__bound = true;
    host.addEventListener("click", (e) => { const b = e.target.closest("[data-ti]"); if (b) host.__items?.[Number(b.dataset.ti)]?.run(); });
  }
}

/* =========================================================
   4. Global search index (used by the header search)
   ========================================================= */
let searchData = null;
export function warmSearch() { getData().then((d) => { searchData = d; }).catch(() => {}); }
export function adminSearch(q) {
  const n = String(q || "").trim().toLowerCase();
  if (!n) return [];
  if (!searchData) { warmSearch(); return []; }
  const d = searchData, out = [];
  const has = (...vals) => vals.some((v) => v && String(v).toLowerCase().includes(n));
  d.users.filter((u) => u.role === "student" && has(userName(u), u.email, u.studentId, u.phone)).slice(0, 5)
    .forEach((u) => out.push({ group: "Students", t: userName(u), sub: [u.studentId, u.email].filter(Boolean).join(" · "), h: () => openStudentProfile(u.id) }));
  d.registrations.filter((r) => { const p = unpackPay(r); return has(p.ghz, p.conf, r.receiptNo) || (n.length > 2 && r.status === "payment_submitted" && has(r.studentName)); }).slice(0, 5)
    .forEach((r) => { const p = unpackPay(r); out.push({ group: "Payments", t: (r.studentName || "Registration") + " · " + (r.courseTitle || ""), sub: [(STATUS[r.status] || [r.status])[0], p.ghz, r.receiptNo].filter(Boolean).join(" · "), h: () => openReview(r.id) }); });
  d.courses.filter((c) => has(c.title, c.id)).slice(0, 5)
    .forEach((c) => out.push({ group: "Courses", t: c.title || c.id, sub: [c.status === "Open" ? "Ongoing" : c.status === "Coming soon" ? "Scheduled" : c.status, (c.trainerNames || []).join(", ")].filter(Boolean).join(" · "), h: () => goCourse(c.id) }));
  d.users.filter((u) => u.role === "trainer" && has(userName(u), u.email)).slice(0, 3)
    .forEach((u) => out.push({ group: "Trainers", t: userName(u), sub: u.email || "", h: () => go("trainers") }));
  d.certificates.filter((c) => has(c.certificateId, c.id, c.studentName)).slice(0, 4)
    .forEach((c) => out.push({ group: "Certificates", t: c.certificateId || c.id, sub: [c.studentName, c.courseTitle].filter(Boolean).join(" · "), h: () => goCerts(c.courseId, c.studentName || "") }));
  d.inquiries.filter((m) => has(m.name, m.email, m.subject)).slice(0, 3)
    .forEach((m) => out.push({ group: "Messages", t: m.name || m.email || "Message", sub: [m.status === "new" ? "Unread" : "", String(m.message || "").slice(0, 60)].filter(Boolean).join(" · "), h: () => go("messages") }));
  return out;
}

/* =========================================================
   5. Activity log (built from who/when fields already saved)
   ========================================================= */
export async function renderActivity(host) {
  if (!host) return;
  host.innerHTML = `<div class="at-page"><div class="at-load"><span></span><span></span><span></span></div></div>`;
  const d = await getData(true);
  const nameOf = (uid) => { const u = d.users.find((x) => x.id === uid || x.uid === uid); return u ? userName(u) : ""; };
  const ev = [];
  const add = (ms, kind, who, what, detail, run) => { if (ms) ev.push({ ms, kind, who, what, detail, run }); };
  d.registrations.forEach((r) => {
    add(tsMs(r.createdAt), "reg", r.studentName || "Student", "registered for", r.courseTitle, () => openStudentProfile(r.uid));
    if (r.paymentDate || unpackPay(r).at) add(submittedMs(r), "pay", r.studentName || "Student", "sent payment for", r.courseTitle + (r.amount ? " · " + money(r.amount, r.currency) : ""), () => openReview(r.id));
    if (r.confirmedAt) add(tsMs(r.confirmedAt), "ok", nameOf(r.confirmedBy) || "Admin", "approved payment of " + (r.studentName || "a student") + " for", r.courseTitle, () => openStudentProfile(r.uid));
    if (r.cancelledAt) add(tsMs(r.cancelledAt), "bad", r.cancelledBy === r.uid ? (r.studentName || "Student") : (nameOf(r.cancelledBy) || "Admin"), (r.status === "rejected" ? "rejected the registration of " : "cancelled the registration of ") + (r.studentName || "a student") + " for", r.courseTitle + (r.rejectNote ? " · “" + r.rejectNote + "”" : ""), () => openStudentProfile(r.uid));
  });
  d.courses.forEach((c) => {
    add(tsMs(c.createdAt), "course", nameOf(c.createdBy) || "Admin", "created the course", c.title, () => goCourse(c.id));
    if (c.completedAt) add(tsMs(c.completedAt), "course", c.completedByName || nameOf(c.completedBy) || "Admin", "marked completed", c.title, () => goCourse(c.id, "Completed"));
    if (c.gradesSavedAt) add(tsMs(c.gradesSavedAt), "grade", c.gradesSavedByName || nameOf(c.gradesSavedBy) || "Trainer", "saved grades for", c.title, () => go("grades"));
    if (c.updatedAt && tsMs(c.updatedAt) - tsMs(c.createdAt) > 60000) add(tsMs(c.updatedAt), "course", nameOf(c.updatedBy) || "Admin", "edited the course", c.title, () => goCourse(c.id));
  });
  d.certificates.forEach((c) => add(tsMs(c.issuedAt || c.createdAt), "cert", nameOf(c.issuedBy) || "Admin", "issued certificate " + (c.certificateId || c.id) + " to " + (c.studentName || "a student") + " for", c.courseTitle, () => goCerts(c.courseId, c.studentName || "")));
  d.users.filter((u) => u.role === "student").forEach((u) => add(tsMs(u.createdAt), "user", userName(u), "created an account", "", () => openStudentProfile(u.id)));
  // Trainer activity
  const roleOf = (uid) => (d.users.find((x) => x.id === uid || x.uid === uid) || {}).role || "";
  const isTrainer = (uid) => !!uid && roleOf(uid) === "trainer";
  const cTitle = (id, fb) => fb || (d.courses.find((c) => c.id === id) || {}).title || "a course";
  const dayKey = (ms) => new Date(ms).toISOString().slice(0, 10);
  const goContent = (cid) => () => { if (cid) location.hash = "#course/" + encodeURIComponent(cid); };
  (d.assignments || []).filter((a) => isTrainer(a.createdBy)).forEach((a) => add(tsMs(a.createdAt), "tr", nameOf(a.createdBy), "posted homework “" + (a.title || "Homework") + "” in", cTitle(a.courseId, a.courseTitle), goContent(a.courseId)));
  (d.quizzes || []).filter((q) => isTrainer(q.createdBy)).forEach((q) => add(tsMs(q.createdAt), "tr", nameOf(q.createdBy), "created the quiz “" + (q.title || "Quiz") + "” in", cTitle(q.courseId, q.courseTitle), goContent(q.courseId)));
  const group = (rows, keyFn) => { const m = new Map(); rows.forEach((r) => { const k = keyFn(r); if (!k) return; const g = m.get(k) || { rows: [], ms: 0 }; g.rows.push(r); g.ms = Math.max(g.ms, r.__ms); m.set(k, g); }); return [...m.values()]; };
  const graded = (d.submissions || []).filter((x) => isTrainer(x.gradedBy) && tsMs(x.gradedAt)).map((x) => ({ ...x, __ms: tsMs(x.gradedAt) }));
  group(graded, (x) => x.gradedBy + "|" + (x.assignmentId || x.assignmentTitle) + "|" + dayKey(x.__ms)).forEach((g) => { const x = g.rows[0]; add(g.ms, "tr", nameOf(x.gradedBy), "graded " + (g.rows.length === 1 ? "homework of " + (x.studentName || "a student") : g.rows.length + " homework submissions") + (x.assignmentTitle ? " for “" + x.assignmentTitle + "”" : "") + " in", cTitle(x.courseId, x.courseTitle), goContent(x.courseId)); });
  const qGraded = (d.quizAttempts || []).filter((x) => isTrainer(x.gradedBy) && tsMs(x.gradedAt)).map((x) => ({ ...x, __ms: tsMs(x.gradedAt) }));
  group(qGraded, (x) => x.gradedBy + "|" + x.quizId + "|" + dayKey(x.__ms)).forEach((g) => { const x = g.rows[0]; add(g.ms, "tr", nameOf(x.gradedBy), "graded " + (g.rows.length === 1 ? "a quiz of " + (x.studentName || "a student") : g.rows.length + " quiz attempts") + " in", cTitle(x.courseId, x.courseTitle), goContent(x.courseId)); });
  const marks = (d.attendance || []).filter((x) => isTrainer(x.markedBy) && tsMs(x.markedAt)).map((x) => ({ ...x, __ms: tsMs(x.markedAt) }));
  group(marks, (x) => x.markedBy + "|" + (x.sessionId || x.date) + "|" + dayKey(x.__ms)).forEach((g) => { const x = g.rows[0]; const p = g.rows.filter((r) => /present|late/i.test(r.status || "")).length; add(g.ms, "tr", nameOf(x.markedBy), "marked attendance (" + p + " of " + g.rows.length + " present)" + (x.date ? " for " + fmtDay(tsMs(x.date) || Date.parse(x.date)) : "") + " in", cTitle(x.courseId), goContent(x.courseId)); });
  const ses = (d.sessions || []).filter((x) => isTrainer(x.createdBy) && tsMs(x.createdAt)).map((x) => ({ ...x, __ms: tsMs(x.createdAt) }));
  group(ses, (x) => x.createdBy + "|" + x.courseId + "|" + dayKey(x.__ms)).forEach((g) => { const x = g.rows[0]; add(g.ms, "tr", nameOf(x.createdBy), "scheduled " + (g.rows.length === 1 ? "a session" : g.rows.length + " sessions") + " in", cTitle(x.courseId), goContent(x.courseId)); });
  const gs = (d.gradeScores || []).filter((x) => isTrainer(x.updatedBy) && tsMs(x.updatedAt)).map((x) => ({ ...x, __ms: tsMs(x.updatedAt) }));
  group(gs, (x) => x.updatedBy + "|" + x.courseId + "|" + dayKey(x.__ms)).forEach((g) => { const x = g.rows[0]; add(g.ms, "tr", nameOf(x.updatedBy), "saved grades for " + (g.rows.length === 1 ? (x.studentName || "a student") : g.rows.length + " students") + " in", cTitle(x.courseId, x.courseTitle), () => go("grades")); });
  (d.announcements || []).filter((a) => isTrainer(a.authorId || a.createdBy)).forEach((a) => add(tsMs(a.createdAt), "tr", a.authorName || nameOf(a.authorId || a.createdBy), "posted the announcement “" + String(a.title || "Announcement").slice(0, 60) + "” in", a.courseId === "all" ? "all courses" : cTitle(a.courseId, a.courseTitle), () => go("announcements")));
  (d.courseMaterials || []).filter((m) => isTrainer(m.createdBy)).forEach((m) => add(tsMs(m.createdAt), "tr", m.createdByName || nameOf(m.createdBy), "added the material “" + String(m.title || m.fileName || "File").slice(0, 60) + "” to", cTitle(m.courseId), goContent(m.courseId)));
  d.inquiries.forEach((m) => add(tsMs(m.createdAt), "msg", m.name || m.email || "Visitor", "sent a message", String(m.subject || m.message || "").slice(0, 70), () => go("messages")));
  ev.sort((a, b) => b.ms - a.ms);
  const KIND = { reg: ["Registrations", "blue", "user"], pay: ["Payments", "amber", "card"], ok: ["Approvals", "green", "check"], bad: ["Rejections & cancellations", "red", "x"], course: ["Courses", "purple", "book"], grade: ["Grades", "purple", "grade"], cert: ["Certificates", "green", "award"], user: ["New accounts", "blue", "user"], msg: ["Messages", "sky", "chat"], tr: ["Trainer activity", "teal", "book"] };
  let filter = "all", q = "", limit = 60;
  const paint = () => {
    const list = ev.filter((x) => (filter === "all" || x.kind === filter || (filter === "admin" && (x.kind === "ok" || x.kind === "bad" || x.kind === "cert" || x.kind === "course")))
      && (!q || [x.who, x.what, x.detail].join(" ").toLowerCase().includes(q)));
    let lastDay = "";
    const rows = list.slice(0, limit).map((x, i) => {
      const day = fmtDay(x.ms);
      const head = day !== lastDay ? `<div class="at-day">${esc(day === fmtDay(Date.now()) ? "Today" : day === fmtDay(Date.now() - 86400000) ? "Yesterday" : day)}</div>` : "";
      lastDay = day;
      const [, tone, ic] = KIND[x.kind] || ["", "blue", "list"];
      return head + `<button type="button" class="at-ev" data-ev="${i}"><span class="at-ev-ic ${tone}">${ico(ic, 15)}</span><span class="at-ev-t"><b>${esc(x.who)}</b> ${esc(x.what)} ${x.detail ? `<em>${esc(x.detail)}</em>` : ""}</span><time>${esc(new Date(x.ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }))}</time></button>`;
    }).join("");
    host.__list = list;
    host.querySelector(".at-evs").innerHTML = rows || `<p class="at-none">No activity matches.</p>`;
    host.querySelector(".at-evmore").hidden = list.length <= limit;
  };
  host.innerHTML = `<div class="at-page">
    <div class="at-page-h"><div><h2>Activity log</h2><p>What admins, trainers and students did, and when.</p></div>
      <button type="button" class="at-btn ghost" data-csv-act>${ico("dl", 16)} Export CSV</button></div>
    <div class="at-filters">
      <select data-f aria-label="Filter activity"><option value="all">All activity</option><option value="admin">Admin actions</option>${Object.entries(KIND).map(([k, v]) => `<option value="${k}">${esc(v[0])}</option>`).join("")}</select>
      <input type="search" data-q placeholder="Search a name, course or reference…" aria-label="Search activity" />
    </div>
    <div class="at-card at-evs"></div>
    <p class="at-evmore-w"><button type="button" class="at-btn ghost at-evmore" hidden>Show more</button></p>
  </div>`;
  host.querySelector("[data-f]").addEventListener("change", (e) => { filter = e.target.value; limit = 60; paint(); });
  host.querySelector("[data-q]").addEventListener("input", (e) => { q = e.target.value.trim().toLowerCase(); limit = 60; paint(); });
  host.querySelector(".at-evmore").addEventListener("click", () => { limit += 60; paint(); });
  host.querySelector("[data-csv-act]").addEventListener("click", () => downloadCsv("ghz-activity", [["Date", "Time", "Who", "Action", "Details"], ...(host.__list || ev).map((x) => [fmtDay(x.ms), new Date(x.ms).toLocaleTimeString("en-GB"), x.who, x.what, x.detail || ""])]));
  host.querySelector(".at-evs").addEventListener("click", (e) => { const b = e.target.closest("[data-ev]"); if (b) host.__list?.[Number(b.dataset.ev)]?.run?.(); });
  paint();
}

/* =========================================================
   6. CSV export
   ========================================================= */
export function downloadCsv(name, rows) {
  const cell = (v) => { const s = String(v ?? ""); return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const csv = "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = name + "-" + new Date().toISOString().slice(0, 10) + ".csv";
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
const CSV = {
  students: (d) => {
    const ens = (uid) => d.enrollments.filter((e) => e.uid === uid);
    return [["Student ID", "Name", "Email", "Phone", "Country", "Joined", "Courses", "Course titles", "Paid (USD)", "Last active", "Status"],
      ...d.users.filter((u) => u.role === "student").map((u) => [u.studentId || "", userName(u), u.email || "", u.phone || "", u.country || "", fmtDay(tsMs(u.createdAt)), ens(u.id).length,
        ens(u.id).map((e) => (d.courses.find((c) => c.id === e.courseId) || {}).title || e.courseId).join(" | "),
        d.registrations.filter((r) => r.uid === u.id && (r.status === "enrolled" || r.status === "confirmed")).reduce((s, r) => s + (Number(r.amount) || 0), 0),
        tsMs(u.lastActiveAt) ? fmtDay(tsMs(u.lastActiveAt)) : "", u.active === false ? "Deactivated" : "Active"])];
  },
  registrations: (d) => [["Registered", "Student", "Email", "Student ID", "Phone", "Course", "Amount", "Currency", "Status", "Method", "Transfer code", "Confirmation no.", "Sender", "Payment sent", "Receipt no.", "Reject note"],
    ...d.registrations.slice().sort((a, b) => tsMs(b.createdAt) - tsMs(a.createdAt)).map((r) => { const p = unpackPay(r); return [fmtDay(tsMs(r.createdAt)), r.studentName || "", r.studentEmail || "", r.studentId || "", r.phone || "", r.courseTitle || "", Number(r.amount) || 0, r.currency || "", (STATUS[r.status] || [r.status])[0], r.paymentMethod || "", p.ghz, p.conf, p.sender, paySentMs(r) ? fmtDayTime(paySentMs(r)) : "", r.receiptNo || "", r.rejectNote || ""]; })],
  balance: (d) => [["Confirmed", "Receipt no.", "Student", "Course", "Amount", "Currency", "Method", "Transfer code"],
    ...d.registrations.filter((r) => r.status === "enrolled" || r.status === "confirmed").sort((a, b) => tsMs(b.confirmedAt || b.createdAt) - tsMs(a.confirmedAt || a.createdAt))
      .map((r) => [fmtDay(tsMs(r.confirmedAt || r.createdAt)), r.receiptNo || "", r.studentName || "", r.courseTitle || "", Number(r.amount) || 0, r.currency || "", r.paymentMethod || "", unpackPay(r).ghz])]
};
export async function exportCsv(kind) {
  try { const d = await getData(true); downloadCsv("ghz-" + kind, CSV[kind](d)); toast("CSV downloaded"); }
  catch (e) { toast("Could not export. " + (e?.code || e?.message || ""), "err"); }
}
/** Adds an "Export CSV" button next to the page's Print / PDF button. */
export function mountCsvButtons() {
  const map = { "view-students": "students", "view-regs": "registrations", "view-balance": "balance" };
  const place = () => Object.entries(map).forEach(([id, kind]) => {
    const sec = document.getElementById(id);
    if (!sec || sec.classList.contains("hidden") || sec.querySelector(".at-csv")) return;
    const pdf = [...sec.querySelectorAll("button")].find((b) => /print\s*\/\s*pdf/i.test(b.textContent || ""));
    if (!pdf) return;
    const b = document.createElement("button");
    b.type = "button"; b.className = "at-csv"; b.innerHTML = ico("dl", 16) + "<span>Export CSV</span>";
    b.addEventListener("click", () => exportCsv(kind));
    pdf.insertAdjacentElement("beforebegin", b);
    pdf.parentElement?.classList.add("at-csv-row");
  });
  place();
  new MutationObserver(() => place()).observe(document.querySelector(".main") || document.body, { childList: true, subtree: true });
}

export function boot() {
  window.__ghzAdminTools = { openReview, openStudentProfile, renderToday, renderActivity, exportCsv, invalidate, getData };
  window.__ghzOpenProfile = openStudentProfile;
  window.__ghzAdminSearch = adminSearch;
  warmSearch();
  document.addEventListener("focusin", (e) => { if (e.target && e.target.id === "ghzSearch") warmSearch(); });
  mountCsvButtons();
  mountPhoneSearch();
}

/** Phones: the search icon opens the real admin search as a full-width bar. */
function mountPhoneSearch() {
  const fix = () => {
    const ico = document.querySelector(".top-actions .ghz-search-ico");
    if (!ico || ico.dataset.at) return;
    ico.dataset.at = "1";
    ico.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
  };
  const openBar = () => {
    document.body.classList.remove("m-search-open");
    document.body.classList.add("at-msearch");
    const inp = document.getElementById("ghzSearch");
    setTimeout(() => inp?.focus(), 30);
  };
  const closeBar = () => document.body.classList.remove("at-msearch");
  document.addEventListener("click", (e) => {
    if (e.target.closest?.(".ghz-search-ico") && window.matchMedia("(max-width: 767px)").matches) { e.preventDefault(); e.stopImmediatePropagation(); openBar(); return; }
    if (document.body.classList.contains("at-msearch") && e.target.classList?.contains("at-msearch-scrim")) closeBar();
  }, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeBar(); });
  document.addEventListener("focusout", (e) => { if (e.target?.id === "ghzSearch") setTimeout(() => { if (document.activeElement?.id !== "ghzSearch") closeBar(); }, 200); });
  if (!document.querySelector(".at-msearch-scrim")) { const sc = document.createElement("div"); sc.className = "at-msearch-scrim"; document.body.appendChild(sc); }
  fix();
  new MutationObserver(fix).observe(document.querySelector(".top") || document.body, { childList: true, subtree: true });
}
