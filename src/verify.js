import crypto from "node:crypto";

// X-RestoreHub-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of `${t}.${rawBody}`>
export function verifySignature(secret, rawBody, header, toleranceSec = 300, now = Date.now() / 1000) {
  if (!secret || !header) return false;
  const { t, v1 } = Object.fromEntries(header.split(",").map((p) => p.trim().split("=")));
  if (!t || !v1 || Math.abs(now - Number(t)) > toleranceSec) return false;
  const expected = crypto.createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex");
  return v1.length === expected.length && crypto.timingSafeEqual(Buffer.from(v1), Buffer.from(expected));
}
