import { db, auth } from "./firebase-config.js?v=auth10";
import { doc, getDoc, getDocs, collection, query, where, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";
import { kindFrom } from "./gradeCalc.js?v=r4qg";

const SOURCES = [
  { id: "manual", label: "Manual (trainer enters)" },
  { id: "attendance", label: "Attendance (auto)" },
  { id: "homework", label: "Homework (auto)" },
  { id: "quiz", label: "Quiz (auto)" }
];
const normSource = (c) => kindFrom(typeof c === "string" ? { source: c } : c);
const defaults = () => [
  { id: "c1", title: "Attendance", weight: 10, source: "attendance" },
  { id: "c2", title: "Homeworks", weight: 20, source: "homework" },
  { id: "c3", title: "Quizzes", weight: 15, source: "quiz" },
  { id: "c4", title: "Midterm Exam", weight: 20, source: "manual" },
  { id: "c5", title: "Final", weight: 25, source: "manual" },
  { id: "c6", title: "Project", weight: 10, source: "manual" }
];
const hues = ["#0e3a5d","#2563eb","#2EC8FF","#0f766e","#7c3aed","#d97706"];
const esc = (s) => String(s ?? "").replace(/&/g,"&"+"amp;").replace(/</g,"&"+"lt;").replace(/"/g,"&"+"quot;");

function nextId(rows) {
  let n = 1;
  const used = new Set(rows.map((r) => r.id));
  while (used.has("c" + n)) n += 1;
  return "c" + n;
}

const SRC_INFO = {
  manual: { label: "Manual", hint: "Trainer enters the mark" },
  attendance: { label: "Attendance", hint: "From attendance records" },
  homework: { label: "Homework", hint: "Average of homework grades" },
  quiz: { label: "Quizzes", hint: "Average of quiz scores" }
};
const PALETTE = ["#2563EB", "#2EC8FF", "#16A34A", "#7C3AED", "#F59E0B", "#EC4899", "#0E7490", "#DC2626"];
function ensureGdCss() {
  if (document.getElementById("gd2-css")) return;
  const l = document.createElement("link"); l.id = "gd2-css"; l.rel = "stylesheet"; l.href = "./GradeDistribution.css?v=1"; document.head.appendChild(l);
}

export function openGradeDistribution(course, toast) {
  if (!course?.id) return;
  ensureGdCss();
  document.querySelectorAll(".gd2-dim").forEach((x) => x.remove());
  const wrap = document.createElement("div");
  wrap.className = "gd2-dim";
  wrap.innerHTML = `<div class="gd2" role="dialog" aria-modal="true" aria-label="Grade distribution"><div class="gd2-load"><span></span><span></span><span></span></div></div>`;
  document.body.appendChild(wrap);
  const box = wrap.querySelector(".gd2");
  let dirty = false;
  const close = async () => {
    if (dirty) { try { const m = await import("./dialogs.js?v=r2"); if (!await m.ask("Discard your changes to the grade distribution?")) return; } catch (_) {} }
    document.removeEventListener("keydown", onKey, true); wrap.remove();
  };
  const onKey = (ev) => { if (ev.key === "Escape" && !ev.target.closest?.("select")) { ev.preventDefault(); close(); } };
  document.addEventListener("keydown", onKey, true);
  wrap.addEventListener("mousedown", (ev) => { if (ev.target === wrap) close(); });
  const fail = (step, e) => {
    const code = (e && (e.code || e.message)) || e;
    box.innerHTML = `<div class="gd2-fail"><h3>This section could not load</h3><p>${esc(step)}: ${esc(code)}</p><button type="button" class="gd2-btn" data-x>Close</button></div>`;
    box.querySelector("[data-x]").onclick = close;
  };
  (async () => {
    let passMark = 60;
    let components = defaults();
    let origById = {};
    let hasSavedScores = false;
    let isNew = true;
    try {
      const snap = await getDoc(doc(db, "gradeSchemes", course.id));
      if (snap.exists()) {
        const d = snap.data();
        passMark = Number(d.passMark);
        if (!Number.isFinite(passMark)) passMark = 60;
        if (Array.isArray(d.components) && d.components.length) {
          isNew = false;
          components = d.components.map((c, i) => ({ id: c.id || ("c" + (i + 1)), title: c.title || "", weight: Number(c.weight) || 0, source: kindFrom(c) }));
          origById = Object.fromEntries(components.map((c) => [c.id, c.source]));
        }
      }
      try { const qs = await getDocs(query(collection(db, "gradeScores"), where("courseId", "==", course.id))); hasSavedScores = !qs.empty; } catch (_) { hasSavedScores = false; }
    } catch (e) { fail("gradeSchemes", e); return; }

    const total = () => components.reduce((n, c) => n + (Number(c.weight) || 0), 0);
    const autoDup = () => ["attendance", "homework", "quiz"].find((src) => components.filter((c) => c.source === src).length > 1);
    const color = (i) => PALETTE[i % PALETTE.length];
    const donut = () => {
      const R = 54, C = 2 * Math.PI * R; let off = 0;
      const t = Math.max(100, total());
      const arcs = components.map((c, i) => { const len = (Math.max(0, Number(c.weight) || 0) / t) * C; const a = `<circle r="${R}" cx="70" cy="70" fill="none" stroke="${color(i)}" stroke-width="18" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" />`; off += len; return a; }).join("");
      const tt = total();
      return `<svg viewBox="0 0 140 140" class="gd2-donut" aria-hidden="true"><circle r="${R}" cx="70" cy="70" fill="none" stroke="#EEF2F7" stroke-width="18"/><g transform="rotate(-90 70 70)">${arcs}</g><text x="70" y="66" text-anchor="middle" class="gd2-dt ${tt === 100 ? "ok" : "bad"}">${tt}%</text><text x="70" y="86" text-anchor="middle" class="gd2-ds">of 100</text></svg>`;
    };
    const status = () => {
      const t = total(), dup = autoDup(), noTitle = components.some((c) => !String(c.title || "").trim());
      if (!components.length) return { ok: false, msg: "Add at least one section" };
      if (dup) return { ok: false, msg: "Only one section can use " + SRC_INFO[dup].label };
      if (noTitle) return { ok: false, msg: "Every section needs a name" };
      if (t !== 100) return { ok: false, msg: t < 100 ? (100 - t) + "% left to assign" : (t - 100) + "% over 100, reduce some weights" };
      return { ok: true, msg: "Weights add up to 100%" };
    };
    const flippedList = () => components.filter((c) => { const was = origById[c.id]; return was && ((was === "manual") !== (c.source === "manual")); });

    const paintSummary = () => {
      const st = status();
      box.querySelector(".gd2-sum-chart").innerHTML = donut();
      box.querySelector(".gd2-legend").innerHTML = components.map((c, i) => `<li><i style="background:${color(i)}"></i><span>${esc(c.title || "Untitled")}</span><b>${Number(c.weight) || 0}%</b></li>`).join("");
      const s = box.querySelector(".gd2-state"); s.className = "gd2-state " + (st.ok ? "ok" : "bad"); s.textContent = (st.ok ? "✓ " : "") + st.msg;
      box.querySelector("[data-save]").disabled = !st.ok;
      const fl = flippedList();
      const w = box.querySelector(".gd2-warn");
      if (hasSavedScores && fl.length) { w.hidden = false; w.textContent = "Trainers already saved marks for this course. Changing manual/auto for " + fl.map((c) => c.title || c.id).join(", ") + " means those marks will be recalculated or ignored. Old stored scores are kept."; }
      else w.hidden = true;
      box.querySelectorAll(".gd2-row").forEach((row) => {
        const i = +row.dataset.i; const wv = Number(components[i].weight) || 0;
        row.querySelector(".gd2-bar i").style.width = Math.min(100, wv) + "%";
      });
      const pm = box.querySelector("#gdPass"); const pv = box.querySelector(".gd2-passv"); if (pv) pv.textContent = (Number(pm.value) || 0) + " / 100";
    };
    const paint = () => {
      box.innerHTML = `
        <header class="gd2-h">
          <div><small>Grade distribution${isNew ? " · new" : ""}</small><h2>${esc(course.title || "Course")}</h2></div>
          <div class="gd2-hacts"><button type="button" class="gd2-btn" data-x>Cancel</button><button type="button" class="gd2-btn pri" data-save>Save</button><button type="button" class="gd2-x" data-x aria-label="Close">×</button></div>
        </header>
        <div class="gd2-body">
          <div class="gd2-main">
            <div class="gd2-sec-h"><div><h3>Sections</h3><p>Each section's weight counts toward the final grade. Auto sections are calculated from the portal.</p></div>
              <div class="gd2-presets"><button type="button" class="gd2-btn sm" data-preset="default">Use template</button><button type="button" class="gd2-btn sm" data-preset="even">Split evenly</button></div></div>
            <div class="gd2-list">
              ${components.map((c, i) => `<div class="gd2-row" data-i="${i}">
                <span class="gd2-dot" style="background:${color(i)}"></span>
                <div class="gd2-name"><input data-title value="${esc(c.title)}" placeholder="Section name" aria-label="Section name" />
                  <div class="gd2-src" role="radiogroup" aria-label="Source">${Object.entries(SRC_INFO).map(([k, v]) => `<button type="button" data-src="${k}" class="${c.source === k ? "on" : ""}" title="${esc(v.hint)}" aria-pressed="${c.source === k}">${v.label}</button>`).join("")}</div></div>
                <div class="gd2-w"><button type="button" data-step="-5" aria-label="Decrease">−</button><input data-w type="number" min="0" max="100" value="${Number(c.weight) || 0}" aria-label="Weight" /><span>%</span><button type="button" data-step="5" aria-label="Increase">+</button></div>
                <div class="gd2-bar"><i style="background:${color(i)}"></i></div>
                <div class="gd2-ord"><button type="button" data-up ${i === 0 ? "disabled" : ""} aria-label="Move up">↑</button><button type="button" data-dn ${i === components.length - 1 ? "disabled" : ""} aria-label="Move down">↓</button><button type="button" data-rm class="rm" aria-label="Remove section">✕</button></div>
              </div>`).join("")}
            </div>
            <button type="button" class="gd2-add" data-add>+ Add section</button>
            <p class="gd2-warn" hidden></p>
          </div>
          <aside class="gd2-side">
            <div class="gd2-card"><h4>Overview</h4><div class="gd2-sum-chart"></div><p class="gd2-state"></p><ul class="gd2-legend"></ul></div>
            <div class="gd2-card"><h4>Pass mark</h4><p class="gd2-hint">Students at or above this final grade pass and can receive a certificate.</p>
              <div class="gd2-pass"><input id="gdPass" type="range" min="0" max="100" step="1" value="${passMark}" aria-label="Pass mark" /><b class="gd2-passv">${passMark} / 100</b></div></div>
            <div class="gd2-card gd2-help"><h4>How sources work</h4><ul>${Object.values(SRC_INFO).map((v) => `<li><b>${v.label}</b> · ${esc(v.hint)}</li>`).join("")}</ul><p class="gd2-hint">Each auto source can be used once.</p></div>
          </aside>
        </div>
        <p class="gd2-err" hidden></p>`;
      bind(); paintSummary();
    };
    const bind = () => {
      box.querySelectorAll("[data-x]").forEach((b) => b.onclick = close);
      box.querySelector("#gdPass").oninput = (ev) => { passMark = Number(ev.target.value); dirty = true; paintSummary(); };
      box.querySelectorAll(".gd2-row").forEach((row) => {
        const i = +row.dataset.i;
        row.querySelector("[data-title]").oninput = (ev) => { components[i].title = ev.target.value; dirty = true; paintSummary(); };
        const w = row.querySelector("[data-w]");
        w.oninput = () => { components[i].weight = Math.max(0, Math.min(100, Number(w.value) || 0)); dirty = true; paintSummary(); };
        row.querySelectorAll("[data-step]").forEach((b) => b.onclick = () => { components[i].weight = Math.max(0, Math.min(100, (Number(components[i].weight) || 0) + Number(b.dataset.step))); w.value = components[i].weight; dirty = true; paintSummary(); });
        row.querySelectorAll("[data-src]").forEach((b) => b.onclick = () => {
          const nxt = normSource(b.dataset.src);
          if (nxt !== "manual" && components.some((c, j) => j !== i && c.source === nxt)) { const er = box.querySelector(".gd2-err"); er.hidden = false; er.textContent = "Only one section can use " + SRC_INFO[nxt].label + "."; setTimeout(() => { er.hidden = true; }, 3500); return; }
          components[i].source = nxt; dirty = true; paint();
        });
        row.querySelector("[data-up]").onclick = () => { if (i) { [components[i - 1], components[i]] = [components[i], components[i - 1]]; dirty = true; paint(); } };
        row.querySelector("[data-dn]").onclick = () => { if (i < components.length - 1) { [components[i + 1], components[i]] = [components[i], components[i + 1]]; dirty = true; paint(); } };
        row.querySelector("[data-rm]").onclick = () => { components.splice(i, 1); dirty = true; paint(); };
      });
      box.querySelector("[data-add]").onclick = () => { components.push({ id: nextId(components), title: "", weight: Math.max(0, 100 - total()), source: "manual" }); dirty = true; paint(); setTimeout(() => { const ins = box.querySelectorAll("[data-title]"); ins[ins.length - 1]?.focus(); }, 30); };
      box.querySelectorAll("[data-preset]").forEach((b) => b.onclick = () => {
        if (b.dataset.preset === "default") components = defaults();
        else if (components.length) { const n = components.length, base = Math.floor(100 / n); components.forEach((c, j) => { c.weight = base + (j < 100 - base * n ? 1 : 0); }); }
        dirty = true; paint();
      });
      box.querySelector("[data-save]").onclick = async () => {
        if (!status().ok) return;
        const btn = box.querySelector("[data-save]"); btn.disabled = true; btn.textContent = "Saving…";
        try {
          await setDoc(doc(db, "gradeSchemes", course.id), {
            courseId: course.id,
            passMark: Number(passMark) || 60,
            components: components.map((c) => ({ id: c.id, title: String(c.title).trim(), weight: Number(c.weight) || 0, source: kindFrom({ source: c.source || "manual" }) })),
            updatedAt: serverTimestamp(),
            updatedBy: auth.currentUser?.uid || ""
          });
          if (toast) toast("Grade distribution saved.");
          dirty = false; document.removeEventListener("keydown", onKey, true); wrap.remove();
        } catch (e) {
          const er = box.querySelector(".gd2-err"); er.hidden = false; er.textContent = "Could not save: " + ((e && (e.code || e.message)) || e);
          btn.disabled = false; btn.textContent = "Save";
        }
      };
    };
    try { paint(); } catch (e) { fail("render", e); }
  })();
}
