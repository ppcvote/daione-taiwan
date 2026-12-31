import assert from "node:assert/strict";
import test from "node:test";
import { emptyFamily, familyHasContent, familyPlanHtml, familySummary } from "./family-plan.js";

test("family plan stays on the listed fields and prints A4 or a wallet card", () => {
  const plan = { ...emptyFamily(), members: "王小明", meet1: "學校", phones: "0912", shareOptIn: true };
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
