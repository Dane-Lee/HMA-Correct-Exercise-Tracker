// The flag for pain an employee reported in Cadence (owner, 2026-10-14): the date,
// exercise and kind, on the record's row, cleared by resolving it in the Pain
// Queue, changing neither the program nor the referral. What counts as open is
// the suite's (test_suite_status.py); this is what the row does with it.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8").split("\r\n").join("\n");
const block = html.slice(html.indexOf("const LIGHT_STAMP_INTRODUCED_AT="), html.indexOf("\nfunction renderTable(){"));
const local = html.match(/function localDay\(d\)\{.*\}/)[0];
const esc = html.match(/const escHtml=.*;/)[0];

let shown = null, reply = null, saved = 0;
const api = new Function("records", "_findingsOverlay", "renderTable", "fetch", "location", "saveRecords", `
  let _findFrom=null;
  ${local}\n${esc}\n${block}
  return { painFlagHtml, showCadencePain, refreshSuiteRowLights, recordLight, from: () => _findFrom };`)(
  [{ id: "a", name: "Batman" }],
  (title, body) => { shown = title + body; return { querySelector: () => ({ focus() {} }) }; },
  () => {},
  async () => ({ ok: true, json: async () => reply }),
  { protocol: "http:", hostname: "127.0.0.1" },
  () => { saved++; },
);
const answer = async (pain) => {
  reply = { employees: {}, ...(pain ? { pain_reports: pain } : {}) };
  api.refreshSuiteRowLights();
  await new Promise((r) => setTimeout(r, 0));
};
const day = (y, m, d) => new Date(y, m - 1, d).toLocaleDateString();
const rec = { id: "a", name: "Batman" };

assert.equal(api.painFlagHtml(rec), "", "nothing until the suite answers");

await answer({ a: [{ date: "2026-12-28", exercise: "Bridge", kind: "Pain during" }] });
let flag = api.painFlagHtml(rec);
assert.ok(flag.includes(`Pain ${day(2026, 12, 28)}<`), "the day reported, not the day before");
assert.ok(flag.includes("Bridge, Pain during"), "exercise and kind on hover");
assert.equal(api.painFlagHtml({ id: "b" }), "", "nobody else's row");

await answer({ a: [
  { date: "2026-12-28", exercise: 'Bridge "<b>"', kind: "Pain during" },
  { date: "2026-12-20", exercise: "Pigeon Stretch", kind: "Discomfort" },
] });
flag = api.painFlagHtml(rec);
assert.ok(flag.includes("+1<") && !flag.includes("<b>"));
api.showCadencePain("a");
for (const t of ["Batman", "Pigeon Stretch", "Discomfort", day(2026, 12, 20)]) assert.ok(shown.includes(t), t);
assert.ok(!shown.includes("<b>"));
assert.equal(api.from(), "cad-pain-a", "closing puts the focus back on the flag");

await answer({});
assert.equal(api.painFlagHtml(rec), "", "resolved in Cadence, gone here");
await answer(null);
assert.equal(api.painFlagHtml(rec), "", "a suite too old to say so is not an error");

assert.equal(saved, 0, "never written to the record");
assert.doesNotMatch(html.slice(html.indexOf("function planForRecord("), html.indexOf("function planForRecord(") + 3000), /suitePain/);
