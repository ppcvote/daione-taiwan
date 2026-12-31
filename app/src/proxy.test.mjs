import assert from "node:assert/strict";
import test from "node:test";
import { allowAlertsRequest } from "../server/alerts-proxy.mjs";
import { SECURITY_HEADERS } from "../server/security-headers.mjs";

test("alert proxy rate limit blocks a burst from the same client key", () => {
  const key = "test-client-" + Date.now();
  let allowed = 0;
  for (let i = 0; i < 31; i += 1) {
    if (allowAlertsRequest(key, 1_000)) allowed += 1;
  }
  assert.equal(allowed, 30);
  assert.equal(allowAlertsRequest(key, 1_000), false);
  assert.equal(allowAlertsRequest(key, 1_000 + 60_000), true);
});

test("security headers keep the app on its own origin", () => {
  assert.match(SECURITY_HEADERS["Content-Security-Policy"], /connect-src 'self'/);
  assert.equal(SECURITY_HEADERS["X-Content-Type-Options"], "nosniff");
  assert.match(SECURITY_HEADERS["Permissions-Policy"], /geolocation=\(self\)/);
  assert.equal(SECURITY_HEADERS["Strict-Transport-Security"], "max-age=31536000");
  assert.equal(SECURITY_HEADERS["Referrer-Policy"], "no-referrer");
});
