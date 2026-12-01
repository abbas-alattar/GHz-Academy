import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-auth.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";
import { auth, db } from "./firebase-config.js?v=auth10";
import { formatSchedule } from "./DeliveryDays.js";
import { stableReceiptNo } from "./ReceiptPdf.js?v=stu22";

const esc = (s) => String(s ?? "").replace(/&/g,"&"+"amp;").replace(/</g,"&"+"lt;").replace(/"/g,"&"+"quot;");

function tsMs(v) {
  try {
    if (!v) return 0;
    if (v.toMillis) return v.toMillis();
    if (v.toDate) return v.toDate().getTime();
    const t = new Date(v).getTime();
    return isNaN(t) ? 0 : t;
  } catch { return 0; }
}
function isDateOnly(v) {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v.trim());
}
function fmtDate(v) {
  const ms = tsMs(v);
  if (!ms) return "";
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, "0");
  return p(d.getDate()) + "/" + p(d.getMonth() + 1) + "/" + d.getFullYear();
}
function unpackPay(r) {
  const raw = String(r?.paymentRef || "").trim();
  let conf = "", ghz = String(r?.paymentReference || r?.transferRef || "").trim(), at = "";
  if (raw.startsWith("{")) {
    try {
      const o = JSON.parse(raw);
      conf = String(o.conf || "");
      ghz = String(o.ghz || ghz);
      at = String(o.at || "");
    } catch (_) {}
  } else if (raw) conf = raw;
  return { conf, ghz, at };
}
function methodName(r) {
  const lab = String(r?.paymentMethod || "").trim();
  const l = lab.toLowerCase();
  if (/western|wu/.test(l)) return "Western Union";
  if (/whish/.test(l)) return "Whish Money";
  if (/omt/.test(l)) return "OMT";
  if (/payoneer/.test(l)) return "Payoneer";
  if (!lab) return "";
  return lab.replace(/\w\S*/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
}
function methodLogoSrc(r) {
  const n = methodName(r).toLowerCase();
  if (/western/.test(n)) return "./pay-wu.png";
  if (/whish/.test(n)) return "./pay-whish.png";
  if (/omt/.test(n)) return "./pay-omt.png";
  if (/payoneer/.test(n)) return "./pay-payoneer.png";
  return "";
}
function issueAndPay(r) {
  const created = tsMs(r.createdAt);
  const issueMs = tsMs(r.confirmedAt) || tsMs(r.paymentSubmittedAt) || tsMs(unpackPay(r).at) || tsMs(r.paymentDate) || Date.now();
  let payMs = tsMs(r.paymentSubmittedAt);
  if (!payMs) {
    const p = unpackPay(r).at;
    if (p && !isDateOnly(p)) payMs = tsMs(p);
  }
  const issue = fmtDate(issueMs) || fmtDate(Date.now());
  let pay = payMs ? fmtDate(payMs) : "";
  if (payMs && created && payMs < created) pay = "";
  return { issue, pay };
}

function showMsg(html) {
  document.getElementById("rcRoot").innerHTML = `<div class="rc-msg">${html}</div>`;
}

function paint(r, course, profile, user) {
  const free = !(Number(r.amount) > 0);
  const no = stableReceiptNo(r);
  const pay = unpackPay(r);
  const dates = issueAndPay(r);
  const name = r.studentName || profile?.name || user?.displayName || "Student";
  const email = r.studentEmail || profile?.email || user?.email || "";
  const phone = r.phone || profile?.phone || "";
  const sid = r.studentId || profile?.studentId || "";
  const title = r.courseTitle || course?.title || "Course";
  const sch = course ? formatSchedule(course) : { daysLine: "", timeLine: "" };
  const trainers = Array.isArray(course?.trainerNames) ? course.trainerNames.join(", ") : String(course?.trainerName || "");
  const amt = free ? "Free" : (Number(r.amount) || 0) + " " + (r.currency || "USD");
  const discount = Number(r.discount);
  const hasDisc = Number.isFinite(discount) && discount > 0;
  const method = methodName(r) || (free ? "No payment needed" : "");
  const methodLogo = free ? "" : methodLogoSrc(r);
  const meta = [sch.daysLine, sch.timeLine, trainers].filter(Boolean).join(" · ");
  const data = { free, no, name, email, phone, sid, title, meta, amt, hasDisc, discount, method, methodLogo, pay, dates, currency: r.currency || "USD" };

  const kv = (k, v, cls) => v ? `<div class="rc-row"><dt>${esc(k)}</dt><dd${cls ? ` class="${cls}"` : ""}>${v}</dd></div>` : "";
  const CHECK = '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5 10 17.5 19 7"/></svg>';
  const CAP = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 8.5 12 4l10 4.5-10 4.5z"/><path d="M6 10.5V15c0 1.7 2.7 3 6 3s6-1.3 6-3v-4.5"/></svg>';
  const paidOn = dates.pay || dates.issue;
  const heroSub = free ? "Enrollment confirmed on " + paidOn : "Paid on " + paidOn + (method ? " · via " + method : "");
  document.getElementById("rcRoot").innerHTML = `
    <div class="rc-bar">
      <a class="rc-back" href="${window.__rcAdmin ? "./admin.html#registrations" : "./student.html#regs"}">← ${window.__rcAdmin ? "Registrations" : "My registrations"}</a>
      <div class="rc-acts">
        <button type="button" class="rc-pr" id="rcPr">Print</button>
        <button type="button" class="rc-dl" id="rcDl">Download PDF</button>
      </div>
    </div>
    <article class="rc-page" id="rcPage">
      <header class="rc-hd">
        <img class="rc-logo" src="./report-logo.png" alt="GHz Academy">
        <div class="rc-hr">
          <span class="rc-kind">${free ? "Enrollment receipt" : "Payment receipt"}</span>
          <b class="rc-no">${esc(no)}</b>
          <span class="rc-issued">Issued ${esc(dates.issue)}</span>
        </div>
      </header>
      <div class="rc-accent"></div>
      <section class="rc-hero">
        <div class="rc-check">${CHECK}</div>
        <div class="rc-amt">
          <small>${free ? "Course fee" : "Amount paid"}</small>
          <strong>${esc(amt)}</strong>
          <span>${esc(heroSub)}</span>
        </div>
        <span class="rc-status">${free ? "Confirmed" : "Paid in full"}</span>
      </section>
      <div class="rc-cols">
        <section class="rc-card">
          <h3>Billed to</h3>
          <dl>
            ${kv("Name", esc(name))}
            ${kv("Student ID", esc(sid), "mono")}
            ${kv("Email", esc(email))}
            ${kv("Phone", esc(phone))}
          </dl>
        </section>
        <section class="rc-card">
          <h3>Payment details</h3>
          <dl>
            ${kv("Method", method ? `<span class="rc-meth">${methodLogo ? `<img src="${esc(methodLogo)}" alt="">` : ""}${esc(method)}</span>` : "")}
            ${kv("Reference", esc(pay.ghz), "mono")}
            ${kv("Confirmation no.", esc(pay.conf), "mono")}
            ${kv("Payment date", esc(dates.pay))}
            ${kv("Status", `<span class="rc-pill">${free ? "Enrollment confirmed" : "Paid in full"}</span>`)}
          </dl>
        </section>
      </div>
      <section class="rc-sum">
        <h3>Summary</h3>
        <div class="rc-item">
          <span class="rc-ico">${CAP}</span>
          <div class="rc-it"><b>${esc(title)}</b>${meta ? `<p>${esc(meta)}</p>` : ""}</div>
          <span class="rc-ia">${esc(amt)}</span>
        </div>
        <div class="rc-tots">
          <div><span>Subtotal</span><span>${esc(amt)}</span></div>
          ${hasDisc ? `<div><span>Discount</span><span>−${esc(discount + " " + (r.currency || "USD"))}</span></div>` : ""}
          <div class="grand"><span>Total ${free ? "" : "paid"}</span><span>${esc(amt)}</span></div>
        </div>
      </section>
      <p class="rc-note">This receipt confirms your ${free ? "enrollment" : "payment and your enrollment"} at GHz Academy. Please keep it for your records.</p>
      <footer class="rc-ft">
        <div><b>Thank you for choosing GHz Academy</b><span>WhatsApp +961 76 908 224 · ghzacademy.com</span></div>
        <span>${esc(no)} · Page 1 of 1</span>
      </footer>
    </article>`;
  document.getElementById("rcPr").onclick = () => window.print();
  document.getElementById("rcDl").onclick = () => downloadPdf(data);
}
async function pngData(src, type) {
  const img = new Image();
  img.crossOrigin = "anonymous";
  await new Promise((ok, err) => { img.onload = ok; img.onerror = err; img.src = src; });
  const c = document.createElement("canvas");
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  c.getContext("2d").drawImage(img, 0, 0);
  return { data: c.toDataURL(type || "image/png", 0.92), nw: img.naturalWidth, nh: img.naturalHeight, fmt: type === "image/jpeg" ? "JPEG" : "PNG" };
}
async function downloadPdf(d) {
  const JsPDF = window.jspdf?.jsPDF;
  if (!JsPDF) return;
  const doc = new JsPDF({ unit: "pt", format: "a4" });
  const W = 595.28, H = 841.89, M = 36, CW = W - 2 * M;
  const navy = [15, 39, 71], mut = [100, 116, 139], ink = [15, 23, 42], line = [226, 232, 240];
  const col = (c) => doc.setTextColor(c[0], c[1], c[2]);
  // Header band + accent
  doc.setFillColor(...navy); doc.rect(0, 0, W, 86, "F");
  doc.setFillColor(46, 200, 255); doc.rect(0, 86, W / 2, 4, "F");
  doc.setFillColor(37, 99, 235); doc.rect(W / 2, 86, W / 2, 4, "F");
  try {
    const logo = await pngData("./report-logo.png", "image/jpeg");
    const lh = 34, lw = lh * (logo.nw / logo.nh);
    doc.addImage(logo.data, "JPEG", M - 6, (86 - lh) / 2, lw, lh);
  } catch (_) {}
  doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(125, 211, 252);
  doc.text((d.free ? "ENROLLMENT RECEIPT" : "PAYMENT RECEIPT"), W - M, 32, { align: "right" });
  doc.setFontSize(15); doc.setTextColor(255, 255, 255);
  doc.text(d.no, W - M, 51, { align: "right" });
  doc.setFont("helvetica", "normal"); doc.setFontSize(9.5); doc.setTextColor(191, 219, 254);
  doc.text("Issued " + d.dates.issue, W - M, 66, { align: "right" });

  // Hero
  let y = 112;
  doc.setFillColor(236, 253, 245); doc.setDrawColor(209, 250, 229); doc.setLineWidth(1);
  doc.roundedRect(M, y, CW, 78, 12, 12, "FD");
  doc.setFillColor(22, 163, 74); doc.circle(M + 40, y + 39, 20, "F");
  doc.setDrawColor(255, 255, 255); doc.setLineWidth(3.2);
  doc.lines([[6, 6], [12, -13]], M + 31, y + 39, [1, 1], "S", false);
  doc.setFont("helvetica", "bold"); doc.setFontSize(8.5); doc.setTextColor(21, 128, 61);
  doc.text(d.free ? "COURSE FEE" : "AMOUNT PAID", M + 74, y + 24);
  doc.setFontSize(24); col(navy); doc.text(d.amt, M + 74, y + 50);
  doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(71, 85, 105);
  const paidOn = d.dates.pay || d.dates.issue;
  doc.text(d.free ? "Enrollment confirmed on " + paidOn : "Paid on " + paidOn + (d.method ? "  ·  via " + d.method : ""), M + 74, y + 66);
  const st = d.free ? "CONFIRMED" : "PAID IN FULL";
  doc.setFont("helvetica", "bold"); doc.setFontSize(8.5);
  const sw = doc.getTextWidth(st) + 22;
  doc.setFillColor(22, 163, 74); doc.roundedRect(W - M - 16 - sw, y + 29, sw, 20, 10, 10, "F");
  doc.setTextColor(255, 255, 255); doc.text(st, W - M - 16 - sw / 2, y + 42, { align: "center" });

  // Two detail cards
  y += 96;
  const billed = [["Name", d.name], ["Student ID", d.sid], ["Email", d.email], ["Phone", d.phone]].filter((x) => x[1]);
  const pays = [["Method", d.method, d.methodLogo], ["Reference", d.pay.ghz], ["Confirmation no.", d.pay.conf], ["Payment date", d.dates.pay], ["Status", d.free ? "Enrollment confirmed" : "Paid in full"]].filter((x) => x[1]);
  const rows = Math.max(billed.length, pays.length, 1);
  const ch = 34 + rows * 24, cw = (CW - 14) / 2;
  const card = async (x, title, list) => {
    doc.setDrawColor(...line); doc.setLineWidth(1); doc.setFillColor(255, 255, 255);
    doc.roundedRect(x, y, cw, ch, 12, 12, "FD");
    doc.setFont("helvetica", "bold"); doc.setFontSize(8.5); col(mut);
    doc.text(title.toUpperCase(), x + 14, y + 22);
    for (let i = 0; i < list.length; i++) {
      const ry = y + 46 + i * 24;
      if (i) { doc.setDrawColor(241, 245, 249); doc.line(x + 14, ry - 15, x + cw - 14, ry - 15); }
      doc.setFont("helvetica", "normal"); doc.setFontSize(9.5); col(mut);
      doc.text(list[i][0], x + 14, ry);
      const isStatus = list[i][0] === "Status";
      doc.setFont("helvetica", "bold"); doc.setFontSize(10);
      let val = String(list[i][1]);
      const maxW = cw - 28 - doc.getTextWidth(list[i][0]) - 14;
      while (doc.getTextWidth(val) > maxW && val.length > 4) val = val.slice(0, -2);
      if (val !== String(list[i][1])) val = val.slice(0, -1) + "…";
      if (isStatus) {
        const pw = doc.getTextWidth(val) + 16;
        doc.setFillColor(220, 252, 231); doc.roundedRect(x + cw - 14 - pw, ry - 11, pw, 16, 8, 8, "F");
        doc.setTextColor(21, 128, 61); doc.setFontSize(9); doc.text(val, x + cw - 14 - pw / 2, ry, { align: "center" });
      } else {
        col(navy); doc.text(val, x + cw - 14, ry, { align: "right" });
        if (list[i][2]) {
          try { const ml = await pngData(list[i][2]); const mh = 15, mw = mh * (ml.nw / ml.nh);
            doc.addImage(ml.data, "PNG", x + cw - 14 - doc.getTextWidth(val) - mw - 6, ry - 11, mw, mh); } catch (_) {}
        }
      }
    }
  };
  await card(M, "Billed to", billed);
  await card(M + cw + 14, "Payment details", pays);

  // Summary
  y += ch + 26;
  doc.setFont("helvetica", "bold"); doc.setFontSize(8.5); col(mut); doc.text("SUMMARY", M, y);
  y += 10;
  doc.setFillColor(248, 250, 252); doc.setDrawColor(...line);
  doc.roundedRect(M, y, CW, 58, 12, 12, "FD");
  doc.setFillColor(219, 234, 254); doc.roundedRect(M + 14, y + 13, 32, 32, 8, 8, "F");
  doc.setDrawColor(29, 78, 216); doc.setLineWidth(1.6);
  doc.lines([[11, -5], [11, 5], [-11, 5], [-11, -5]], M + 19, y + 27, [1, 1], "S", true);
  doc.line(M + 24, y + 30, M + 24, y + 36); doc.line(M + 36, y + 30, M + 36, y + 36);
  doc.setFont("helvetica", "bold"); doc.setFontSize(11.5); col(navy);
  let tt = String(d.title); while (doc.getTextWidth(tt) > CW - 190 && tt.length > 4) tt = tt.slice(0, -2);
  doc.text(tt + (tt !== String(d.title) ? "…" : ""), M + 58, y + (d.meta ? 26 : 33));
  if (d.meta) { doc.setFont("helvetica", "normal"); doc.setFontSize(9); col(mut); doc.text(String(d.meta).slice(0, 80), M + 58, y + 41); }
  doc.setFont("helvetica", "bold"); doc.setFontSize(11.5); col(navy); doc.text(d.amt, W - M - 16, y + 33, { align: "right" });

  // Totals
  y += 78;
  const tx = W - M - 210;
  doc.setFont("helvetica", "normal"); doc.setFontSize(10.5); doc.setTextColor(71, 85, 105);
  doc.text("Subtotal", tx + 8, y); doc.text(d.amt, W - M - 8, y, { align: "right" });
  if (d.hasDisc) { y += 18; doc.text("Discount", tx + 8, y); doc.text("-" + d.discount + " " + d.currency, W - M - 8, y, { align: "right" }); }
  y += 14;
  doc.setFillColor(...navy); doc.roundedRect(tx, y, 210, 34, 10, 10, "F");
  doc.setFont("helvetica", "bold"); doc.setFontSize(13); doc.setTextColor(255, 255, 255);
  doc.text(d.free ? "Total" : "Total paid", tx + 14, y + 22); doc.text(d.amt, W - M - 14, y + 22, { align: "right" });

  y += 62;
  doc.setFont("helvetica", "normal"); doc.setFontSize(9.5); col(mut);
  doc.text("This receipt confirms your " + (d.free ? "enrollment" : "payment and your enrollment") + " at GHz Academy. Please keep it for your records.", M, y);

  // Footer
  doc.setFillColor(251, 252, 254); doc.rect(0, H - 58, W, 58, "F");
  doc.setDrawColor(...line); doc.setLineWidth(1); doc.line(0, H - 58, W, H - 58);
  doc.setFont("helvetica", "bold"); doc.setFontSize(10); col(navy); doc.text("Thank you for choosing GHz Academy", M, H - 34);
  doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); col(mut);
  doc.text("WhatsApp +961 76 908 224  ·  ghzacademy.com", M, H - 20);
  doc.text(d.no + "  ·  Page 1 of 1", W - M, H - 20, { align: "right" });
  doc.save("GHz-Receipt-" + d.no + ".pdf");
}
async function boot() {
  const id = decodeURIComponent((location.hash || "").replace(/^#/, "")).trim();
  if (!id) {
    showMsg("<p>This receipt link is missing.</p><p><a href=\"./student.html#regsv2\">Back to registrations</a></p>");
    return;
  }
  onAuthStateChanged(auth, async (user) => {
    if (!user) {
      location.href = "./login.html?next=" + encodeURIComponent("./receipt.html#" + id);
      return;
    }
    try {
      const snap = await getDoc(doc(db, "registrations", id));
      if (!snap.exists()) {
        showMsg("<p>We could not find this receipt.</p><p><a href=\"./student.html#regsv2\">Back to registrations</a></p>");
        return;
      }
      const r = { id: snap.id, ...snap.data() };
      let isAdmin = false;
      if (r.uid !== user.uid) {
        try { const me = await getDoc(doc(db, "users", user.uid)); isAdmin = me.exists() && me.data().role === "admin"; } catch (_) {}
      }
      window.__rcAdmin = isAdmin;
      if (r.uid !== user.uid && !isAdmin) {
        showMsg("<p>This receipt belongs to another student.</p><p><a href=\"./student.html#regsv2\">Back to registrations</a></p>");
        return;
      }
      let course = {};
      let profile = {};
      try {
        if (r.courseId) {
          const cs = await getDoc(doc(db, "courses", r.courseId));
          if (cs.exists()) course = cs.data();
        }
      } catch (_) {}
      try {
        const us = await getDoc(doc(db, "users", r.uid || user.uid));
        if (us.exists()) profile = us.data();
      } catch (_) {}
      paint(r, course, profile, user);
    } catch (_) {
      showMsg("<p>We could not open this receipt.</p><p><a href=\"./student.html#regsv2\">Back to registrations</a></p>");
    }
  });
}
boot();
