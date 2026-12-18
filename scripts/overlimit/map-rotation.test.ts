import assert from "node:assert/strict";
import test from "node:test";
import { getRotationDateKey, getRotationPeriodState, resolveRotationTiming } from "../../lib/overlimit-map-rotation";
import type { OverlimitMapRotationSchedule } from "../../types";

test("rotation days roll over at 02:00 Shanghai time, including New Year's Day", () => {
  assert.equal(getRotationDateKey(new Date("2026-12-21T01:59:59+08:00")), "2026-12-20");
  assert.equal(getRotationDateKey(new Date("2026-12-21T02:00:00+08:00")), "2026-12-21");
  assert.equal(getRotationDateKey(new Date("2027-01-01T01:59:59+08:00")), "2026-12-31");
  assert.equal(getRotationDateKey(new Date("2027-01-01T02:00:00+08:00")), "2027-01-01");
});

test("explicit rotation periods remain active across the year boundary", () => {
  const schedule: OverlimitMapRotationSchedule = { season: 2026, timezone: "Asia/Shanghai", periods: [
    { startDate: "2026-12-28", endDate: "2027-01-03", maps: [] },
    { startDate: "2027-01-04", endDate: "2027-01-10", maps: [] },
  ] };
  assert.equal(resolveRotationTiming(schedule, "2027-01-01").featuredPeriod, schedule.periods[0]);
  assert.equal(getRotationPeriodState(schedule.periods[0], schedule, "2027-01-01"), "current");
  assert.equal(resolveRotationTiming(schedule, "2027-01-04").featuredPeriod, schedule.periods[1]);
  assert.equal(getRotationPeriodState(schedule.periods[0], schedule, "2027-01-04"), "past");
  assert.equal(resolveRotationTiming(schedule, "2027-01-11").phase, "ended");
});

test("season-end periods remain current after the schedule's starting year", () => {
  const schedule: OverlimitMapRotationSchedule = { season: 2026, timezone: "Asia/Shanghai", periods: [
    { startDate: "2027-01-11", endDate: null, endLabel: "赛季结束", maps: [] },
  ] };
  assert.equal(resolveRotationTiming(schedule, "2027-01-11").phase, "current");
  assert.equal(getRotationPeriodState(schedule.periods[0], schedule, "2027-01-21"), "current");
});
