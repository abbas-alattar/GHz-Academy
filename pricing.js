// Pricing page: loads Paddle.js v2 and opens Paddle checkout for the configured price.
// Settings come from /api/paddle-config (Cloudflare Pages Function reading environment variables); nothing is hard-coded here.
const buy = document.getElementById("buy");
const note = document.getElementById("prNote");
const sandboxTag = document.getElementById("prSandbox");

function say(msg) { if (note) note.textContent = msg; }

function loadPaddle() {
  return new Promise((resolve, reject) => {
    if (window.Paddle) return resolve(window.Paddle);
    const s = document.createElement("script");
    s.src = "https://cdn.paddle.com/paddle/v2/paddle.js"; // always load Paddle.js straight from Paddle's CDN
    s.onload = () => resolve(window.Paddle);
    s.onerror = () => reject(new Error("Could not load Paddle.js"));
    document.head.appendChild(s);
  });
}

async function start() {
  let cfg;
  try {
    const r = await fetch("/api/paddle-config", { cache: "no-store" });
    if (!r.ok) throw new Error("config " + r.status);
    cfg = await r.json();
  } catch (_) {
    say("Online payment isn't available yet. Please contact us to enrol.");
    return;
  }
  if (!cfg || !cfg.ready) { say("Online payment isn't available yet. Please contact us to enrol."); return; }
  try {
    const Paddle = await loadPaddle();
    if (cfg.environment === "sandbox") {
      Paddle.Environment.set("sandbox"); // must run before Initialize
      if (sandboxTag) sandboxTag.hidden = false;
    }
    Paddle.Initialize({ token: cfg.token });
    buy.disabled = false;
    say("");
    buy.addEventListener("click", () => {
      Paddle.Checkout.open({ items: [{ priceId: cfg.priceId, quantity: 1 }] });
    });
  } catch (_) {
    say("Checkout could not load. Please try again in a moment.");
  }
}

start();
