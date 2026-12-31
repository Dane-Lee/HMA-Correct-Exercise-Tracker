// Findings edited on the builder page (owner, 2026-12-31): "re-pick only the
// changed movements". Runs the real planner. Synthetic records only.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const html = readFileSync(fileURLToPath(new URL("../index.html", import.meta.url)), "utf8").split("\r\n").join("\n");
const block = html.slice(html.indexOf("const MOVEMENTS="), html.indexOf("const QUALITY_TYPES="));
const fnAt = html.indexOf("function repickMovement(");
const { repickMovement, planForRecord, coverKey, EXERCISE_CATEGORY, MOVEMENT_FAULTS, CAT_EXERCISES } = new Function(
  `${block}\n${html.slice(fnAt, html.indexOf("\n}\n", fnAt) + 3)}
   return { repickMovement, planForRecord, coverKey, EXERCISE_CATEGORY, MOVEMENT_FAULTS, CAT_EXERCISES };`)();

const KEYS = ["lunge", "sld", "shoulder", "trunk", "cervical"];
const ALL = Object.values(CAT_EXERCISES).flat().map((e) => e.id);
let seed = 9; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const ticks = (k) => Object.fromEntries(MOVEMENT_FAULTS[k].filter(() => rnd() < 0.3).map((f) => [f.id, f.label]));
const record = (n) => ({ id: `r${n}`, badge: "", type: "Initial", date: "2026-12-31", hypermobile: {}, qualityFocus: {},
  scores: Object.fromEntries(KEYS.map((k) => [k, [0, 1].map(() => ({ val: 1 + Math.floor(rnd() * 3) }))])),
  observations: Object.fromEntries(KEYS.map((k) => [k, ticks(k)])) });
const sorted = (o) => Object.keys(o).sort();

test("only the changed movement's exercises change, and nothing doubles up", () => {
  let changed = 0;
  for (let n = 0; n < 1500; n++) {
    const before = record(n), plan = planForRecord(before, []);
    const key = KEYS[n % 5], after = { ...before, observations: { ...before.observations, [key]: ticks(key) } };
    const p = repickMovement(key, before, after, plan.selected, plan.notes);
    for (const k of KEYS) if (k !== key) for (const id of plan.notes[k]?.ids || [])
      assert.ok(p.selected[id], `${k} lost ${id} when ${key} changed`);
    const mine = new Set(p.note?.ids || []), others = new Set(KEYS.filter((k) => k !== key).flatMap((k) => plan.notes[k]?.ids || []));
    for (const id of Object.keys(p.selected)) assert.ok(mine.has(id) || others.has(id), `${id} is left over from ${key}`);
    const covers = Object.keys(p.selected).map(coverKey);
    assert.equal(new Set(covers).size, covers.length, `two exercises for one job: ${sorted(p.selected)}`);
    if (sorted(p.selected).join() !== sorted(plan.selected).join()) changed++;
  }
  assert.ok(changed > 300, `findings changed the exercises only ${changed} times`);
});

test("a finding brings its exercise: loss of balance at a 1 brings Single Leg Stance", () => {
  const before = { ...record(1), scores: Object.fromEntries(KEYS.map((k) => [k, [{ val: k === "sld" ? 1 : 3 }, { val: k === "sld" ? 1 : 3 }]])), observations: {} };
  const plan = planForRecord(before, []);
  const p = repickMovement("sld", before, { ...before, observations: { sld: { "sld-control": "x" } } }, plan.selected, plan.notes);
  assert.ok(p.selected.s5);
  assert.equal(p.note.sources.s5, "faults");
});

test("exercises ticked by hand on other movements stay", () => {
  for (let n = 0; n < 200; n++) {
    const before = record(5000 + n), plan = planForRecord(before, []);
    const hand = ALL.filter((id) => EXERCISE_CATEGORY[id] !== "lunge" && !plan.selected[id] && rnd() < 0.1);
    const selected = { ...plan.selected, ...Object.fromEntries(hand.map((id) => [id, true])) };
    const p = repickMovement("lunge", before, { ...before, observations: { ...before.observations, lunge: ticks("lunge") } }, selected, plan.notes);
    for (const id of hand) assert.ok(p.selected[id], `${id} was ticked by hand and vanished`);
  }
});

test("a reopened program, which has no notes, is re-picked the same way", () => {
  for (let n = 0; n < 300; n++) {
    const before = record(9000 + n), plan = planForRecord(before, []), key = KEYS[n % 5];
    const after = { ...before, observations: { ...before.observations, [key]: ticks(key) } };
    assert.deepEqual(sorted(repickMovement(key, before, after, plan.selected, {}).selected),
      sorted(repickMovement(key, before, after, plan.selected, plan.notes).selected));
  }
});
