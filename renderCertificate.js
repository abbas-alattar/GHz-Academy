import qrcode from "./qrcode-gen.js";
const esc = (s) => String(s ?? "").replace(/&/g, "&" + "amp;").replace(/</g, "&" + "lt;").replace(/"/g, "&" + "quot;");

export function logoAbs() {
  try { return new URL("./logo.png", window.location.href).href; }
  catch { return "./logo.png"; }
}
export function whenCert(t) {
  try {
    const d = t && t.toDate ? t.toDate() : t ? new Date(t) : null;
    if (!d || Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  } catch { return ""; }
}
export function codeOf(c) {
  return String(c?.certificateId || c?.code || c?.id || "").trim();
}
export function verifyUrl(c) {
  try {
    return new URL("./verify.html?code=" + encodeURIComponent(codeOf(c)), window.location.href).href;
  } catch {
    return "./verify.html?code=" + encodeURIComponent(codeOf(c));
  }
}
function qrSvg(url) {
  try {
    const q = qrcode(0, "M");
    q.addData(String(url || ""));
    q.make();
    return `<span class="cv2-qr">${q.createSvgTag({ cellSize: 4, margin: 0, scalable: true })}</span>`;
  } catch (_) {
    const u = encodeURIComponent(url || "");
    return `<img class="cv2-qr" alt="Verify QR" src="https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=0&data=${u}" />`;
  }
}
function absUrl(p) { try { return new URL(p, window.location.href).href; } catch { return p; } }
function ymdDate(v) {
  try {
    if (!v) return null;
    if (v.toDate) return v.toDate();
    if (typeof v.seconds === "number") return new Date(v.seconds * 1000);
    const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
    const d = new Date(v); return isNaN(d) ? null : d;
  } catch { return null; }
}
export function courseDatesText(start, end) {
  const a = ymdDate(start), b = ymdDate(end);
  const f = (d, y) => d.toLocaleDateString("en-US", y ? { month: "short", day: "numeric", year: "numeric" } : { month: "short", day: "numeric" });
  if (a && b) return (a.getFullYear() === b.getFullYear() ? f(a, false) : f(a, true)) + " – " + f(b, true);
  if (a) return "From " + f(a, true);
  return "";
}
/** "20 hours · 10 sessions" from a course document, when the information exists. */
export function courseDurationText(course) {
  const c = course || {};
  const n = Number(c.sessionCount ?? c.totalSessions ?? (typeof c.sessions === "number" ? c.sessions : NaN));
  let hours = Number(c.totalHours ?? c.hours ?? NaN);
  const t = String(c.sessionTime || "").split(/\s*[-–]\s*/);
  const hm = (x) => { const m = String(x || "").match(/^(\d{1,2}):(\d{2})/); return m ? Number(m[1]) + Number(m[2]) / 60 : NaN; };
  const per = hm(t[1]) - hm(t[0]);
  if (!Number.isFinite(hours) && Number.isFinite(n) && n > 0 && Number.isFinite(per) && per > 0) hours = Math.round(n * per * 10) / 10;
  const parts = [];
  if (Number.isFinite(hours) && hours > 0) parts.push(hours + " hours");
  if (Number.isFinite(n) && n > 0) parts.push(n + " sessions");
  if (!parts.length && c.duration) parts.push(String(c.duration));
  return parts.join(" · ");
}
/** Add course details (dates, duration, trainers, topics) to a certificate for display. */
export function withCourseDetails(cert, course) {
  const c = course || {};
  const tr = Array.isArray(cert?.trainerNames) && cert.trainerNames.length ? cert.trainerNames : (Array.isArray(c.trainerNames) && c.trainerNames.length ? c.trainerNames : (c.trainerName ? [c.trainerName] : []));
  return {
    ...cert,
    courseTitle: cert?.courseTitle || c.title || cert?.courseId,
    courseDates: cert?.courseDates || courseDatesText(c.startDate || c.start, c.endDate || c.end),
    durationText: cert?.durationText || courseDurationText(c),
    trainerNames: tr,
    topics: Array.isArray(cert?.topics) && cert.topics.length ? cert.topics : (Array.isArray(c.topics) ? c.topics : [])
  };
}

export const DIRECTOR_NAME = "Abbas Alattar";
export const DIRECTOR_TITLE = "Academy Director";

export const CERT_CSS = `
  @import url("https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Playfair+Display:wght@600;700&family=Great+Vibes&display=swap");
  @page { size: A4 landscape; margin: 0; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; box-sizing: border-box; }
  html, body { margin: 0; background: #F1F5F9; }
  .cv2-stage { min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px; background: #F1F5F9; }
  .cv2-page { width: 297mm; height: 210mm; overflow: hidden; background: #FFFFFF; position: relative; font-family: Inter, Arial, sans-serif; color: #0F2747; box-shadow: 0 18px 40px rgba(15,39,71,.14); }
  .cv2-fr { position: absolute; inset: 9mm; border: 1.2px solid #C9A227; border-radius: 3mm; }
  .cv2-fr2 { position: absolute; inset: 11mm; border: .5px solid #E7D7A1; border-radius: 2mm; }
  .cv2-cn { position: absolute; width: 16mm; height: 16mm; border-color: #0F2747; border-style: solid; }
  .cv2-c1 { top: 7mm; left: 7mm; border-width: 2.5px 0 0 2.5px; } .cv2-c2 { top: 7mm; right: 7mm; border-width: 2.5px 2.5px 0 0; }
  .cv2-c3 { bottom: 7mm; left: 7mm; border-width: 0 0 2.5px 2.5px; } .cv2-c4 { bottom: 7mm; right: 7mm; border-width: 0 2.5px 2.5px 0; }
  .cv2-wm { position: absolute; left: 50%; top: 52%; transform: translate(-50%, -50%); width: 150mm; opacity: .045; }
  .cv2-in { position: absolute; inset: 16mm 22mm 14mm; display: flex; flex-direction: column; align-items: center; text-align: center; }
  .cv2-top { width: 100%; display: flex; justify-content: space-between; align-items: flex-start; }
  .cv2-brand { display: flex; align-items: center; gap: 8px; font-weight: 700; font-size: 22px; letter-spacing: -.03em; color: #0F2747; }
  .cv2-brand svg { width: 40px; height: 22px; } .cv2-brand b { color: #06B6D4; }
  .cv2-id { text-align: right; font-size: 8.5px; letter-spacing: .12em; text-transform: uppercase; color: #64748B; }
  .cv2-id div { font: 600 11.5px ui-monospace, Menlo, monospace; letter-spacing: .04em; color: #0F2747; margin-top: 3px; }
  .cv2-lab { margin: 11mm 0 0; font: 600 11px Inter, Arial, sans-serif; letter-spacing: .38em; text-transform: uppercase; color: #A07D12; }
  .cv2-ttl { margin: 2mm 0 0; font: 700 34px "Playfair Display", Georgia, serif; color: #0F2747; }
  .cv2-g { margin: 5mm 0 0; font-size: 13px; color: #64748B; }
  .cv2-nm { margin: 2mm 0 0; font: 600 50px "Playfair Display", Georgia, serif; color: #0F2747; line-height: 1.1; }
  .cv2-ul { width: 70mm; height: 2px; margin: 2mm auto 0; background: linear-gradient(90deg, transparent, #C9A227, transparent); }
  .cv2-course { margin: 2mm 0 0; font: 700 22px Inter, Arial, sans-serif; color: #1D4ED8; max-width: 210mm; }
  .cv2-facts { display: flex; margin: 8mm 0 0; border: 1px solid #E2E8F0; border-radius: 10px; overflow: hidden; background: rgba(255,255,255,.85); }
  .cv2-facts div { padding: 7px 18px; border-right: 1px solid #E2E8F0; font-size: 9px; letter-spacing: .1em; text-transform: uppercase; color: #64748B; }
  .cv2-facts div:last-child { border-right: 0; }
  .cv2-facts b { display: block; font: 600 12px Inter, Arial, sans-serif; letter-spacing: 0; text-transform: none; color: #0F2747; margin-top: 2px; }
  .cv2-topics { margin: 5mm 0 0; font-size: 11px; color: #475569; max-width: 220mm; }
  .cv2-topics span { color: #A07D12; margin: 0 6px; }
  .cv2-bot { margin-top: auto; width: 100%; display: grid; grid-template-columns: 1fr auto 1fr; align-items: end; gap: 10mm; }
  .cv2-sig { text-align: left; }
  .cv2-sigimg { display: block; height: 16mm; max-width: 62mm; object-fit: contain; object-position: left bottom; }
  .cv2-sigtxt { font: 400 30px "Great Vibes", cursive; color: #0F2747; line-height: 1; height: 30px; }
  .cv2-line { width: 58mm; border-top: 1px solid #0F2747; margin-top: 2mm; }
  .cv2-sig p { margin: 2mm 0 0; font-size: 11px; font-weight: 600; }
  .cv2-sig small { display: block; font-size: 9px; letter-spacing: .1em; text-transform: uppercase; color: #64748B; margin-top: 1px; }
  .cv2-seal { width: 34mm; height: 34mm; display: block; }
  .cv2-qrw { display: flex; justify-content: flex-end; align-items: flex-end; gap: 10px; }
  .cv2-qr { display: block; width: 22mm; height: 22mm; padding: 1.5mm; border: 1px solid #E2E8F0; border-radius: 6px; background: #fff; }
  .cv2-qr svg { width: 100%; height: 100%; display: block; }
  .cv2-qrw p { margin: 0; font-size: 9px; letter-spacing: .08em; text-transform: uppercase; color: #64748B; text-align: right; line-height: 1.6; }
  .cv2-qrw p b { display: block; font: 600 11px Inter, Arial, sans-serif; letter-spacing: 0; text-transform: none; color: #0F2747; }
  .cv2-foot { margin: 3mm 0 0; font-size: 8.5px; color: #94A3B8; }
  @media print { html, body, .cv2-stage { background: #FFFFFF; padding: 0; min-height: 0; } .cv2-page { box-shadow: none; } }
`;

const WAVE = (stroke, w) => `<path d="M2 11c3-8 7-8 10 0s7 8 10 0 7-8 10 0 4 6 6 0" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round"/>`;
let sealN = 0;
function sealSvg(year) {
  const id = "cv2cp" + (++sealN);
  return `<svg class="cv2-seal" viewBox="0 0 120 120" aria-hidden="true"><defs><path id="${id}" d="M60,60 m-44,0 a44,44 0 1,1 88,0 a44,44 0 1,1 -88,0"/></defs>
    <circle cx="60" cy="60" r="57" fill="#C9A227"/><circle cx="60" cy="60" r="52" fill="none" stroke="#fff" stroke-width="1.2" stroke-dasharray="2 2.5"/>
    <circle cx="60" cy="60" r="36" fill="#0F2747"/>
    <text font-family="Inter, Arial, sans-serif" font-size="8.6" font-weight="700" letter-spacing="1" fill="#fff"><textPath href="#${id}" textLength="272" lengthAdjust="spacing">GHZ ACADEMY • CERTIFIED • VERIFIED •</textPath></text>
    <path d="M42 60c3-8 6-8 9 0s6 8 9 0 6-8 9 0 4 6 6 0" stroke="#06B6D4" stroke-width="3" fill="none" stroke-linecap="round"/>
    ${year ? `<text x="60" y="80" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="7" font-weight="700" fill="#E7D7A1" letter-spacing="1">${esc(year)}</text>` : ""}
  </svg>`;
}

export function renderCertificate(certData) {
  const c = certData || {};
  const name = String(c.studentName || "Student");
  const title = String(c.courseTitle || "Course");
  const code = codeOf(c);
  const date = whenCert(c.issuedAt);
  const vurl = verifyUrl(c);
  const year = (() => { const d = ymdDate(c.issuedAt); return d ? String(d.getFullYear()) : ""; })();
  const tr = Array.isArray(c.trainerNames) ? c.trainerNames.filter(Boolean) : [];
  const facts = [
    c.durationText ? ["Duration", c.durationText] : null,
    c.courseDates ? ["Course dates", c.courseDates] : null,
    tr.length ? ["Trainer" + (tr.length > 1 ? "s" : ""), tr.join(", ")] : null
  ].filter(Boolean);
  const topics = Array.isArray(c.topics) ? c.topics.map((x) => String(x || "").trim()).filter(Boolean).slice(0, 5) : [];
  const sig = absUrl("./director-signature.png?v=1");
  return `<div class="cv2-page">
    <div class="cv2-fr"></div><div class="cv2-fr2"></div>
    <span class="cv2-cn cv2-c1"></span><span class="cv2-cn cv2-c2"></span><span class="cv2-cn cv2-c3"></span><span class="cv2-cn cv2-c4"></span>
    <svg class="cv2-wm" viewBox="0 0 40 22" fill="none" aria-hidden="true">${WAVE("#0F2747", 2.6)}</svg>
    <div class="cv2-in">
      <div class="cv2-top">
        <div class="cv2-brand" aria-label="GHz Academy"><svg viewBox="0 0 40 22" fill="none" aria-hidden="true">${WAVE("#06B6D4", 2.6)}</svg>GHz <b>Academy</b></div>
        <div class="cv2-id">Certificate ID<div>${esc(code)}</div></div>
      </div>
      <p class="cv2-lab">Telecom Engineering Academy</p>
      <p class="cv2-ttl">Certificate of Completion</p>
      <p class="cv2-g">This is to certify that</p>
      <p class="cv2-nm">${esc(name)}</p>
      <div class="cv2-ul"></div>
      <p class="cv2-g">has successfully completed the professional training course</p>
      <p class="cv2-course">${esc(title)}</p>
      ${facts.length ? `<div class="cv2-facts">${facts.map((f) => `<div>${esc(f[0])}<b>${esc(f[1])}</b></div>`).join("")}</div>` : ""}
      ${topics.length ? `<p class="cv2-topics">${topics.map(esc).join("<span>◆</span>")}</p>` : ""}
      <div class="cv2-bot">
        <div class="cv2-sig">
          <img class="cv2-sigimg" src="${esc(sig)}" alt="Signature" onerror="this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.style.display='block';" />
          <div class="cv2-sigtxt" style="display:none">${esc(DIRECTOR_NAME)}</div>
          <div class="cv2-line"></div><p>${esc(DIRECTOR_NAME)}</p><small>${esc(DIRECTOR_TITLE)}</small>
        </div>
        ${sealSvg(year)}
        <div class="cv2-qrw"><p>Scan to verify<b>ghzacademy.com/verify</b>${date ? "Issued " + esc(date) : ""}</p>${qrSvg(vurl)}</div>
      </div>
      <p class="cv2-foot">This certificate can be verified online at ghzacademy.com/verify using the certificate ID above.</p>
    </div>
  </div>`;
}

export function printCertificateHtml(c, doPrint) {
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"/><title>Certificate — ${esc(c?.studentName || "GHz Academy")}</title>
<link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@600;700&family=Inter:wght@400;500;600;700&family=Great+Vibes&display=swap" rel="stylesheet" />
<style>${CERT_CSS}</style></head><body>
  <div class="cv2-stage">${renderCertificate(c)}</div>
  <script>
    function go(){ ${doPrint ? "try { window.print(); } catch(e) {}" : ""} }
    function wait(){
      var fonts = (document.fonts && document.fonts.ready) ? document.fonts.ready : Promise.resolve();
      fonts.then(function(){ setTimeout(go, 50); });
    }
    window.onload = wait;
  <\/script>
</body></html>`;
}

export function openCertificateTab(c, doPrint) {
  const w = window.open("", "_blank");
  if (!w) return null;
  w.document.open();
  w.document.write(printCertificateHtml(c, doPrint));
  w.document.close();
  return w;
}
