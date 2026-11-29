import { renderCertificate, CERT_CSS, codeOf, verifyUrl, whenCert, openCertificateTab, withCourseDetails } from "./renderCertificate.js?v=r2";

const asArray = (x) => Array.isArray(x) ? x : [];
const esc = (s) => String(s ?? "").replace(/&/g,"&"+"amp;").replace(/</g,"&"+"lt;").replace(/"/g,"&"+"quot;");
const state = { copied: "", tab: "earned" };
const when = whenCert;

function issueParts(t) {
  try {
    const d = t && t.toDate ? t.toDate() : t ? new Date(t) : null;
    if (!d || Number.isNaN(d.getTime())) return { y: "", m: "" };
    return { y: String(d.getFullYear()), m: String(d.getMonth() + 1) };
  } catch { return { y: "", m: "" }; }
}
function linkedInUrl(c) {
  const p = issueParts(c.issuedAt);
  const q = new URLSearchParams({
    startTask: "CERTIFICATION_NAME",
    name: String(c.courseTitle || "Course"),
    organizationName: "GHz Academy",
    issueYear: p.y,
    issueMonth: p.m,
    certUrl: verifyUrl(c),
    certId: codeOf(c)
  });
  return "https://www.linkedin.com/profile/add?" + q.toString();
}
function lockSvg() {
  return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" stroke="currentColor" stroke-width="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3" stroke="currentColor" stroke-width="2"/></svg>`;
}
function trophySvg() {
  return `<svg width="40" height="40" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M8 5h8v4a4 4 0 0 1-8 0V5z" stroke="#C9A227" stroke-width="2"/><path d="M8 7H5a3 3 0 0 0 3 3M16 7h3a3 3 0 0 1-3 3M12 13v3M9 20h6" stroke="#C9A227" stroke-width="2" stroke-linecap="round"/></svg>`;
}

function previewHtml(c) {
  return `<div class="cv2-prev"><div class="cv2-scale"><style>${CERT_CSS}</style>${renderCertificate(c)}</div></div>`;
}

function openPrint(c, student, doPrint) {
  openCertificateTab(c, doPrint);
}

function earnedCard(c, student) {
  const copied = state.copied === codeOf(c);
  return `<article class="cv2-earn">
    ${previewHtml(c)}
    <div class="cv2-side">
      <h3>${esc(c.courseTitle || "Course")}</h3>
      <p>Issued ${esc(when(c.issuedAt) || "")}</p>
      <div><span class="cv2-ok"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12l5 5L19 7" stroke="currentColor" stroke-width="2"/></svg> Verified</span></div>
      <div class="cv2-code">${esc(codeOf(c))}
        <button type="button" class="cv2-copy" data-cv2-copy="${esc(codeOf(c))}">${copied ? "Copied" : "Copy"}</button>
      </div>
      <div class="cv2-acts">
        <button type="button" class="cv2-btn pri" data-cv2-view="${esc(c.id)}">View</button>
        <button type="button" class="cv2-btn out" data-cv2-pdf="${esc(c.id)}">Download PDF</button>
        <button type="button" class="cv2-btn out" data-cv2-link="${esc(c.id)}">Copy verify link</button>
        <a class="cv2-btn out" href="${esc(linkedInUrl(c))}" target="_blank" rel="noopener noreferrer">Share on LinkedIn</a>
      </div>
    </div>
  </article>`;
}

function ensureCss() {
  if (document.getElementById("sce-css")) return;
  const l = document.createElement("link"); l.id = "sce-css"; l.rel = "stylesheet"; l.href = "./StudentCertificates.css?v=r1"; document.head.appendChild(l);
}
function certCard(c) {
  const copied = state.copied === codeOf(c);
  return `<article class="sce-card">
    <button type="button" class="sce-thumb" data-cv2-view="${esc(c.id)}" aria-label="View certificate">${previewHtml(c)}<span class="sce-zoom">🔍 View</span></button>
    <div class="sce-body">
      <div class="sce-top"><span class="sce-ok">✓ Verified</span><span class="sce-date">Issued ${esc(when(c.issuedAt) || "")}</span></div>
      <h3>${esc(c.courseTitle || "Course")}</h3>
      <div class="sce-code"><span>Certificate ID</span><b>${esc(codeOf(c))}</b>
        <button type="button" class="sce-copy" data-cv2-copy="${esc(codeOf(c))}">${copied ? "✓ Copied" : "Copy"}</button></div>
      <div class="sce-acts">
        <button type="button" class="sce-btn pri" data-cv2-pdf="${esc(c.id)}">⬇ Download PDF</button>
        <button type="button" class="sce-btn" data-cv2-view="${esc(c.id)}">View</button>
        <button type="button" class="sce-ico" data-cv2-link="${esc(c.id)}" title="Copy verification link" aria-label="Copy verification link">🔗</button>
        <a class="sce-ico in" href="${esc(linkedInUrl(c))}" target="_blank" rel="noopener noreferrer" title="Add to LinkedIn" aria-label="Add to LinkedIn">in</a>
      </div>
    </div>
  </article>`;
}

export function renderCertificatesV2(opts) {
  const host = opts?.host;
  if (!host) return false;
  try {
    ensureCss();
    if (opts.loading) {
      const wrap = document.createElement("div");
      wrap.className = "cv2-wrap sce";
      wrap.innerHTML = `<div class="sce-head"><div><h2>Certificates</h2><p>Your achievements, verified.</p></div></div><div class="sce-grid"><div class="sce-sk"></div><div class="sce-sk"></div></div>`;
      host.replaceChildren(wrap);
      return true;
    }
    const student = opts.student || {};
    const certs = asArray(opts.certs);
    const enrolls = asArray(opts.enrolls);
    const courses = opts.courses || {};
    const issued = certs.filter((c) => String(c.status || "issued") === "issued").map((c) => withCourseDetails({ ...c, studentName: c.studentName || student.name }, courses[c.courseId]))
      .sort((x, y) => { const t = (v) => (v?.toMillis ? v.toMillis() : (v?.seconds ? v.seconds * 1000 : Date.parse(v) || 0)); return t(y.issuedAt) - t(x.issuedAt); });
    const revoked = certs.filter((c) => String(c.status) === "revoked");
    const certCourse = new Set(certs.map((c) => c.courseId));
    const progress = enrolls.filter((e) => e.courseId && !certCourse.has(e.courseId)).map((e) => {
      const c = courses[e.courseId] || {};
      return { id: e.courseId, title: c.title || e.courseTitle || "Course", status: c.status || "" };
    });
    const awaiting = progress.filter((p) => String(p.status) === "Completed").length;
    const tab = state.tab === "progress" ? "progress" : "earned";
    const first = String(student.name || "").trim().split(/\s+/)[0] || "";
    const wrap = document.createElement("div");
    wrap.className = "cv2-wrap sce";
    const earnedHtml = issued.length
      ? `<div class="sce-grid">${issued.map(certCard).join("")}</div>`
      : `<div class="sce-empty"><div>🏆</div><p>Your first certificate is waiting</p><span>Complete and pass a course to earn a verified certificate.</span></div>`;
    const revokedHtml = revoked.length ? `<h4 class="sce-sec">Revoked</h4>${revoked.map((c) => `<article class="sce-rev"><span>⛔</span><div><b>${esc(c.courseTitle || courses[c.courseId]?.title || "Course")}</b><small>This certificate was revoked by the academy.</small></div></article>`).join("")}` : "";
    const progHtml = progress.length
      ? `<div class="sce-plist">${progress.map((p) => {
          const done = String(p.status) === "Completed";
          return `<article class="sce-prog"><span class="sce-lock${done ? " wait" : ""}">${done ? "⏳" : "🔒"}</span><div><b>${esc(p.title)}</b><small>${done ? "Course completed. Your certificate will be issued by the academy soon." : "Unlocks when you complete and pass this course."}</small></div><span class="sce-pt ${done ? "wait" : ""}">${done ? "Awaiting issue" : "In progress"}</span></article>`;
        }).join("")}</div>`
      : `<div class="sce-empty"><div>🎓</div><p>No courses in progress</p><span>Enroll in a course to work toward your next certificate.</span></div>`;
    wrap.innerHTML = `
      <div class="sce-head"><div><h2>Certificates</h2><p>Your achievements, verified.</p></div></div>
      ${issued.length ? `<div class="sce-hero"><span class="sce-trophy">🏆</span><div><h3>${issued.length === 1 ? "Congratulations" + (first ? ", " + first : "") + "! You've earned your first certificate." : "Well done" + (first ? ", " + first : "") + "! You've earned " + issued.length + " certificates."}</h3><p>Each certificate has a unique ID that employers can verify online at ghzacademy.com/verify.</p></div></div>` : ""}
      <div class="sce-tabs" role="tablist">
        <button type="button" role="tab" class="sce-tab${tab === "earned" ? " on" : ""}" data-sce-tab="earned">🏆 Earned<b>${issued.length}</b></button>
        <button type="button" role="tab" class="sce-tab${tab === "progress" ? " on" : ""}" data-sce-tab="progress">⏳ In progress<b>${progress.length}</b></button>
      </div>
      ${tab === "earned" ? earnedHtml + revokedHtml : progHtml}
      ${tab === "progress" && awaiting ? `<p class="sce-note">${awaiting} completed course${awaiting === 1 ? " is" : "s are"} waiting for the academy to issue the certificate.</p>` : ""}
    `;
    wrap.addEventListener("click", (e) => {
      const t = e.target?.closest?.("[data-sce-tab]");
      if (t) { e.stopImmediatePropagation(); state.tab = t.getAttribute("data-sce-tab"); renderCertificatesV2(opts); }
    });
    wrap.addEventListener("click", async (e) => {
      const tEl = e.target;
      if (!tEl || !tEl.closest) return;
      const copy = tEl.closest("[data-cv2-copy]");
      const pdf = tEl.closest("[data-cv2-pdf]");
      const view = tEl.closest("[data-cv2-view]");
      const link = tEl.closest("[data-cv2-link]");
      if (copy) {
        const v = copy.getAttribute("data-cv2-copy") || "";
        try { await navigator.clipboard.writeText(v); } catch {}
        state.copied = v;
        renderCertificatesV2(opts);
        setTimeout(() => { if (state.copied === v) { state.copied = ""; renderCertificatesV2(opts); } }, 2000);
        return;
      }
      if (view) {
        const c = certs.find((x) => x.id === view.getAttribute("data-cv2-view"));
        if (c) openPrint(withCourseDetails({ ...c, studentName: c.studentName || student.name }, courses[c.courseId]), student, false);
        return;
      }
      if (pdf) {
        const c = certs.find((x) => x.id === pdf.getAttribute("data-cv2-pdf"));
        if (c) openPrint(withCourseDetails({ ...c, studentName: c.studentName || student.name }, courses[c.courseId]), student, true);
        return;
      }
      if (link) {
        const c = certs.find((x) => x.id === link.getAttribute("data-cv2-link"));
        if (!c) return;
        const url = verifyUrl(c);
        try { await navigator.clipboard.writeText(url); } catch {}
        state.copied = codeOf(c);
        renderCertificatesV2(opts);
        setTimeout(() => { if (state.copied === codeOf(c)) { state.copied = ""; renderCertificatesV2(opts); } }, 2000);
      }
    });
    host.replaceChildren(wrap);
    wrap.querySelectorAll(".cv2-prev").forEach((box) => {
      const inner = box.querySelector(".cv2-scale");
      if (!inner) return;
      const s = box.clientWidth / inner.offsetWidth;
      inner.style.transform = "scale(" + s + ")";
    });
    opts.onReady?.();
    return true;
  } catch (e) {
    const code = (e?.code || "error") + ": " + (e?.message || e);
    const box = document.createElement("div");
    box.className = "cv2-fail";
    const p = document.createElement("p");
    p.textContent = "Could not load certificates (" + code + ")";
    const b = document.createElement("button");
    b.className = "btn btn-sm";
    b.type = "button";
    b.textContent = "Use classic view";
    b.addEventListener("click", () => opts.onClassic?.());
    box.append(p, b);
    host.replaceChildren(box);
    return false;
  }
}
