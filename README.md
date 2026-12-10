# Restore Hub: Express webhooks quickstart

[![CI](https://github.com/restorehub-dev/restorehub-express-webhooks-quickstart/actions/workflows/ci.yml/badge.svg)](https://github.com/restorehub-dev/restorehub-express-webhooks-quickstart/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Receive signed [Restore Hub](https://restorehub.net) widget webhooks in Express 5: verify
`X-RestoreHub-Signature`, de-duplicate on event `id`, and dispatch all 8 event types.

## Run

```bash
cp .env.example .env     # paste the secret from POST /api/v1/servers/{id}/widget/webhook-secret
npm install
npm start                # POST https://your-host/webhooks/restorehub
npm test
```

Then point the widget at it (scope `widget:write`):

```bash
curl -X PUT "https://api.restorehub.net/api/v1/servers/$SERVER_ID/widget" \
  -H "Authorization: Bearer $RESTOREHUB_API_KEY" -H "content-type: application/json" \
  -d '{"isEnabled":true,"allowedOrigins":["https://example.com"],"buttonText":"Verify","buttonColor":"#5865F2","buttonTextColor":"#FFFFFF","webhookUrl":"https://your-host/webhooks/restorehub","webhookEvents":[]}'
```

PUT clears `webhookUrl`/`successRedirectUrl` when omitted, so always send them. Add `?dryRun=1` to preview.

## How it works

- Signature: `t=<unix seconds>,v1=<hex>`, where `v1 = HMAC-SHA256(secret, "${t}.${rawBody}")`.
  Verified on the raw bytes (`express.raw`) before JSON parsing, with a 300 s window and `timingSafeEqual`. See [src/verify.js](src/verify.js).
- Delivery is at-least-once, possibly out of order (8 retries, backoff from 10 s). Dedupe on `id`
  (`X-RestoreHub-Delivery`). This sample uses an in-memory `Set`: swap for Redis or a DB unique key in production.
- Return 2xx fast. A 4xx other than 408/429 is not retried.
- The legacy unsigned payload `{ "event": "verification_complete", ... }` is also POSTed on each widget sign-in.
  Signed events have `type`, legacy has `event`. This sample acknowledges legacy payloads and ignores them because they are unauthenticated.

| type | data |
|---|---|
| `member.verified` | `memberId, discordUserId, username, avatar` |
| `member.unverified` | `discordUserId, reason` |
| `member.token_revoked` | `discordUserId, detectedBy` |
| `member.joined_guild` / `member.left_guild` | `guildId, discordUserId` |
| `member.role_changed` | `guildId, discordUserId, added[], removed[], watchedRoleIds[]` |
| `pull.completed` / `pull.failed` | `source: "job"` or `"widget"`, plus job or member fields |

## SDK

`@restorehub/sdk` is not published to npm yet, so this sample has no dependency on it. Verification is 10 lines of `node:crypto`.

Docs: https://restorehub.net/docs · API reference: https://api.restorehub.net/api/v1/openapi.json
