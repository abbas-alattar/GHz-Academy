import { createElement as e, useEffect, useState } from "https://esm.sh/react@18.3.1";
import { createRoot } from "https://esm.sh/react-dom@18.3.1/client";

function readName() {
  const el = document.getElementById("userName");
  const live = String(el?.textContent || "").replace(/\u2026/g, "").replace(/\.\.\./g, "").trim();
  if (live && live !== "…" && live !== "—" && live.toLowerCase() !== "student") return live;
  try {
    const shell = JSON.parse(localStorage.getItem("ghz-shell") || "{}") || {};
    const n = String(shell.name || "").trim();
    if (n) return n;
  } catch {}
  return "";
}

function CollapseDock() {
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem("ghz-stu-side") === "1"; } catch { return false; }
  });
  const [name, setName] = useState(readName);
  useEffect(() => {
    const tick = () => {
      const n = readName();
      if (n) setName(n);
    };
    tick();
    const t = setInterval(tick, 400);
    const stop = setTimeout(() => clearInterval(t), 20000);
    const el = document.getElementById("userName");
    let mo;
    if (el && typeof MutationObserver !== "undefined") {
      mo = new MutationObserver(tick);
      mo.observe(el, { childList: true, characterData: true, subtree: true });
    }
    return () => { clearInterval(t); clearTimeout(stop); if (mo) mo.disconnect(); };
  }, []);
  const shown = name || "Student";
  const initials = shown.split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase() || "S";
  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    try { localStorage.setItem("ghz-stu-side", next ? "1" : "0"); } catch {}
    if (window.innerWidth >= 1024) document.body.classList.toggle("stu-collapsed", next);
  };
  if (collapsed && window.innerWidth >= 1024) document.body.classList.add("stu-collapsed");
  else if (window.innerWidth < 1024) document.body.classList.remove("stu-collapsed");
  // Support card (your name and photo already show in the top bar).
  return e("div", { className: "stu-dock" },
    e("a", { className: "stu-help", href: "https://wa.me/96176908224?text=" + encodeURIComponent("Hello GHz Academy, I need help with my student account."), target: "_blank", rel: "noopener noreferrer", title: "Need help? Chat with the academy on WhatsApp" },
      e("span", { className: "stu-help-ico", "aria-hidden": true }, "💬"),
      e("span", { className: "stu-help-txt" }, e("strong", null, "Need help?"), e("small", null, "Chat with the academy on WhatsApp"))
    )
  );
}

function ensureHelpCss() {
  if (document.getElementById("stu-help-css")) return;
  const st = document.createElement("style");
  st.id = "stu-help-css";
  st.textContent = `
    .side .stu-help { display:flex; align-items:center; gap:10px; margin:10px 4px 4px; padding:12px; border-radius:14px; text-decoration:none; color:#fff;
      background:linear-gradient(135deg, rgba(56,189,248,.18), rgba(37,99,235,.28)); border:1px solid rgba(147,197,253,.25); transition:background .15s ease; }
    .side .stu-help:hover { background:linear-gradient(135deg, rgba(56,189,248,.28), rgba(37,99,235,.4)); }
    .side .stu-help-ico { width:36px; height:36px; border-radius:10px; background:#22C55E; display:grid; place-items:center; font-size:18px; flex:0 0 auto; }
    .side .stu-help-txt strong { display:block; font-size:14px; font-weight:700; color:#fff; }
    .side .stu-help-txt small { display:block; font-size:12px; color:#BFDBFE; line-height:1.35; margin-top:1px; }
    body.stu-collapsed .side .stu-help { justify-content:center; padding:8px; margin:10px 0 4px; }
    body.stu-collapsed .side .stu-help-txt { display:none; }
  `;
  document.head.appendChild(st);
}

export function bootStudentTheme() {
  try {
    ensureHelpCss();
    document.body.classList.add("stu-v3");
    try { if (localStorage.getItem("ghz-stu-side") === "1" && window.innerWidth >= 1024) document.body.classList.add("stu-collapsed"); else document.body.classList.remove("stu-collapsed"); } catch {}
    const portal = document.querySelector(".portal") || document.body.children[0];
    const aside = portal && portal.querySelector(".side");
    if (aside) {
      let host = aside.querySelector(".stu-account-card") || aside.querySelector(".stu-theme-root");
      if (!host) {
        host = document.createElement("div");
        host.className = "stu-account-card stu-theme-root";
        aside.appendChild(host);
        createRoot(host).render(e(CollapseDock));
      } else {
        host.classList.add("stu-account-card", "stu-theme-root");
        host.style.order = "";
        if (!host.dataset.ghzRoot) {
          createRoot(host).render(e(CollapseDock));
          host.dataset.ghzRoot = "1";
        }
      }
    }
  } catch (err) {
    document.body.classList.remove("stu-v3", "stu-collapsed");
    console.error("StudentTheme", err);
  }
}
