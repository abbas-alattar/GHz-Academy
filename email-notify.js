/** Student emails through EmailJS (free plan). Fire-and-forget: it never blocks or breaks the action that
 *  triggered it, and it does nothing at all until email-config.js is filled in. */
import { db } from "./firebase-config.js?v=auth10";
import { doc, getDoc, runTransaction, updateDoc, deleteField, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";
import { EMAIL_CONFIG } from "./email-config.js?v=r4";
import { formatSchedule } from "./DeliveryDays.js";
import { formatCourseDate } from "./courseDates.js";

const SITE = "https://www.ghzacademy.com/";
const clip = (v, n) => String(v == null ? "" : v).trim().slice(0, n);
const okEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || "").trim());

function tsMs(v) {
  try { if (!v) return 0; if (v.toMillis) return v.toMillis(); if (v.toDate) return v.toDate().getTime(); const t = new Date(v).getTime(); return isNaN(t) ? 0 : t; } catch (_) { return 0; }
}
function fmtDate(v) {
  const ms = tsMs(v); if (!ms) return "";
  const d = new Date(ms), p = (n) => String(n).padStart(2, "0");
  return p(d.getDate()) + "/" + p(d.getMonth() + 1) + "/" + d.getFullYear();
}
function methodName(r) {
  const lab = String(r?.paymentMethod || "").trim(), l = lab.toLowerCase();
  if (/western|wu/.test(l)) return "Western Union";
  if (/whish/.test(l)) return "Whish Money";
  if (/omt/.test(l)) return "OMT";
  if (/payoneer/.test(l)) return "Payoneer";
  return lab.replace(/\w\S*/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
}
function payReference(r) {
  const raw = String(r?.paymentRef || "").trim();
  if (raw.startsWith("{")) { try { const o = JSON.parse(raw); return String(o.ghz || r.paymentReference || r.transferRef || ""); } catch (_) {} }
  return String(r?.paymentReference || r?.transferRef || "");
}

export function emailEnabled() {
  const c = EMAIL_CONFIG || {};
  return !!(c.publicKey && c.serviceId);
}

async function send(templateKey, params) {
  try {
    const c = EMAIL_CONFIG || {};
    const templateId = c.templates && c.templates[templateKey];
    if (!emailEnabled() || !templateId) return false;
    if (!okEmail(params.to_email)) return false;
    const res = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
      method: "POST", headers: { "Content-Type": "application/json" }, keepalive: true,
      body: JSON.stringify({ service_id: c.serviceId, template_id: templateId, user_id: c.publicKey, template_params: params })
    });
    return res.ok;
  } catch (_) { return false; }
}

async function courseOf(courseId) {
  try { const s = await getDoc(doc(db, "courses", courseId)); return s.exists() ? { id: s.id, ...s.data() } : null; } catch (_) { return null; }
}
function courseLink(c, courseId) { return SITE + "course.html?id=" + encodeURIComponent((c && (c.slug || c.id)) || courseId); }
function amountText(r) { return Number(r.amount) > 0 ? (Number(r.amount) + " " + (r.currency || "USD")) : "Free"; }
function scheduleText(c) {
  if (!c) return "";
  const s = formatSchedule(c);
  return [s.daysLine, s.timeLine].filter(Boolean).join(" · ");
}
const onceKey = (k) => "ghz-mail-" + k;
function seen(k) { try { return !!sessionStorage.getItem(onceKey(k)); } catch (_) { return false; } }
function mark(k) { try { sessionStorage.setItem(onceKey(k), "1"); } catch (_) {} }

/** Student side: right after a registration is created. regId is "<uid>_<courseId>". */
export async function emailRegistrationReceived(regId) {
  try {
    if (!emailEnabled() || !regId || seen("rcv-" + regId)) return false;
    const rs = await getDoc(doc(db, "registrations", regId));
    if (!rs.exists()) return false;
    const r = rs.data();
    const c = await courseOf(r.courseId);
    mark("rcv-" + regId);
    return await send("received", {
      to_email: clip(r.studentEmail, 200),
      student_name: clip(r.studentName || "Student", 120),
      course_title: clip(r.courseTitle || c?.title || "your course", 200),
      course_url: courseLink(c, r.courseId),
      amount: amountText(r),
      starts: formatCourseDate(c?.startDate) || "To be announced",
      schedule: scheduleText(c) || "To be announced",
      portal_url: SITE + "student.html#regs"
    });
  } catch (_) { return false; }
}

/** Admin side: after an enrollment is confirmed. r is the registration plus its receiptNo. This is the receipt. */
export async function emailReceipt(r) {
  try {
    if (!emailEnabled() || !r || !r.id || r.receiptEmailedAt) return false;
    const c = await courseOf(r.courseId);
    const free = !(Number(r.amount) > 0);
    const disc = Number(r.discount);
    // The registration does not store the student ID; it lives on the student's profile (same fallback as the receipt page).
    let studentId = r.studentId || "";
    if (!studentId && r.uid) {
      try { const us = await getDoc(doc(db, "users", r.uid)); if (us.exists()) studentId = us.data().studentId || ""; } catch (_) {}
    }
    let toEmail = r.studentEmail || "";
    if (!okEmail(toEmail) && r.uid) {
      try { const us = await getDoc(doc(db, "users", r.uid)); if (us.exists()) toEmail = us.data().email || ""; } catch (_) {}
    }
    return await send("receipt", {
      to_email: clip(toEmail, 200),
      student_name: clip(r.studentName || "Student", 120),
      student_id: clip(studentId, 40),
      receipt_no: clip(r.receiptNo, 60),
      course_title: clip(r.courseTitle || c?.title || "your course", 200),
      amount: amountText(r),
      discount: Number.isFinite(disc) && disc > 0 ? (disc + " " + (r.currency || "USD")) : "—",
      method: free ? "No payment needed" : (methodName(r) || "—"),
      reference: free ? "—" : (clip(payReference(r), 80) || "—"),
      issued_on: fmtDate(r.confirmedAt) || fmtDate(Date.now()),
      starts: formatCourseDate(c?.startDate) || "To be announced",
      schedule: scheduleText(c) || "To be announced",
      course_url: courseLink(c, r.courseId),
      portal_url: SITE + "student.html#courses"
    });
  } catch (_) { return false; }
}

/** Admin side: after a registration is rejected. */
export async function emailRegistrationRejected(r, note) {
  try {
    if (!emailEnabled() || !r) return false;
    const c = await courseOf(r.courseId);
    return await send("rejected", {
      to_email: clip(r.studentEmail, 200),
      student_name: clip(r.studentName || "Student", 120),
      course_title: clip(r.courseTitle || c?.title || "the course", 200),
      note: clip(note, 500),
      course_url: courseLink(c, r.courseId),
      portal_url: SITE + "student.html#regs"
    });
  } catch (_) { return false; }
}

/** Student side: the first time a verified student opens the portal. Sends the welcome email once per account.
 *  Accounts created more than 14 days ago are skipped, so switching email on never greets old students. */
export async function emailWelcome(user, profile) {
  try {
    if (!emailEnabled() || !(EMAIL_CONFIG.templates && EMAIL_CONFIG.templates.welcome)) return false;
    if (!user || !user.uid || !user.emailVerified || !okEmail(user.email)) return false;
    if (profile && (profile.role !== "student" || profile.welcomeEmailedAt)) return false;
    const created = new Date(user.metadata && user.metadata.creationTime).getTime();
    if (!created || Date.now() - created > 14 * 86400000) return false;
    if (seen("welcome-" + user.uid)) return false;
    mark("welcome-" + user.uid);
    const ref = doc(db, "users", user.uid);
    // Claim it first, so two open tabs cannot both send.
    const claimed = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists() || snap.data().welcomeEmailedAt) return false;
      tx.update(ref, { welcomeEmailedAt: serverTimestamp() });
      return true;
    });
    if (!claimed) return false;
    const name = clip((profile && (profile.displayName || profile.name)) || user.displayName || "", 120);
    const ok = await send("welcome", {
      to_email: clip(user.email, 200),
      student_name: name || "there",
      courses_url: SITE + "courses.html",
      portal_url: SITE + "student.html"
    });
    if (!ok) { try { await updateDoc(ref, { welcomeEmailedAt: deleteField() }); } catch (_) {} }
    return ok;
  } catch (_) { return false; }
}
