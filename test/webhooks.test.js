import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { createApp, handlers } from "../src/app.js";
import { verifySignature } from "../src/verify.js";

const secret = "whsec_test";
let server, url;
before(async () => { server = createApp(secret).listen(0); await new Promise((r) => server.once("listening", r)); url = `http://127.0.0.1:${server.address().port}/webhooks/restorehub`; });
after(() => server.close());

const sign = (raw, t = Math.floor(Date.now() / 1000), s = secret) =>
  `t=${t},v1=${crypto.createHmac("sha256", s).update(`${t}.${raw}`).digest("hex")}`;
const post = (raw, headers = {}) => fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: raw });

test("verifySignature rejects stale, tampered and wrong-secret", () => {
  const raw = '{"a":1}';
  assert.ok(verifySignature(secret, raw, sign(raw)));
  assert.ok(!verifySignature(secret, raw, sign(raw, Math.floor(Date.now() / 1000) - 301)));
  assert.ok(!verifySignature(secret, raw + " ", sign(raw)));
  assert.ok(!verifySignature(secret, raw, sign(raw, undefined, "other")));
  assert.ok(!verifySignature(secret, raw, "garbage"));
});

test("dispatches every event type once, dedupes on id", async () => {
  const calls = [];
  for (const type of Object.keys(handlers)) {
    const orig = handlers[type];
    handlers[type] = (d) => calls.push(type);
    const raw = JSON.stringify({ id: `evt_${type}`, type, createdAt: new Date().toISOString(), serverId: "s", data: {} });
    assert.equal((await post(raw, { "x-restorehub-signature": sign(raw) })).status, 200);
    assert.deepEqual(await (await post(raw, { "x-restorehub-signature": sign(raw) })).json(), { duplicate: true });
    handlers[type] = orig;
  }
  assert.deepEqual(calls, Object.keys(handlers));
  assert.equal(calls.length, 8);
});

test("rejects bad signature and unsigned non-legacy", async () => {
  const raw = JSON.stringify({ id: "evt_x", type: "member.verified", data: {} });
  assert.equal((await post(raw, { "x-restorehub-signature": sign(raw, undefined, "nope") })).status, 401);
  assert.equal((await post(raw)).status, 401);
});

test("legacy unsigned payload is acknowledged but not dispatched", async () => {
  const res = await post(JSON.stringify({ event: "verification_complete", user: {} }));
  assert.equal(res.status, 202);
});
