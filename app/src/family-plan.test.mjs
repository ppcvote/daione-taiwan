import assert from "node:assert/strict";
import test from "node:test";
import { addHousehold, emptyFamily, familyHasContent, familyPlanHtml, familySummary, normalizeFamily, updateHousehold } from "./family-plan.js";

test("family plan stays on the listed fields and prints A4 or a wallet card", () => {
  const plan = updateHousehold({ ...emptyFamily(), shareOptIn: true }, "home", { members: "王小明", meet1: "學校", phones: "0912" });
  assert.equal(familyHasContent(plan), true);
  assert.equal(familySummary(plan).members, "王小明");
  assert.equal("shareOptIn" in familySummary(plan), false);
  const a4 = familyPlanHtml(plan);
  const wallet = familyPlanHtml(plan, { wallet: true });
  assert.match(a4, /王小明/);
  assert.match(a4, /A4/);
  assert.match(a4, /只從這支手機印出/);
  assert.match(a4, /1991/);
  assert.match(wallet, /90mm 50mm/);
});

test("an empty family plan is not treated as filled", () => {
  assert.equal(familyHasContent(emptyFamily()), false);
});

test("an old single plan becomes the household 自己家 and a second household stays separate", () => {
  const migrated = normalizeFamily({ members: "王小明", meet1: "學校", phones: "0912345678" });
  assert.equal(migrated.households.length, 1);
  assert.equal(migrated.households[0].label, "自己家");
  assert.equal(migrated.members, "王小明");
  const two = addHousehold(migrated, "爸媽家");
  const saved = updateHousehold(two, two.activeId, { county: "屏東縣", phones: "0987654321", lat: 22.0, lon: 120.7 });
  assert.equal(saved.households.length, 2);
  assert.equal(saved.households[0].members, "王小明");
  assert.equal(saved.label, "爸媽家");
  assert.equal(familySummary(saved).households[1].county, "屏東縣");
  const html = familyPlanHtml(saved, { householdId: saved.activeId });
  assert.match(html, /爸媽家/);
  assert.match(html, /屏東縣/);
  assert.doesNotMatch(html, /王小明/);
});
