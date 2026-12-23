import test from "node:test";
import assert from "node:assert/strict";
import { defaultPlan, summarizePlan, unpaidCostCents } from "../src/calendar.ts";

test("unpaid full and half days affect annual cost but not paid balances", () => {
  const plan = defaultPlan();
  plan.bookings = {
    "2027-01-04": { type: "unpaid", duration: 1 },
    "2027-01-05": { type: "unpaid", duration: 0.5 },
    "2027-01-06": "vacation",
    "2027-01-07": { type: "overtime", duration: 0.5 },
    "2027-01-09": { type: "unpaid", duration: 1 },
    "2028-01-04": { type: "unpaid", duration: 1 }
  };
  const summary = summarizePlan(plan, 2027);
  assert.equal(summary.unpaidDays, 1.5);
  assert.equal(summary.vacationRemaining, 29);
  assert.equal(summary.overtimeRemaining, 36);
  assert.equal(unpaidCostCents(summary.unpaidDays, 12345), 18518);
  assert.equal(unpaidCostCents(summary.unpaidDays, 0), 0);
});
