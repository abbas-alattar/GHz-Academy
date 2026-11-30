const KEY = "ghz-shell";

function readShell() {
  try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch { return {}; }
}
function writeShell(p) {
  try {
    const cur = { ...readShell(), ...p };
    localStorage.setItem(KEY, JSON.stringify(cur));
  } catch {}
}

function roleFromPath() {
  const p = (location.pathname || "").toLowerCase();
  if (p.includes("admin")) return "admin";
  if (p.includes("trainer")) return "trainer";
  return "student";
}

function sectionsFor(role) {
  if (role === "trainer") return [
    { t: "My courses", h: "#courses" },
    { t: "Homework", h: "#homework" },
    { t: "Quizzes", h: "#quizzes" },
    { t: "Grades", h: "#grades" },
    { t: "Attendance", h: "#attendance" },
    { t: "Announcements", h: "#announcements" }
  ];
  if (role === "admin") return [
    { t: "Dashboard", h: "./admin.html#dash" },
    { t: "Courses", h: "./admin.html#courses" },
    { t: "Registrations", h: "./admin.html#registrations" },
    { t: "Students", h: "./admin.html#students" },
    { t: "Trainers", h: "./admin.html#trainers" },
    { t: "Reports", h: "./admin.html#reports" },
    { t: "Balance", h: "./admin.html#balance" },
    { t: "Grades", h: "./admin-grades.html" },
    { t: "Announcements", h: "./admin-announcements.html" },
    { t: "Certificates", h: "./admin-certificates.html" },
    { t: "Messages", h: "./admin-messages.html" },
    { t: "Settings", h: "./admin.html#settings" }
  ];
  return [
    { t: "Dashboard", h: "./student.html#dash" },
    { t: "Browse courses", h: "./student.html#browse" },
    { t: "My courses", h: "./student.html#courses" },
    { t: "My registrations", h: "./student.html#regs" },
    { t: "Homework", h: "./student.html#homework" },
    { t: "Quizzes", h: "./student.html#quizzes" },
    { t: "Grades", h: "./student.html#grades" },
    { t: "Schedule", h: "./student.html#schedule" },
    { t: "Attendance", h: "./student.html#attendance" },
    { t: "Announcements", h: "./student.html#announcements" },
    { t: "Certificates", h: "./student.html#certificates" },
    { t: "Profile", h: "./student.html#profile" }
  ];
}

function goHit(h) {
  if (typeof h === "function") { try { h(); } catch (_) {} return; }
  const s = String(h || "");
  if (s.startsWith("#") && typeof window.__ghzTrainerGo === "function") {
    window.__ghzTrainerGo(s);
    return;
  }
  if (s.startsWith("#")) {
    location.hash = s;
    return;
  }
  const m = s.match(/^\.\/([^#]+)(#.*)$/);
  if (m && location.pathname.endsWith("/" + m[1])) { location.hash = m[2]; return; }
  location.href = s;
}

function dashCache() {
  try {
    const raw = sessionStorage.getItem("ghz-dash-search") || localStorage.getItem("ghz-dash-search");
    if (raw) return JSON.parse(raw);
  } catch {}
  return window.__ghzDash || null;
}

function collect(role, q) {
  const n = String(q || "").trim().toLowerCase();
  if (n.length < 1) return [];
  const out = [];
  const arr = (x) => (Array.isArray(x) ? x : (x && typeof x === "object" ? Object.values(x) : [])).filter((v) => v && typeof v === "object");
  const push = (group, t, h) => {
    const s = typeof t === "string" ? t : (t == null ? "" : String(t));
    if (s && s.toLowerCase().includes(n)) out.push({ group, t: s, h });
  };
  if (role === "admin" && typeof window.__ghzAdminSearch === "function") {
    let extra = [];
    try { extra = window.__ghzAdminSearch(n) || []; } catch (_) { extra = []; }
    const secs = sectionsFor(role).filter((s) => String(s.t || "").toLowerCase().includes(n)).map((s) => ({ group: "Sections", t: s.t, h: s.h }));
    return [...extra, ...secs].slice(0, 14);
  }
  sectionsFor(role).forEach((s) => push("Sections", s.t, s.h));
  let d = {};
  try { d = (role === "student" && window.__ghzDash && typeof window.__ghzDash === "object") ? window.__ghzDash : (dashCache() || {}); } catch (_) { d = {}; }
  if (!d || typeof d !== "object") d = {};
  try {
    const enrolledIds = new Set(arr(d.enrollments).map((en) => en.courseId).filter(Boolean));
    const courses = d.courses ? arr(d.courses) : arr(d.courseList);
    courses.forEach((c) => {
      let h = role === "trainer" ? "./trainer.html#courses" : "./admin.html#courses";
      if (role === "student") h = c.id && enrolledIds.has(c.id) ? "./student.html#course/" + encodeURIComponent(c.id) : "./student.html#courses";
      push("Courses", c.title || c.name, h);
    });
    arr(d.assignments).forEach((a) => push("Homework", a.title, role === "student" ? "./student.html#homework" : "./trainer.html#homework"));
    arr(d.quizzes).forEach((qz) => push("Quizzes", qz.title, role === "student" ? "./student.html#quizzes" : (role === "trainer" ? "#quizzes" : "./admin.html#grades")));
    arr(d.announcements).forEach((a) => push("Announcements", a.title, role === "student" ? "./student.html#announcements" : (role === "trainer" ? "#announcements" : "./admin.html#announcements")));
    if (role === "admin") {
      arr(d.students).forEach((s) => push("Students", s.name || s.email, "./admin.html#students"));
      arr(d.trainers).forEach((s) => push("Trainers", s.name || s.email, "./admin.html#trainers"));
    }
  } catch (_) {}
  const seen = new Set();
  return out.filter((x) => {
    const k = x.group + x.t + x.h;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  }).slice(0, 10);
}

const SS_ICO = {
  Sections: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  Courses: '<path d="M2 7l10-4 10 4-10 4z"/><path d="M6 9v5c0 1.7 2.7 3 6 3s6-1.3 6-3V9"/>',
  Homework: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 14h8M8 18h5"/>',
  Quizzes: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 0 1 4.9.8c0 1.7-2.4 2.2-2.4 3.7M12 17h.01"/>',
  Announcements: '<path d="M3 11v2a1 1 0 0 0 1 1h3l6 4V6L7 10H4a1 1 0 0 0-1 1z"/><path d="M17 9a4 4 0 0 1 0 6"/>',
  Students: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
  Trainers: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6"/><path d="M17 4a4 4 0 0 1 0 8"/>',
  Payments: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>',
  Certificates: '<circle cx="12" cy="8" r="6"/><path d="M8.5 13.5L7 22l5-2 5 2-1.5-8.5"/>',
  Messages: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>'
};
const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
function paintStudentHits(box, hits, idx, q) {
  const n = String(q || "").trim();
  const mark = (t) => {
    const s = String(t || ""); const i = s.toLowerCase().indexOf(n.toLowerCase());
    if (!n || i < 0) return esc(s);
    return esc(s.slice(0, i)) + "<mark>" + esc(s.slice(i, i + n.length)) + "</mark>" + esc(s.slice(i + n.length));
  };
  if (!hits.length) {
    box.innerHTML = '<div class="ss-none"><b>No results for \u201c' + esc(n) + '\u201d</b><span>' + (document.body.classList.contains("portal-admin") ? "Try a student name, ID, transfer code, course or certificate number" : "Try a course name, homework title or section") + '</span></div>';
    return;
  }
  let html = "", last = "";
  hits.forEach((h, i) => {
    if (h.group !== last) { html += '<div class="ghz-sg">' + esc(h.group) + "</div>"; last = h.group; }
    const ico = SS_ICO[h.group] || SS_ICO.Sections;
    html += '<button type="button" class="ghz-si ss-' + h.group.toLowerCase() + (i === idx ? " on" : "") + '" data-i="' + i + '">'
      + '<span class="ss-ico"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + ico + "</svg></span>"
      + '<span class="ss-t">' + mark(h.t) + (h.sub ? '<small class="ss-sub">' + mark(h.sub) + "</small>" : "") + "</span><span class=\"ss-go\">\u21b5</span></button>";
  });
  html += '<div class="ss-foot"><span><kbd>\u2191</kbd><kbd>\u2193</kbd> move</span><span><kbd>Enter</kbd> open</span><span><kbd>Esc</kbd> close</span></div>';
  box.innerHTML = html;
}

function paintHits(box, hits, idx, role, q) {
  if (role === "student" || role === "admin") return paintStudentHits(box, hits, idx, q);
  if (!hits.length) {
    box.innerHTML = '<p class="ghz-snone">No results</p>';
    return;
  }
  let html = "";
  let last = "";
  hits.forEach((h, i) => {
    if (h.group !== last) { html += `<div class="ghz-sg">${h.group}</div>`; last = h.group; }
    html += `<button type="button" class="ghz-si${i === idx ? " on" : ""}" data-i="${i}"><i></i>${h.t}</button>`;
  });
  box.innerHTML = html;
}

function ensureSideBrandRow() {
  const aside = document.querySelector(".portal > .side");
  if (!aside) return;
  const brand = aside.querySelector("a.brand");
  if (!brand) return;
  brand.classList.add("ghz-logo");
  let row = aside.querySelector(".side-brand-row");
  if (!row) {
    row = document.createElement("div");
    row.className = "side-brand-row";
    brand.parentNode.insertBefore(row, brand);
    row.appendChild(brand);
  }
  let btn = row.querySelector(".stu-collapse");
  if (!btn) {
    btn = document.createElement("button");
    btn.type = "button";
    btn.className = "stu-collapse";
    row.appendChild(btn);
  }
  const laptop = () => window.innerWidth >= 1024;
  const apply = () => {
    let want = false;
    try { want = localStorage.getItem("ghz-stu-side") === "1"; } catch {}
    if (!laptop()) {
      document.body.classList.remove("stu-collapsed");
    } else {
      const auto = window.innerWidth < 1200;
      document.body.classList.toggle("stu-collapsed", want || auto);
    }
    const on = document.body.classList.contains("stu-collapsed");
    btn.textContent = on ? "›" : "‹";
    btn.title = on ? "Expand menu" : "Collapse menu";
    btn.setAttribute("aria-label", on ? "Expand menu" : "Collapse menu");
    btn.setAttribute("aria-expanded", on ? "false" : "true");
  };
  const toggle = () => {
    if (!laptop()) return;
    const next = !document.body.classList.contains("stu-collapsed");
    document.body.classList.toggle("stu-collapsed", next);
    try { localStorage.setItem("ghz-stu-side", next ? "1" : "0"); } catch {}
    apply();
  };
  apply();
  if (!window.__ghzSideResizeBound) {
    window.__ghzSideResizeBound = true;
    window.addEventListener("resize", apply);
  }
  if (!btn.dataset.bound) {
    btn.dataset.bound = "1";
    btn.addEventListener("click", toggle);
  }
  let x = row.querySelector(".ghz-drawer-x");
  if (!x) {
    x = document.createElement("button");
    x.type = "button";
    x.className = "ghz-drawer-x phone-only";
    x.setAttribute("aria-label", "Close menu");
    x.textContent = "×";
    x.addEventListener("click", () => document.body.classList.remove("ghz-nav-open", "stu-drawer"));
    row.appendChild(x);
  }
  let foot = aside.querySelector(".ghz-drawer-foot");
  if (!foot) {
    foot = document.createElement("div");
    foot.className = "ghz-drawer-foot";
    aside.appendChild(foot);
  }
  const logout = aside.querySelector(".stu-logout-row");
  const user = aside.querySelector(".stu-usercard") || aside.querySelector(".user");
  if (logout && logout.parentNode !== foot) foot.appendChild(logout);
  if (user && user.parentNode !== foot) foot.appendChild(user);
  const nav = aside.querySelector("nav");
  const card = aside.querySelector(".stu-account-card") || aside.querySelector(".stu-theme-root");
  if (card) {
    card.classList.add("stu-account-card");
    card.style.order = "";
    if (card.parentNode !== aside) aside.appendChild(card);
  }
  [row, nav, foot].forEach((el) => { if (el) el.style.order = ""; });
  if (nav) {
    requestAnimationFrame(() => {
      try {
        console.log("[ghz-menu]", nav.clientHeight, nav.scrollHeight, window.innerHeight);
      } catch {}
      const on = nav.querySelector("a.on");
      if (on && typeof on.scrollIntoView === "function") on.scrollIntoView({ block: "nearest" });
    });
  }
  if (!window.__ghzSideToggleBound) {
    window.__ghzSideToggleBound = true;
    document.addEventListener("keydown", (e) => {
      if (e.key !== "[") return;
      const t = e.target;
      if (t && (t.closest("input, textarea, select, [contenteditable=true]"))) return;
      if (window.matchMedia("(max-width: 900px)").matches) return;
      e.preventDefault();
      toggle();
    });
  }
}

function ensureContentScroller() {
  if (!window.matchMedia("(min-width: 1024px)").matches) return;
  const main = document.querySelector(".portal > .main");
  if (!main) return;
  let pane = main.querySelector(".ghz-scroll");
  if (!pane) {
    pane = document.createElement("div");
    pane.className = "ghz-scroll";
    const kids = [...main.children].filter((el) => !el.classList.contains("top"));
    kids.forEach((el) => pane.appendChild(el));
    main.appendChild(pane);
  }
  pane.tabIndex = -1;
  const focusTop = () => {
    pane.scrollTop = 0;
    try { pane.focus({ preventScroll: true }); } catch { try { pane.focus(); } catch {} }
  };
  focusTop();
  if (!pane.dataset.routeBound) {
    pane.dataset.routeBound = "1";
    window.addEventListener("hashchange", focusTop);
    window.addEventListener("popstate", focusTop);
  }
}

function ensureStudentSearchCss() {
  if (document.getElementById("ss-css")) return;
  const st = document.createElement("style");
  st.id = "ss-css";
  st.textContent = `
  .ghz-search.ss-modern { width:min(440px, 40vw); }
  .ghz-search.ss-modern .ss-mag { position:absolute; left:14px; top:50%; transform:translateY(-50%); width:18px; height:18px; color:#64748B; pointer-events:none; transition:color .15s; }
  .ghz-search.ss-modern input[type="text"] { height:42px; padding:0 70px 0 42px; background:#F1F5F9; border:1px solid transparent; border-radius:999px; transition:background .15s, border-color .15s, box-shadow .15s; }
  .ghz-search.ss-modern input[type="text"]:hover { background:#E9EEF5; }
  .ghz-search.ss-modern input[type="text"]:focus { background:#fff; border-color:#2563EB; box-shadow:0 0 0 4px rgba(37,99,235,.15); }
  .ghz-search.ss-modern:focus-within .ss-mag { color:#2563EB; }
  .ghz-search.ss-modern > kbd { right:12px; background:#fff; border-color:#E2E8F0; border-radius:999px; padding:2px 8px; font-family:inherit; font-weight:600; }
  .ghz-search.ss-modern:focus-within > kbd { opacity:0; }
  .ghz-search.ss-modern .ghz-search-drop { top:50px; border-radius:16px; padding:6px; box-shadow:0 18px 40px rgba(15,39,71,.16); border-color:#E2E8F0; max-height:420px; }
  .ss-modern .ghz-sg { padding:10px 10px 4px; font-size:11px; letter-spacing:.06em; color:#94A3B8; }
  .ss-modern .ghz-si { gap:12px; padding:8px 10px; border-radius:10px; font-size:14px; }
  .ss-modern .ghz-si.on, .ss-modern .ghz-si:hover { background:#EFF6FF; }
  .ss-modern .ss-ico { width:30px; height:30px; border-radius:9px; display:grid; place-items:center; flex:0 0 30px; background:#EEF2FF; color:#4F46E5; }
  .ss-modern .ss-ico svg { width:16px; height:16px; }
  .ss-modern .ss-courses .ss-ico { background:#E0F2FE; color:#0284C7; }
  .ss-modern .ss-homework .ss-ico { background:#FEF3C7; color:#D97706; }
  .ss-modern .ss-quizzes .ss-ico { background:#F3E8FF; color:#9333EA; }
  .ss-modern .ss-announcements .ss-ico { background:#DCFCE7; color:#16A34A; }
  .ss-modern .ss-t { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:#0F2747; }
  .ss-modern .ss-sub { display:block; color:#64748B; font-size:12.5px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .ss-modern .ss-students .ss-ico { background:#DBEAFE; color:#1D4ED8; }
  .ss-modern .ss-payments .ss-ico { background:#FEF3C7; color:#B45309; }
  .ss-modern .ss-certificates .ss-ico { background:#DCFCE7; color:#16A34A; }
  .ss-modern .ss-trainers .ss-ico, .ss-modern .ss-messages .ss-ico { background:#F3E8FF; color:#7C3AED; }
  .ss-modern .ss-t mark { background:#FEF08A; color:inherit; border-radius:3px; padding:0 1px; }
  .ss-modern .ss-go { color:#94A3B8; font-size:13px; opacity:0; }
  .ss-modern .ghz-si.on .ss-go, .ss-modern .ghz-si:hover .ss-go { opacity:1; }
  .ss-modern .ss-foot { display:flex; gap:14px; margin-top:6px; padding:8px 10px 4px; border-top:1px solid #F1F5F9; font-size:12px; color:#94A3B8; }
  .ss-modern .ss-foot kbd { position:static; transform:none; display:inline-block; margin-right:3px; padding:0 5px; font-size:11px; border:1px solid #E2E8F0; border-radius:5px; background:#F8FAFC; color:#64748B; opacity:1; }
  .ss-modern .ss-none { padding:18px 12px; text-align:center; display:grid; gap:4px; }
  .ss-modern .ss-none b { color:#0F2747; font-size:14px; } .ss-modern .ss-none span { color:#64748B; font-size:13px; }
  `;
  document.head.appendChild(st);
}

export function bootPortalShell() {
  ensureSideBrandRow();
  ensureContentScroller();
  // The page you are on decides the role (a value remembered from another portal page could be stale).
  const role = roleFromPath();
  document.body.classList.remove("portal-student", "portal-trainer", "portal-admin");
  document.body.classList.add("portal-" + role);
  const name = readShell().name;
  writeShell({ role, name: name || readShell().name });
  const nameEl = document.getElementById("userName");
  const roleEl = document.getElementById("userRole");
  const shell = readShell();
  const shown = name || shell.name;
  if (nameEl && shown) nameEl.textContent = shown;
  if (roleEl) roleEl.textContent = role.charAt(0).toUpperCase() + role.slice(1);

  const top = document.querySelector(".top");
  if (top && !top.querySelector(".ghz-menu")) {
    const mb = document.createElement("button");
    mb.type = "button";
    mb.className = "ghz-menu";
    mb.setAttribute("aria-label", "Open menu");
    mb.textContent = "☰";
    mb.addEventListener("click", () => document.body.classList.toggle("stu-drawer"));
    top.insertBefore(mb, top.firstChild);
  }
  const actions = document.querySelector(".top-actions");
  if (role === "student" || role === "admin") ensureStudentSearchCss();
  const searchPh = () => {
    if (role === "admin") return "Search students, payments, courses, certificates\u2026";
    if (role === "trainer") return "Search courses, students, homework\u2026";
    return "Search courses, homework, grades\u2026";
  };
  const fitSearchPh = (el) => {
    const inp = el?.querySelector("#ghzSearch, input");
    if (!inp || !el) return;
    inp.placeholder = el.getBoundingClientRect().width < 300 ? "Search\u2026" : searchPh();
  };
  const existing = actions?.querySelector(".ghz-search");
  if (!actions) return;
  let wrap = existing;
  if (wrap) {
    fitSearchPh(wrap);
    window.addEventListener("resize", () => fitSearchPh(wrap));
    if (!wrap.querySelector(".ghz-search-drop")) { const dd = document.createElement("div"); dd.className = "ghz-search-drop"; dd.hidden = true; wrap.appendChild(dd); }
    if (role === "admin" && !wrap.classList.contains("ss-modern")) {
      wrap.classList.add("ss-modern");
      if (!wrap.querySelector(".ss-mag")) wrap.insertAdjacentHTML("afterbegin", '<svg class="ss-mag" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>');
    }
  } else {
  wrap = document.createElement("div");
  wrap.className = "ghz-search";
  if (role === "student" || role === "admin") wrap.classList.add("ss-modern");
  wrap.innerHTML = `${role === "student" || role === "admin" ? '<svg class="ss-mag" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' : ""}<label class="sr-only" for="ghzSearch" style="position:absolute;left:-9999px">Search</label>
    <input id="ghzSearch" type="text" placeholder="Search courses, homework, grades\u2026" autocomplete="off" />
    <kbd>Ctrl K</kbd>
    <div class="ghz-search-drop" hidden></div>`;
  requestAnimationFrame(() => fitSearchPh(wrap));
  window.addEventListener("resize", () => fitSearchPh(wrap));
  const first = actions.firstChild;
  if (first) actions.insertBefore(wrap, first);
  else actions.appendChild(wrap);
  }
  let hits = [];
  let idx = 0;
  const box = () => document.querySelector(".top-actions .ghz-search") || wrap;
  const inp = () => box().querySelector("input");
  const dropEl = () => box().querySelector(".ghz-search-drop");
  const close = () => { const d = dropEl(); if (d) d.hidden = true; hits = []; };
  const paint = () => { const d = dropEl(); if (d) paintHits(d, hits, idx, role, inp()?.value || ""); };
  const open = () => {
    const q = inp()?.value || "";
    try { hits = collect(role, q); } catch (_) { hits = []; }
    idx = 0;
    const d = dropEl(); if (!d) return;
    d.hidden = false;
    try { paint(); } catch (_) { d.innerHTML = '<p class="ghz-snone">No results</p>'; }
  };
  if (window.__ghzSearchWired) return;
  window.__ghzSearchWired = true;
  document.addEventListener("input", (e) => {
    if (!e.target || e.target.id !== "ghzSearch") return;
    if (String(e.target.value).trim().length < 1) { close(); return; }
    open();
  });
  document.addEventListener("focusin", (e) => {
    if (e.target && e.target.id === "ghzSearch" && String(e.target.value).trim()) open();
  });
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && String(e.key).toLowerCase() === "k") {
      e.preventDefault();
      inp()?.focus();
      return;
    }
    if (!e.target || e.target.id !== "ghzSearch") return;
    if (e.key === "Escape") { e.target.value = ""; close(); e.preventDefault(); return; }
    if (e.key === "ArrowDown") { idx = Math.min(hits.length - 1, idx + 1); paint(); e.preventDefault(); }
    if (e.key === "ArrowUp") { idx = Math.max(0, idx - 1); paint(); e.preventDefault(); }
    if (e.key === "Enter" && hits[idx]) { e.preventDefault(); const h = hits[idx].h; close(); e.target.blur(); goHit(h); }
  });
  document.addEventListener("mousedown", (e) => {
    const b = e.target.closest && e.target.closest(".ghz-search-drop .ghz-si");
    if (!b) return;
    e.preventDefault();
    const i = Number(b.getAttribute("data-i"));
    const h = hits[i] && hits[i].h;
    close();
    if (h) goHit(h);
  });
  document.addEventListener("click", (e) => {
    if (!box().contains(e.target)) close();
  });
}

export function rememberShell(profile) {
  if (!profile) return;
  writeShell({ role: profile.role, name: profile.name });
}

window.addEventListener("ghz-dash-data", (ev) => {
  try { sessionStorage.setItem("ghz-dash-search", JSON.stringify(ev.detail || {})); } catch {}
  window.__ghzDash = ev.detail;
});
if (typeof window !== "undefined" && !window.__ghzLayoutLogged) {
  window.__ghzLayoutLogged = true;
  requestAnimationFrame(() => {
    try {
      const out = document.querySelector(".out, #logoutBtn");
      const card = document.querySelector(".asv2-card, .atv2-card, .arv2-card, .acv2-card");
      console.log("[ghz-layout]", {
        logoutRight: out ? Math.round(out.getBoundingClientRect().right) : null,
        cardRight: card ? Math.round(card.getBoundingClientRect().right) : null,
        innerWidth: window.innerWidth
      });
    } catch {}
  });
}
