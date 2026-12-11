import { test } from "node:test";
import assert from "node:assert/strict";
import { berlinDay, addDays, dayWindow } from "../src/core/time.js";

const at = (iso) => Date.parse(iso);

test("berlinDay switches at local midnight in winter (UTC+1)", () => {
  assert.equal(berlinDay(at("2026-12-10T22:59:59Z")), "2026-12-10");
  assert.equal(berlinDay(at("2026-12-10T23:00:00Z")), "2026-12-11");
});

test("berlinDay switches at local midnight in summer (UTC+2)", () => {
  assert.equal(berlinDay(at("2026-07-01T21:59:59Z")), "2026-07-01");
  assert.equal(berlinDay(at("2026-07-01T22:00:00Z")), "2026-07-02");
});

test("berlinDay around the spring change (2026-03-29)", () => {
  assert.equal(berlinDay(at("2026-03-28T22:59:59Z")), "2026-03-28");
  assert.equal(berlinDay(at("2026-03-28T23:00:00Z")), "2026-03-29");
  assert.equal(berlinDay(at("2026-03-29T00:59:59Z")), "2026-03-29", "01:59:59 CET");
  assert.equal(berlinDay(at("2026-03-29T01:00:00Z")), "2026-03-29", "03:00 CEST");
  assert.equal(berlinDay(at("2026-03-29T21:59:59Z")), "2026-03-29", "23:59:59 CEST");
  assert.equal(berlinDay(at("2026-03-29T22:00:00Z")), "2026-03-30");
});

test("berlinDay around the autumn change (2026-10-25)", () => {
  assert.equal(berlinDay(at("2026-10-24T21:59:59Z")), "2026-10-24");
  assert.equal(berlinDay(at("2026-10-24T22:00:00Z")), "2026-10-25");
  assert.equal(berlinDay(at("2026-10-25T00:59:59Z")), "2026-10-25", "02:59:59 CEST");
  assert.equal(berlinDay(at("2026-10-25T01:00:00Z")), "2026-10-25", "02:00 CET");
  assert.equal(berlinDay(at("2026-10-25T22:59:59Z")), "2026-10-25", "23:59:59 CET");
  assert.equal(berlinDay(at("2026-10-25T23:00:00Z")), "2026-10-26");
});

test("berlinDay across the new year", () => {
  assert.equal(berlinDay(at("2026-12-31T22:59:59Z")), "2026-12-31");
  assert.equal(berlinDay(at("2026-12-31T23:00:00Z")), "2027-01-01");
});

test("berlinDay matches the IANA zone every 30 minutes from 2024 to 2030", () => {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const end = at("2031-01-01T00:00:00Z");
  for (let t = at("2024-01-01T00:00:00Z"); t < end; t += 30 * 60 * 1000) {
    const expected = fmt.format(t);
    const actual = berlinDay(t);
    if (actual !== expected) assert.fail(`${new Date(t).toISOString()}: ${actual} != ${expected}`);
  }
});

test("addDays crosses months, years and leap days", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  assert.equal(addDays("2028-03-01", -1), "2028-02-29");
  assert.equal(addDays("2026-03-30", -27), "2026-03-03");
});

test("dayWindow lists 28 days, oldest first, ending today", () => {
  const w = dayWindow("2026-03-30");
  assert.equal(w.length, 28);
  assert.equal(w[0], "2026-03-03");
  assert.equal(w[27], "2026-03-30");
  assert.equal(new Set(w).size, 28);
  assert.deepEqual(dayWindow("2027-01-02", 3), ["2026-12-31", "2027-01-01", "2027-01-02"]);
});
