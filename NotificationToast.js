import { h, create } from "./nv2-h.js";
import { toneFor } from "./NotificationPanel.js?v=r5";

// A pop-up appears only for something that happens while the portal is open, and only once ever.
// Older events (from before this page was opened) go to the bell without a pop-up.
const OPENED_AT = Date.now();
const SHOWN_KEY = "ghz-toast-shown-v2";
function shownSet() {
  try { return new Set(JSON.parse(localStorage.getItem(SHOWN_KEY) || "[]")); } catch { return new Set(); }
}
function remember(id) {
  try {
    const s = shownSet();
    s.add(id);
    localStorage.setItem(SHOWN_KEY, JSON.stringify([...s].slice(-400)));
  } catch (_) {}
}
export function toastShownBefore(id) { return shownSet().has(id); }
export function toastAllowed(n) {
  if (!n?.id || shownSet().has(n.id)) return false;
  const t = Number(n.time) || 0;
  return t >= OPENED_AT - 30000;
}
function edge(n) {
  if (n?.type === "courseDone" || n?.type === "coursePass" || n?.celebrate) return "ok";
  if (n?.tone === "red" || n?.type === "courseFail" || n?.type === "regRejected") return "err";
  if (n?.type === "ann" || /warn/i.test(n?.title || "")) return "warn";
  return "info";
}
function typeIco(n) {
  const t = toneFor(n);
  return h("span", { className: "nt2-ico", style: { background: t.bg, color: t.fg } },
    h("svg", { width: 16, height: 16, viewBox: "0 0 24 24", fill: "none", stroke: t.fg, "stroke-width": "1.8" },
      h("path", { d: t.d, "stroke-linecap": "round", "stroke-linejoin": "round" })
    )
  );
}

let stack = [];
let host = null;
const timers = new Map();

function ensureHost() {
  if (host && document.body.contains(host)) return host;
  host = document.getElementById("nv2-toast-host");
  if (!host) {
    host = document.createElement("div");
    host.id = "nv2-toast-host";
    host.className = "nv2-toast-host";
    document.body.appendChild(host);
  }
  return host;
}
function actionLabel(n) {
  const t = String(n?.type || "");
  if (t === "payReview") return "Review";
  if (t === "regReceived") return "View registration";
  if (t === "hwSub" || t === "quizSub") return "Grade";
  if (t === "hwPosted" || t === "quizPosted") return "Open";
  if (/Graded|Grade|grade/.test(t)) return "See grade";
  if (t === "certIssued") return "View certificate";
  if (t === "ann") return "Read";
  return "Open";
}
function ensureCss() {
  if (document.getElementById("ntb-css")) return;
  const l = document.createElement("link"); l.id = "ntb-css"; l.rel = "stylesheet"; l.href = "./NotificationToast.css?v=1"; document.head.appendChild(l);
}
const nodes = new Map();
function buildCard(t) {
  const tree = h("div", {
      className: "ntb ntb-" + t.kind, role: "status", "aria-live": "polite",
      onMouseEnter: () => pause(t.id),
      onMouseLeave: () => resume(t.id)
    },
    h("div", { className: "ntb-main" },
      typeIco(t.n),
      h("div", { className: "ntb-body" },
        h("strong", null, t.n.title || "Notification"),
        t.n.message ? h("p", null, t.n.message) : null,
        h("small", null, "Just now")
      ),
      h("button", { type: "button", className: "ntb-x", "aria-label": "Close", onClick: (e) => { e.stopPropagation(); dismiss(t.id, false); } }, "\u00d7")
    ),
    h("div", { className: "ntb-acts" },
      h("button", { type: "button", className: "ntb-btn pri", onClick: (e) => { e.stopPropagation(); t.onView?.(t.n); } }, actionLabel(t.n)),
      h("button", { type: "button", className: "ntb-btn", onClick: (e) => { e.stopPropagation(); dismiss(t.id, false); } }, "Dismiss")
    ),
    h("span", { className: "ntb-bar" })
  );
  return create(tree);
}
function paintStack() {
  ensureCss();
  const el = ensureHost();
  const hdr = document.querySelector(".top, header, .portal-top");
  const top = (hdr ? hdr.getBoundingClientRect().bottom : 68) + 12;
  el.style.top = top + "px";
  let wrap = el.querySelector(":scope > .nv2-toast-stack");
  if (!wrap) { wrap = document.createElement("div"); wrap.className = "nv2-toast-stack ntb-stack"; el.replaceChildren(wrap); nodes.clear(); }
  const want = stack.slice(0, 3);
  const ids = new Set(want.map((t) => t.id));
  // Only add or remove the cards that changed, so a card already on screen does not blink or restart its timer bar.
  [...nodes.keys()].forEach((id) => { if (!ids.has(id)) { nodes.get(id).remove(); nodes.delete(id); } });
  want.forEach((t, i) => {
    let node = nodes.get(t.id);
    if (!node) { node = buildCard(t); nodes.set(t.id, node); }
    if (wrap.children[i] !== node) wrap.insertBefore(node, wrap.children[i] || null);
  });
}
function pause(id) { const t = timers.get(id); if (t && !t.paused) { clearTimeout(t.tid); t.left = Math.max(1500, 8000 - (Date.now() - t.start)); t.paused = true; } }
function resume(id) {
  const t = timers.get(id);
  if (t && t.paused) { t.tid = setTimeout(() => dismiss(id, false), t.left || 3000); t.start = Date.now() - (8000 - (t.left || 3000)); t.paused = false; }
}
function dismiss(id, viaView) {
  const t = timers.get(id);
  if (t) clearTimeout(t.tid);
  timers.delete(id);
  stack = stack.filter((x) => x.id !== id);
  paintStack();
  if (viaView) return;
}

export function pushNotificationToast(n, { onView, live } = {}) {
  if (!n?.id) return;
  if (shownSet().has(n.id)) return;
  // A live event (it arrived while this page was open) always shows; the clock check is only for older history.
  if (!live && !toastAllowed(n)) { remember(n.id); return; }
  if (stack.some((x) => x.id === n.id)) return;
  remember(n.id);
  const kind = edge(n);
  const rec = { id: n.id, n, kind, onView: (item) => { dismiss(n.id, true); onView?.(item); } };
  stack = [rec, ...stack].slice(0, 3);
  paintStack();
  timers.set(n.id, { tid: setTimeout(() => dismiss(n.id, false), 8000), paused: false, start: Date.now() });
}

export function NotificationToast({ toast, onView, onClose }) {
  if (toast) pushNotificationToast(toast, { onView: (n) => { onView?.(n); onClose?.(); } });
  return null;
}
