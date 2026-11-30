/** Homepage intro "Signal draw-in": the GHz wave draws itself, the name fades in letter by letter,
 *  then the logo glides into its place in the header while the page appears. Once per visit. */
(() => {
  const root = document.documentElement;
  let seen = false;
  try { seen = sessionStorage.getItem("ghz-intro") === "1"; } catch (_) {}
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (seen || reduce) { root.classList.remove("ghz-intro"); return; }
  try { sessionStorage.setItem("ghz-intro", "1"); } catch (_) {}

  const WAVE = "M2 11c3-8 7-8 10 0s7 8 10 0 7-8 10 0 4 6 6 0";
  const st = document.createElement("style");
  st.textContent = `
#ghzIntro{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;visibility:visible;transition:opacity .35s ease}
#ghzIntro::before{content:"";position:absolute;inset:0;background:radial-gradient(900px 520px at 50% 45%,#16356b 0%,#0B1E3A 55%,#071427 100%);transition:opacity .6s ease}
#ghzIntro.clear::before{opacity:0}
#ghzIntro.clear .gi-skip,#ghzIntro.clear .gi-scan{opacity:0!important;animation:none}
#ghzIntro.out{opacity:0}
#ghzIntro .gi-logo{position:relative}
#ghzIntro .gi-logo{display:flex;align-items:center;gap:16px;transform-origin:left center;will-change:transform}
#ghzIntro svg{width:92px;height:auto;overflow:visible;filter:drop-shadow(0 0 14px rgba(46,200,255,.55))}
#ghzIntro .gi-path{stroke:#2EC8FF;stroke-dasharray:110;stroke-dashoffset:110;animation:giDraw .8s cubic-bezier(.65,0,.35,1) .1s forwards}
#ghzIntro .gi-word{font:700 40px "Space Grotesk","IBM Plex Sans",sans-serif;letter-spacing:.2px;color:#fff;white-space:nowrap}
#ghzIntro .gi-word span{display:inline-block;opacity:0;transform:translateY(10px);animation:giIn .38s ease forwards}
#ghzIntro .gi-word .c{color:#2EC8FF}
#ghzIntro .gi-scan{position:absolute;left:0;right:0;top:50%;height:1px;background:linear-gradient(90deg,transparent,rgba(46,200,255,.55),transparent);
  transform:scaleX(0);animation:giScan .9s ease .05s forwards;opacity:.7}
#ghzIntro .gi-skip{position:absolute;bottom:28px;left:50%;transform:translateX(-50%);color:#7f9bc4;font:500 12px "IBM Plex Sans",sans-serif;letter-spacing:.08em;opacity:0;animation:giFade .4s ease .7s forwards}
@keyframes giDraw{to{stroke-dashoffset:0}}
@keyframes giIn{to{opacity:1;transform:none}}
@keyframes giScan{60%{transform:scaleX(1);opacity:.7}100%{transform:scaleX(1);opacity:0}}
@keyframes giFade{to{opacity:1}}
@media (max-width:480px){#ghzIntro svg{width:64px}#ghzIntro .gi-word{font-size:28px}#ghzIntro .gi-logo{gap:12px}}
`;
  document.head.appendChild(st);
  const word = "GHz Academy".split("").map((ch, i) =>
    `<span class="${i > 3 ? "c" : ""}" style="animation-delay:${0.45 + i * 0.035}s">${ch === " " ? "&nbsp;" : ch}</span>`).join("");
  const el = document.createElement("div");
  el.id = "ghzIntro";
  el.setAttribute("aria-hidden", "true");
  el.innerHTML = `<div class="gi-scan"></div><div class="gi-logo"><svg viewBox="0 0 40 22" fill="none"><path class="gi-path" d="${WAVE}" stroke-width="2.6" stroke-linecap="round" pathLength="110"/></svg><div class="gi-word">${word}</div></div><div class="gi-skip">TAP TO SKIP</div>`;
  const mount = () => (document.body || root).appendChild(el);
  if (document.body) mount(); else document.addEventListener("DOMContentLoaded", mount, { once: true });

  let done = false;
  const finish = (instant) => {
    if (done) return; done = true;
    const logo = el.querySelector(".gi-logo");
    const target = document.querySelector("nav a.brand, a.brand");
    root.classList.remove("ghz-intro");
    if (!instant && target && logo) {
      // glide the big logo into the header logo's spot
      const a = logo.getBoundingClientRect(), b = target.getBoundingClientRect();
      const s = Math.max(0.2, Math.min(1, b.width / a.width));
      logo.style.transition = "transform .6s cubic-bezier(.65,0,.35,1)";
      logo.style.transform = `translate(${b.left - a.left}px, ${b.top + b.height / 2 - (a.top + a.height / 2)}px) scale(${s})`;
    }
    if (instant || !target) {
      el.classList.add("out");
      setTimeout(() => el.remove(), 380);
    } else {
      el.classList.add("clear");               // background fades, logo stays solid while it glides
      setTimeout(() => el.classList.add("out"), 560);
      setTimeout(() => el.remove(), 900);
    }
  };
  el.addEventListener("click", () => finish(true));
  const ready = new Promise((r) => (document.readyState === "complete" ? r() : window.addEventListener("load", r, { once: true })));
  const minShow = new Promise((r) => setTimeout(r, 1450));
  const cap = new Promise((r) => setTimeout(r, 3000));
  Promise.race([Promise.all([ready, minShow]), cap]).then(() => finish(false));
})();
