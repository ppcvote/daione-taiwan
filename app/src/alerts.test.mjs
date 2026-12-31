import assert from "node:assert/strict";
import test from "node:test";
import { alertMentionsCounty, countyAlerts, floodAlerts, isCurrentAlert } from "./alerts.js";

const cold = {
  id: "cold",
  status: "Actual",
  msgType: "Update",
  expires: "2099-01-02T01:00:00+08:00",
  description: "苗栗以北、宜蘭及金門局部地區有10度以下氣溫",
  areas: ["新北市雙溪區", "臺北市士林區"],
};

test("county match uses the official area or description and treats 台 as 臺", () => {
  assert.equal(alertMentionsCounty(cold, "臺北市"), true);
  assert.equal(alertMentionsCounty(cold, "台北市"), true);
  assert.equal(alertMentionsCounty(cold, "高雄市"), false);
});

test("cancelled or expired alerts are not current", () => {
  assert.equal(isCurrentAlert({ ...cold, msgType: "Cancel" }), false);
  assert.equal(isCurrentAlert({ ...cold, expires: "2020-01-01T00:00:00+08:00" }), false);
  assert.equal(countyAlerts([cold, { ...cold, id: "old", msgType: "Cancel" }], "臺北市").length, 1);
});

test("flood alerts keep official text and only the flood-related county notices", () => {
  const flood = {
    ...cold,
    id: "flood",
    title: "淹水示警",
    description: "臺北市士林區可能淹水",
  };
  const rows = floodAlerts([cold, flood], "臺北市");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].description, "臺北市士林區可能淹水");
});
