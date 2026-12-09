import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-auth.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";
import { auth, db, roleHome } from "./firebase-config.js?v=auth10";
import { ensureLocalPersistence, broadcastLogout, watchCrossTab, performLogout } from "./auth-sync.js?v=auth9-r2";
import { showLogoutWave } from "./logout-wave.js?v=r1";

const PORTALS = {
  student: roleHome.student || "./student.html",
  trainer: roleHome.trainer || "./trainer.html",
  admin: roleHome.admin || "./admin.html"
};

function initials(name) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || "") + (parts[1]?.[0] || "")).toUpperCase() || "?";
}

function roleMeta(role) {
  const r = String(role || "").toLowerCase();
  if (r === "admin") return { key: "admin", label: "Admin", href: PORTALS.admin };
  if (r === "trainer") return { key: "trainer", label: "Trainer", href: PORTALS.trainer };
  return { key: "student", label: "Student", href: PORTALS.student };
}

function esc(s) {
  return String(s || "").replace(/[&<>"']/g, (ch) => {
    if (ch === "&") return "&" + "amp;";
    if (ch === "<") return "&" + "lt;";
    if (ch === ">") return "&" + "gt;";
    if (ch === '"') return "&" + "quot;";
    return "&" + "#39;";
  });
}

function isInnerPublic() {
  return document.body.classList.contains("pc1-page");
}

function guestHtml() {
  const slot = document.getElementById("landAuthSlot");
  const label = (slot && slot.getAttribute("data-login-label")) || (isInnerPublic() ? "Log in" : "Login");
  const tgt = isInnerPublic() ? "" : " target=\"_blank\" rel=\"noopener noreferrer\"";
  return `<a class="ghost-link land-auth-login" href="./login.html"${tgt}>${esc(label)}</a>
      <a class="btn btn-blue land-auth-reg" href="./login.html?tab=signup"${tgt}>Register</a>`;
}

function portalLabel(role) {
  const r = String(role || "").toLowerCase();
  if (r === "admin") return "Admin portal";
  if (r === "trainer") return "Trainer portal";
  return "My portal";
}

function chipHtml({ name, role, showPill }) {
  const meta = roleMeta(role);
  const shown = showPill !== false;
  const outIco = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M10 7V5a2 2 0 0 1 2-2h7v18h-7a2 2 0 0 1-2-2v-2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M4 12h11M12 8l4 4-4 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  {
    const chev = `<svg class="land-chev" width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 9 6 6 6-6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    const userIco = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="8" r="4" stroke="currentColor" stroke-width="1.8"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;
    return `<div class="land-user" id="landUser">
    <button type="button" class="land-chip" id="landChip" aria-haspopup="menu" aria-expanded="false" aria-controls="landMenu">
      <span class="land-av" aria-hidden="true">${esc(initials(name))}</span>
      <span class="land-chip-txt">
        <strong class="land-chip-name">${esc(name)}</strong>
        ${shown ? `<span class="land-chip-pill land-pill-${meta.key}">${meta.label}</span>` : ""}
      </span>
      ${chev}
    </button>
    <div class="land-menu" id="landMenu" role="menu" hidden>
      <div class="land-menu-head"><strong>${esc(name)}</strong>${shown ? `<span class="land-chip-pill land-pill-${meta.key}">${meta.label}</span>` : ""}</div>
      <a role="menuitem" class="land-menu-item" href="${meta.href}" target="_blank" rel="noopener noreferrer">${userIco}<span>My account</span></a>
      <button type="button" role="menuitem" class="land-menu-item land-menu-out" id="landSignOut">${outIco}<span>Log out</span></button>
    </div>
  </div>`;
  }
}

function paint(slot, html) {
  if (!slot) return;
  slot.innerHTML = html;
}

function setMobileGuest(show) {
  const m = document.querySelector(".land-m-auth");
  if (m) m.hidden = !show;
}

function setFaqRegCta(loggedIn) {
  const cta = document.querySelector(".reg-actions a.reg-cta");
  if (!cta) return;
  loggedIn = true; // the FAQ always shows a single "Browse courses" button
  if (loggedIn) {
    cta.textContent = "Browse courses";
    cta.setAttribute("href", "./courses.html");
  } else {
    cta.textContent = "Create an account";
    cta.setAttribute("href", "./login.html?tab=signup");
  }
}

function bindOut(slot) {
  const out = slot.querySelector("#landSignOut");
  const chip = slot.querySelector("#landChip");
  const menu = slot.querySelector("#landMenu");
  if (chip && menu) {
    const close = () => { menu.hidden = true; chip.setAttribute("aria-expanded", "false"); };
    chip.addEventListener("click", (e) => {
      e.stopPropagation();
      const open = menu.hidden;
      menu.hidden = !open;
      chip.setAttribute("aria-expanded", String(open));
    });
    document.addEventListener("click", (e) => { if (!slot.contains(e.target)) close(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") { close(); chip.focus(); } });
  }
  if (!out) return;
  out.addEventListener("click", async () => {
    out.disabled = true;
    let wave = null;
    try { wave = showLogoutWave("Signing you out"); } catch (_) {}
    broadcastLogout();
    try { await signOut(auth); } catch { out.disabled = false; }
    try { await wave?.minTime(1200); } catch (_) {}
    wave?.hide();
    paint(slot, guestHtml());
    setMobileGuest(true);
    setFaqRegCta(false);
  });
}

function readSavedProfile() {
  try {
    const o = JSON.parse(localStorage.getItem("ghz-shell") || "");
    if (!o || typeof o !== "object") return null;
    const name = String(o.name || "").trim();
    const role = String(o.role || "").toLowerCase();
    if (!name && !role) return null;
    return { name: name || "Account", role: role || "student" };
  } catch {
    return null;
  }
}

function placeSlot() {
  const slot = document.getElementById("landAuthSlot");
  const mid = document.getElementById("navLinks");
  const right = document.querySelector(".nav-right");
  if (!slot || !mid || !right) return;
  // The log in / profile area always stays in the header bar, as on the landing page.
  const btn = right.querySelector(".menu-btn");
  if (slot.parentElement !== right) right.insertBefore(slot, btn || null);
}

function boot() {
  const slot = document.getElementById("landAuthSlot");
  if (!slot) return;
  ensureLocalPersistence();
  if (isInnerPublic()) {
    placeSlot();
    window.addEventListener("resize", placeSlot);
  }
  const saved = readSavedProfile();
  if (saved) {
    paint(slot, chipHtml({ name: saved.name, role: saved.role, showPill: true }));
    setMobileGuest(false);
    setFaqRegCta(true);
    bindOut(slot);
  } else {
    paint(slot, guestHtml());
    setMobileGuest(true);
    setFaqRegCta(false);
  }
  const paintGuest = () => { paint(slot, guestHtml()); setMobileGuest(true); setFaqRegCta(false); };
  watchCrossTab({ onLogout: paintGuest });
  onAuthStateChanged(auth, async (user) => {
    if (!user || !user.emailVerified) {
      paint(slot, guestHtml());
      setMobileGuest(true);
      setFaqRegCta(false);
      return;
    }
    let name = user.email || "Account";
    let role = "";
    let showPill = false;
    try {
      const snap = await getDoc(doc(db, "users", user.uid));
      const d = snap.exists() ? snap.data() : {};
      name = String(d.name || d.fullName || "").trim() || user.email || "Account";
      role = String(d.role || "").toLowerCase();
      showPill = !!role;
    } catch {
      name = user.email || "Account";
      showPill = false;
    }
    paint(slot, chipHtml({ name, role, showPill: true }));
    setMobileGuest(false);
    setFaqRegCta(true);
    bindOut(slot);
  });
}

boot();
