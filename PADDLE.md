# Paddle (sandbox) setup

Runs on **Cloudflare Pages** (the `functions/` folder is served as Pages Functions).

## Environment variables
Set in Cloudflare Pages > Settings > Variables and Secrets. For local runs copy `.dev.vars.example` to `.dev.vars` (git-ignored).

| Name | What | Secret? |
|---|---|---|
| `PADDLE_ENV` | `sandbox` (default) or `production` | no |
| `PADDLE_CLIENT_TOKEN` | Client-side token (Paddle > Developer tools > Authentication). Public by design. | no |
| `PADDLE_PRICE_ID` | Price ID (`pri_...`) of the product to sell | no |
| `PADDLE_WEBHOOK_SECRET` | Endpoint secret key of the notification destination | **yes** |
| `PADDLE_WEBHOOK_TOLERANCE_SECONDS` | Optional replay window, default 5 | no |

Never put an API key in the page or the repo.

## Paddle sandbox dashboard
1. Create a product and a price, copy the `pri_...` ID.
2. Create a client-side token.
3. Notifications > New destination: type URL, `https://<your-domain>/api/webhooks`, subscribe to the transaction/subscription events you need. Copy its secret key.

## Routes
- `/pricing.html` loads `/api/paddle-config`, initialises Paddle.js v2 and opens checkout on Buy.
- `POST /api/webhooks` verifies `Paddle-Signature` (HMAC-SHA256 of `ts:rawBody`, replay window, constant-time compare) and answers 400 if invalid.
