/** Clicking the GHz Academy logo plays the academy wave, then goes home. */
import { showLogoutWave } from "./logout-wave.js?v=r2";

const SEL = "a.brand, a.foot-logo, a.co-brand, a.ghz-logo";
document.addEventListener("click", async (e) => {
  const a = e.target.closest && e.target.closest(SEL);
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || a.target === "_blank") return;
  const href = a.getAttribute("href") || "./index.html";
  e.preventDefault();
  e.stopPropagation();
  let wave = null;
  try { wave = showLogoutWave(""); } catch (_) {}
  try { await wave?.minTime(1000); } catch (_) {}
  const dest = new URL(href, location.href);
  const here = location.pathname.replace(/index\.html$/, "");
  const there = dest.pathname.replace(/index\.html$/, "");
  const onHome = href.startsWith("#") || (here === there && !dest.search);
  if (onHome) {
    window.scrollTo({ top: 0, behavior: "instant" });
    try { history.replaceState(null, "", location.pathname); } catch (_) {}
    wave?.hide();
  } else {
    location.href = href;
  }
}, true);
