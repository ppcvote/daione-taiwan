import assert from "node:assert/strict";
import test from "node:test";
import { checkinMessage, extractPhones, familyPhones, smsUri } from "./checkin.js";

test("family plan phones are read from local text only", () => {
  assert.deepEqual(extractPhones("媽媽 0912-345-678\n爸爸 0987654321"), ["0912345678", "0987654321"]);
  assert.deepEqual(familyPhones({ phones: "0911111111", outOfArea: "阿姨 0922222222" }), ["0911111111", "0922222222"]);
});

test("check-in can use one household's phones", () => {
  const plan = {
    households: [
      { id: "home", phones: "0911111111" },
      { id: "parents", phones: "0922222222" },
    ],
    checkinHouseholdId: "parents",
  };
  assert.deepEqual(familyPhones(plan), ["0922222222"]);
});

test("check-in text includes coordinates and nearest shelter", () => {
  const text = checkinMessage({ lat: 25.03301, lon: 121.56542, shelterName: "測試收容" });
  assert.match(text, /我平安/);
  assert.match(text, /25\.03301, 121\.56542/);
  assert.match(text, /測試收容/);
});

test("sms link opens the phone composer and does not send", () => {
  const body = "我平安。";
  assert.equal(smsUri(["0912345678"], body, "iPhone"), "sms:0912345678&body=" + encodeURIComponent(body));
  assert.equal(smsUri(["0912345678"], body, "Android"), "sms:0912345678?body=" + encodeURIComponent(body));
});
