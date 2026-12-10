import express from "express";
import { verifySignature } from "./verify.js";

export const handlers = {
  "member.verified": (d) => console.log("verified", d.discordUserId, d.username),
  "member.unverified": (d) => console.log("unverified", d.discordUserId, d.reason),
  "member.token_revoked": (d) => console.log("token revoked", d.discordUserId, d.detectedBy),
  "member.joined_guild": (d) => console.log("joined", d.guildId, d.discordUserId),
  "member.left_guild": (d) => console.log("left", d.guildId, d.discordUserId),
  "member.role_changed": (d) => console.log("roles", d.discordUserId, "+", d.added, "-", d.removed),
  "pull.completed": (d) => console.log("pull completed", d.source, d.pullJobId ?? d.discordUserId),
  "pull.failed": (d) => console.log("pull failed", d.source, d.reason),
};

export function createApp(secret = process.env.RESTOREHUB_WEBHOOK_SECRET) {
  const app = express();
  // shortcut: in-memory dedupe, lost on restart and not shared across instances; use Redis/DB in production.
  const seen = new Set();

  // Raw body: the signature covers the exact bytes, so parse JSON only after verifying.
  app.post("/webhooks/restorehub", express.raw({ type: "*/*" }), async (req, res) => {
    const raw = req.body?.toString("utf8") ?? "";
    const sig = req.get("x-restorehub-signature");
    let body;
    try { body = JSON.parse(raw); } catch { return res.status(400).json({ error: "invalid JSON" }); }

    if (!sig) {
      // Legacy unsigned widget payload ({ event: "verification_complete" }). Unauthenticated: never trust it for access.
      if (body.event === "verification_complete") return res.status(202).json({ ignored: "legacy" });
      return res.status(401).json({ error: "missing signature" });
    }
    if (!verifySignature(secret, raw, sig)) return res.status(401).json({ error: "bad signature" });
    if (seen.has(body.id)) return res.json({ duplicate: true });

    const handler = handlers[body.type];
    if (handler) await handler(body.data ?? {}, body);
    seen.add(body.id);
    res.json({ ok: true });
  });
  return app;
}
