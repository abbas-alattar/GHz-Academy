/** Full-screen "signing out" overlay with the animated GHz Academy wave. */
const WAVE = "M2 11c3-8 7-8 10 0s7 8 10 0 7-8 10 0 4 6 6 0";

export function showLogoutWave(text) {
  if (typeof document === "undefined") return { done: Promise.resolve() };
  let el = document.getElementById("ghz-logout-wave");
  if (!el) {
    if (!document.getElementById("ghz-logout-wave-css")) {
      const st = document.createElement("style");
      st.id = "ghz-logout-wave-css";
      st.textContent = `
#ghz-logout-wave { position:fixed; inset:0; z-index:2147483000; display:grid; place-items:center;
  background:radial-gradient(1200px 600px at 50% 40%, rgba(37,99,235,.35), transparent 60%), rgba(9,22,43,.94);
  backdrop-filter:blur(6px); -webkit-backdrop-filter:blur(6px); opacity:0; transition:opacity .25s ease; font-family:"IBM Plex Sans", system-ui, sans-serif; }
#ghz-logout-wave.on { opacity:1; }
#ghz-logout-wave .glw-box { display:flex; flex-direction:column; align-items:center; gap:18px; transform:translateY(8px) scale(.98); transition:transform .35s cubic-bezier(.2,.8,.2,1); }
#ghz-logout-wave.on .glw-box { transform:none; }
#ghz-logout-wave svg { width:168px; height:auto; overflow:visible; filter:drop-shadow(0 0 18px rgba(46,200,255,.55)); }
#ghz-logout-wave .glw-track { stroke:rgba(46,200,255,.16); }
#ghz-logout-wave .glw-line { stroke:#2EC8FF; stroke-dasharray:70 140; stroke-dashoffset:0; animation:glwRun 1.15s linear infinite; }
#ghz-logout-wave .glw-word { font:700 22px "Space Grotesk", "IBM Plex Sans", sans-serif; letter-spacing:.2px; color:#fff; }
#ghz-logout-wave .glw-word span { color:#2EC8FF; }
#ghz-logout-wave .glw-txt { color:#BFDBFE; font-size:14px; letter-spacing:.02em; display:flex; align-items:center; gap:2px; }
#ghz-logout-wave .glw-txt i { width:4px; height:4px; border-radius:50%; background:#BFDBFE; display:inline-block; margin-left:3px; animation:glwDot 1.2s ease-in-out infinite; }
#ghz-logout-wave .glw-txt i:nth-child(2) { animation-delay:.15s; } #ghz-logout-wave .glw-txt i:nth-child(3) { animation-delay:.3s; }
@keyframes glwRun { to { stroke-dashoffset:-210; } }
@keyframes glwDot { 0%,80%,100% { opacity:.25; transform:translateY(0); } 40% { opacity:1; transform:translateY(-3px); } }
@media (prefers-reduced-motion: reduce) { #ghz-logout-wave .glw-line, #ghz-logout-wave .glw-txt i { animation:none; } #ghz-logout-wave .glw-line { stroke-dasharray:none; } }
`;
      document.head.appendChild(st);
    }
    el = document.createElement("div");
    el.id = "ghz-logout-wave";
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");
    el.innerHTML = `<div class="glw-box">
      <svg viewBox="0 0 40 22" fill="none" aria-hidden="true">
        <path class="glw-track" d="${WAVE}" stroke-width="2.6" stroke-linecap="round"/>
        <path class="glw-line" d="${WAVE}" stroke-width="2.6" stroke-linecap="round" pathLength="210"/>
      </svg>
      <div class="glw-word">GHz <span>Academy</span></div>
      <div class="glw-txt"><span class="glw-msg"></span><i></i><i></i><i></i></div>
    </div>`;
    (document.body || document.documentElement).appendChild(el);
  }
  el.querySelector(".glw-msg").textContent = text === "" ? "" : (text || "Signing you out");
  el.querySelector(".glw-txt").style.display = text === "" ? "none" : "";
  requestAnimationFrame(() => el.classList.add("on"));
  const started = Date.now();
  return {
    /** Resolves once the overlay has been visible for at least `ms`. */
    minTime(ms = 1100) { return new Promise((r) => setTimeout(r, Math.max(0, ms - (Date.now() - started)))); },
    hide() { el.classList.remove("on"); setTimeout(() => el.remove(), 260); }
  };
}
