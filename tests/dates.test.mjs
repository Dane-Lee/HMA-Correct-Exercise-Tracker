// Dates with no time in them, read as that day HERE. Until 2026-12-31 every
// follow-up showed a day early in the US (new Date('YYYY-MM-DD') is midnight
// UTC), an assessment started in the evening was dated tomorrow, and the re-test
// went to Cadence as weeks when the form asks for months.
process.env.TZ = "America/Chicago";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8").split("\r\n").join("\n");
const start = html.indexOf("function localDay("), end = html.indexOf("// ---- Cadence plan payload", start);
const from = html.indexOf("function _isoPlusWeeks("), to = html.indexOf("\n// Filename only.", from);
assert.ok(start > 0 && end > start && from > 0 && to > from, "could not locate the date helpers");
const { getFuDate, getRetestDay, isoDay, _isoPlusWeeks, _isoPlusMonths } = new Function(
  `${html.slice(start, end)}\n${html.slice(from, to)}\nreturn { getFuDate, getRetestDay, isoDay, _isoPlusWeeks, _isoPlusMonths };`,
)();

assert.equal(new Date("2026-12-17").getDate(), 16, "the trap this guards against is live in this time zone");
const us = (y, m, d) => new Date(y, m - 1, d).toLocaleDateString();

assert.equal(getFuDate("2026-11-05", 6), us(2026, 12, 17));
assert.equal(getFuDate("2026-02-20", 6), us(2026, 4, 3), "across the spring clock change");
assert.equal(getRetestDay("2026-11-05", "4").toLocaleDateString(), us(2027, 3, 5));
assert.equal(isoDay(getRetestDay("2026-10-31", "4")), "2027-02-28", "no 31st in February");
assert.equal(isoDay(getRetestDay("2026-08-31", "4")), "2026-12-31");

// What Cadence is sent is the same day the sheet prints.
assert.equal(_isoPlusWeeks("2026-11-05", "6"), "2026-12-17");
assert.equal(_isoPlusMonths("2026-11-05", "4"), "2027-03-05");
assert.equal(_isoPlusMonths("2026-11-05", ""), null);
assert.equal(_isoPlusMonths("", "4"), null);

// Seven in the evening is still today.
assert.equal(isoDay(new Date(2026, 11, 31, 19, 0)), "2026-12-31");
// And nothing goes back to asking UTC what day it is.
assert.doesNotMatch(html, /toISOString\(\)\.split\('T'\)|valueAsDate|new Date\(rec\.date\)/);
