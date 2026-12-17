// Cloudflare Pages Function: GET /api/paddle-config
// Hands the public Paddle.js settings to the pricing page. All values come from environment variables.
// The client-side token is meant to be public (it only starts checkouts). Never expose API keys or the webhook secret here.
export async function onRequestGet({ env }) {
  const token = env.PADDLE_CLIENT_TOKEN || "";
  const priceId = env.PADDLE_PRICE_ID || "";
  const environment = env.PADDLE_ENV === "production" ? "production" : "sandbox";
  const ready = Boolean(token && priceId);
  return new Response(JSON.stringify({ ready, environment, token: ready ? token : "", priceId: ready ? priceId : "" }), {
    status: 200,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
  });
}
