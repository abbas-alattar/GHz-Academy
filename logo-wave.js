/** Intro: when the website is opened, show the moving GHz wave briefly, then reveal the page. */
import { showLogoutWave } from "./logout-wave.js?v=r2";

(() => {
  let seen = false;
  try { seen = sessionStorage.getItem("ghz-intro") === "1"; } catch (_) {}
  const root = document.documentElement;
  if (seen) { root.classList.remove("ghz-intro"); return; } // once per visit, not every time someone comes back to the homepage
  try { sessionStorage.setItem("ghz-intro", "1"); } catch (_) {}
  let wave = null;
  try { wave = showLogoutWave(""); } catch (_) { root.classList.remove("ghz-intro"); return; }
  const ready = new Promise((r) => (document.readyState === "complete" ? r() : window.addEventListener("load", r, { once: true })));
  const cap = new Promise((r) => setTimeout(r, 3000)); // never block the page for long
  Promise.race([Promise.all([ready, wave.minTime(1200)]), cap]).then(() => { root.classList.remove("ghz-intro"); wave.hide(); });
})();
