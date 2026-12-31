// The reminder before Save + Build Exercise Sheet (owner, 2026-12-31): asked
// once, only when a movement scored 1 or 2 has nothing ticked. Runs the real
// functions against a stub page. Synthetic records only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const html = readFileSync(fileURLToPath(new URL("../index.html", import.meta.url)), "utf8").split("\r\n").join("\n");
const block = html.slice(html.indexOf("let _findingsAsked=false;"), html.indexOf("/* A SHIFT THE PICKER DOES NOT LIST"));
const KEYS = ["lunge", "sld", "shoulder", "trunk", "cervical"];

function page(form, { records = [], editingId = null } = {}) {
  const els = {}, built = [], opened = [];
  const el = (id) => (els[id] ??= { id, style: {}, focus() {}, scrollIntoView() {}, addEventListener() {} });
  const document = { getElementById: el, querySelectorAll: (q) => [{ classList: { add: () => opened.push(q) } }] };
  const api = new Function("document", "MOVEMENTS", "records", "editingId", "getFormData", "validateRecord",
    "applyFormToRecords", "saveRecords", "clearForm", "renderTable", "openExerciseBuilder",
    `${block}; return { saveAndBuildSheet, answerFindings, asked: () => _findingsAsked };`)(
    document, KEYS.map((key) => ({ key, label: key })), records, editingId, () => form, () => true,
    (d) => d, () => {}, () => {}, () => {}, (r) => built.push(r));
  const asking = () => els["findings-ask-overlay"]?.style.cssText?.includes("flex") && els["findings-ask-overlay"].style.display !== "none";
  return { ...api, els, built, opened, asking };
}
const form = (scores, observations = {}, qualityFocus = {}) => ({ observations, qualityFocus,
  scores: Object.fromEntries(KEYS.map((k) => [k, (scores[k] || [3, 3]).map((val) => ({ val }))])) });

test("asks first, naming only the movements that need it, and builds nothing yet", () => {
  const p = page(form({ lunge: [1, 2], sld: [2, 2], trunk: [0, 1] }, { sld: { "sld-control": "x" } }));
  p.saveAndBuildSheet();
  assert.ok(p.asking());
  assert.equal(p.built.length, 0);
  const text = p.els["findings-ask-overlay"].innerHTML;
  assert.match(text, /<strong>lunge<\/strong>/);
  for (const k of ["sld", "shoulder", "trunk", "cervical"]) assert.doesNotMatch(text, new RegExp(`<strong>${k}`), `${k} does not need it`);
});

test("No builds the sheet at once", () => {
  const p = page(form({ lunge: [1, 1] }));
  p.saveAndBuildSheet(); p.answerFindings(false);
  assert.equal(p.built.length, 1);
});

test("Yes opens every movement's two drop-downs; the next click builds without asking", () => {
  const p = page(form({ lunge: [1, 1] }));
  p.saveAndBuildSheet(); p.answerFindings(true);
  assert.equal(p.built.length, 0);
  for (const k of KEYS) for (const t of ["obs", "focus"]) assert.equal(p.els[`${t}-${k}`].style.display, "block", `${t}-${k}`);
  p.saveAndBuildSheet();                       // still nothing ticked
  assert.equal(p.built.length, 1);
});

test("not asked when nothing needs it, or when a saved program will be restored", () => {
  for (const f of [form({}), form({ lunge: [1, 1] }, {}, { lunge: ["strength"] }), form({ lunge: [0, 1] })]) {
    const p = page(f); p.saveAndBuildSheet(); assert.equal(p.built.length, 1);
  }
  const p = page(form({ lunge: [1, 1] }), { records: [{ id: "a", program: { exercises: [] } }], editingId: "a" });
  p.saveAndBuildSheet(); assert.equal(p.built.length, 1);
});

test("clearing the form or opening another record asks again", () => {
  for (const fn of ["clearForm", "editRecord"]) {
    const at = html.indexOf(`function ${fn}(`);
    assert.match(html.slice(at, at + 200), /_findingsAsked=false/, fn);
  }
});
