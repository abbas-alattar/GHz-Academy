// Cloudflare Pages Function: POST /api/webhooks
// Receives Paddle webhooks and verifies the Paddle-Signature header before trusting anything in the body.
// Paddle signs "<ts>:<raw request body>" with HMAC-SHA256 using the notification destination's secret key.
// Required environment variable: PADDLE_WEBHOOK_SECRET (the endpoint secret key, starts with pdl_ntfset_...).
// Optional: PADDLE_WEBHOOK_TOLERANCE_SECONDS (default 5, as in Paddle's SDKs).

const enc = new TextEncoder();

function hex(buf) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Compare two hex strings without leaking where they differ.
function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function verifyPaddleSignature(rawBody, header, secret, toleranceSeconds = 5, nowMs = Date.now()) {
  if (!header || !secret) return false;
  let ts = "";
  const signatures = [];
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k === "ts") ts = v;
    else if (k === "h1") signatures.push(v.toLowerCase());
  }
  if (!ts || !signatures.length || !/^\d+$/.test(ts)) return false;
  if (toleranceSeconds > 0 && Math.abs(nowMs - Number(ts) * 1000) > toleranceSeconds * 1000) return false;
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const expected = hex(await crypto.subtle.sign("HMAC", key, enc.encode(ts + ":" + rawBody)));
  return signatures.some((s) => safeEqual(s, expected));
}

export async function onRequestPost({ request, env }) {
  const secret = env.PADDLE_WEBHOOK_SECRET;
  if (!secret) return new Response("Webhook secret is not configured", { status: 500 });
  // The signature covers the exact bytes Paddle sent, so read the body as raw text and do not re-serialise it.
  const rawBody = await request.text();
  const tolerance = Number(env.PADDLE_WEBHOOK_TOLERANCE_SECONDS || 5);
  const ok = await verifyPaddleSignature(rawBody, request.headers.get("Paddle-Signature"), secret, tolerance);
  if (!ok) return new Response("Invalid signature", { status: 400 });

  let event;
  try { event = JSON.parse(rawBody); } catch (_) { return new Response("Bad JSON", { status: 400 }); }

  // Verified. Handle the events you care about here. Keep it quick and answer 200 so Paddle does not retry.
  switch (event.event_type) {
    case "transaction.completed":
    case "transaction.paid":
    case "subscription.created":
    case "subscription.activated":
      console.log("Paddle event", event.event_type, event.event_id);
      break;
    default:
      break;
  }
  return new Response(JSON.stringify({ received: true }), { status: 200, headers: { "Content-Type": "application/json" } });
}
