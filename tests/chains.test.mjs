// Progression chains: PROGRESSION-CHAINS-DRAFT.md in the suite, approved
// 2026-12-21, and the owner's answer of 2026-12-31: the score decides the step,
// and Follow-Ups move up. Synthetic records only.

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const html = readFileSync(fileURLToPath(new URL("../index.html", import.meta.url)), "utf8");
const start = html.indexOf("const MOVEMENTS=");
const end = html.indexOf("const QUALITY_TYPES=");
assert.ok(start > 0 && end > start, "could not locate the planner block");
const { suggestPlan, planForRecord, scoredLower, chainStep, CHAINS, coverKey, CHAIN_AT, HAND_PICK_ONLY,
  EX_STAGE, EX_TYPE, EXERCISE_CATEGORY, CAT_EXERCISES, MOVEMENT_FAULTS } =
  new Function(`${html.slice(start, end)}; return { suggestPlan, planForRecord, scoredLower, chainStep, CHAINS,
    coverKey, CHAIN_AT, HAND_PICK_ONLY, EX_STAGE, EX_TYPE, EXERCISE_CATEGORY, CAT_EXERCISES, MOVEMENT_FAULTS };`)();

const KEYS = ["lunge", "sld", "shoulder", "trunk", "cervical"];
const NAME = Object.fromEntries(Object.values(CAT_EXERCISES).flat().map((e) => [e.id, e.name]));

test("the 14 chains are the ones he approved, by name", () => {
  assert.deepEqual(CHAINS.map((c) => c.map((id) => NAME[id]).join(" > ")), [
    "Wall Squat > Reverse Lunge > High Step Up",
    "Gluteal Isometric > Medial Stabilization Lunge",
    "Bridge > Bridge Marches",
    "Fire Hydrants > Wide Stance Walking",
    "Single Leg Sit to Stand > Single Leg Squat",
    "Single Leg Stance > Single Leg Balance > Single Leg Toe Touches > Single Leg Clock Balance > Single Leg Forward Balance > Cross Over Jumps",
    "Tandem Balance > Forward Walk with Head Turn > Frankenstein Walk",
    'Prone Scapular Retraction "W" > Prone Scapular Retraction "T" > Scapular Retraction "Y" > Prone Scapular Retraction "I"',
    "Ball on Wall Stabilization > Wall Walks",
    "Side Lying T-Spine Rotation > Thread the Needle with Extension",
    'Half-Kneeling Anti-Rotation Band Hold > Anti Rotation Squat > Short Arc Rotation > Diagonal Extension "Sword" > Diagonal Chop > Rotation Lunge',
    "Dead Bug > Plank",
    "Bird Dog > Superman",
    "Chin Tuck > Isometric Cervical Retraction",
  ]);
});

test("one chain each, inside one movement, low-load before loaded", () => {
  const all = CHAINS.flat();
  assert.equal(new Set(all).size, all.length, "an exercise is in two chains");
  for (const c of CHAINS) {
    assert.equal(new Set(c.map((id) => EXERCISE_CATEGORY[id])).size, 1, `${c} crosses movements`);
    const loaded = c.map((id) => EX_STAGE[id] === "integrate");
    assert.deepEqual(loaded, [...loaded].sort((a, b) => a - b), `${c}: a loaded step comes before a low-load one`);
    c.forEach((id, i) => {
      assert.equal(chainStep(id, 1), c[i + 1] || null);
      assert.equal(chainStep(id, -1), c[i - 1] || null);
    });
  }
  assert.equal(chainStep("l1", 1), null, "a stretch has no step up");
});

let seed = 3; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const randomEntries = () => KEYS.map((key) => ({ key, left: 1 + Math.floor(rnd() * 3), right: 1 + Math.floor(rnd() * 3),
  isHyper: rnd() < 0.1, faultIds: MOVEMENT_FAULTS[key].map((f) => f.id).filter(() => rnd() < 0.3), quality: [] }));

// Bird Dog > Superman is the one chain with two low-load steps for different
// areas (front of the core, back of it). Superman is the library's only low-load
// back-of-core exercise, so it is still that job's pick on a first visit;
// withholding it would leave Trunk short of his side-score table. So "first
// step" means the first step for the job the pick is doing.
test("the score decides the step: the seed never changes which step of a chain", () => {
  for (let n = 0; n < 400; n++) {
    // Not hypermobile, for the reason in the next test.
    const e = randomEntries().map((x) => ({ ...x, isHyper: false, faultIds: x.faultIds.filter((f) => f !== "sh-overlap") })), step = {};
    for (let s = 0; s < 8; s++) {
      const p = suggestPlan(e, { seed: `p${s}` });
      for (const k of KEYS) for (const id of p[k].ids) {
        if (!CHAIN_AT[id]) continue;
        const at = `${k} ${CHAIN_AT[id].chain} ${EX_STAGE[id] || ""} ${coverKey(id)}`;
        assert.equal(step[at] ??= id, id, `${at}: ${NAME[step[at]]} for one person and ${NAME[id]} for another`);
      }
    }
  }
});

test("a 1 starts on the first step; a 2 starts higher", () => {
  for (let n = 0; n < 1500; n++) {
    // Not hypermobile: that needs a stabilization exercise, and Bridge is a
    // strength one, so there Bridge Marches is the first step that fits.
    const e = randomEntries().map((x) => ({ ...x, isHyper: false, faultIds: x.faultIds.filter((f) => f !== "sh-overlap") }));
    const p = suggestPlan(e, { seed: `f${n}` });
    for (const { key, left, right } of e) for (const id of p[key].ids) {
      if (!CHAIN_AT[id] || Math.min(left, right) > 1) continue;
      const job = CHAINS[CHAIN_AT[id].chain].filter((x) => coverKey(x) === coverKey(id));
      assert.equal(id, job[0], `${key} at a 1 started on ${NAME[id]}`);
    }
  }
  const sld = (L, R, faultIds = []) => suggestPlan([{ key: "sld", left: L, right: R, faultIds }], { seed: "a" }).sld.ids;
  const knee = ["sld-knee-valgus"];
  assert.ok(sld(1, 1, knee).includes("s3"), "Bridge at a 1");
  assert.ok(sld(2, 2, knee).includes("s4") && !sld(2, 2, knee).includes("s3"), "Bridge Marches at a 2");
  assert.ok(sld(1, 1, ["sld-control"]).includes("s5"), "loss of balance at a 1: Single Leg Stance, not Bridge");
  assert.ok(sld(2, 2, ["sld-control"]).includes("b3"), "and at a 2 the first loaded step");
});

const scores = (v) => Object.fromEntries(KEYS.map((k) => [k, (v[k] || [3, 3]).map((val) => ({ val, pain: false }))]));
const rec = (id, type, date, v, observations = {}) => ({ id, badge: "1001", type, date, scores: scores(v), observations });
const withProgram = (r, ids) => ({ ...r, program: { finalized_at: r.date, exercises: ids.map((id) => ({ id })) } });
const picks = (r, all) => Object.keys(planForRecord(r, all).selected);

test("a Follow-Up at the same score moves up one step, and says so", () => {
  const first = withProgram(rec("a", "Initial", "2026-01-01", { sld: [1, 1] }), ["s1", "s3", "s9"]);
  const plan = planForRecord(rec("b", "Follow-Up", "2026-02-01", { sld: [1, 1] }), [first]);
  assert.ok(plan.selected.s4 && !plan.selected.s3, "Bridge to Bridge Marches");
  assert.deepEqual(plan.notes.sld.movedUp, [{ id: "s4", from: "s3" }]);
  const trunk = withProgram(rec("c", "Initial", "2026-01-01", { trunk: [1, 1] }), ["l6"]);
  assert.ok(picks(rec("d", "Follow-Up", "2026-02-01", { trunk: [1, 1] }), [trunk]).includes("co4"),
    "Bird Dog to Superman, though they work different areas");
});

test("the longest chain is climbed one step a visit and never past Forward Balance", () => {
  const f = { sld: { "sld-control": true } };
  const got = []; let all = [];
  for (let i = 0; i < 5; i++) {
    const r = rec(`v${i}`, i ? "Follow-Up" : "Initial", `2026-0${i + 1}-01`, { sld: [2, 3] }, f);
    const ids = picks(r, all); got.push(ids.join()); all = [...all, withProgram(r, ids)];
  }
  assert.deepEqual(got, ["b3", "b7", "b8", "b8", "b8"]);
});

test("a 1 never gets a loaded step, whatever was on the last program", () => {
  for (let n = 0; n < 1500; n++) {
    const e = randomEntries();
    const avoid = new Set(Object.keys(NAME).filter(() => rnd() < 0.3));
    const p = suggestPlan(e, { seed: `x${n}`, avoid });
    for (const { key, left, right } of e) for (const id of p[key].ids) {
      if (Math.min(left, right) <= 1) assert.notEqual(EX_STAGE[id], "integrate", `${key} at a 1 got ${NAME[id]}`);
      assert.ok(!HAND_PICK_ONLY.has(id), `${NAME[id]} was suggested`);
    }
    // Never down: nothing suggested is below a step already done, unless the
    // score no longer allows the higher ones.
    for (const { id, from } of KEYS.flatMap((k) => p[k].movedUp))
      assert.ok(CHAIN_AT[id].chain === CHAIN_AT[from].chain && CHAIN_AT[id].step > CHAIN_AT[from].step);
  }
});

test("a movement that scored lower does not move up; pain is still a referral", () => {
  const first = withProgram(rec("a", "Initial", "2026-01-01", { sld: [2, 2] }), ["s3"]);
  const worse = rec("b", "Follow-Up", "2026-02-01", { sld: [1, 2] });
  assert.deepEqual([...scoredLower(worse, first)], ["sld"]);
  const plan = planForRecord(worse, [first]);
  assert.ok(plan.selected.s3 && !plan.selected.s4, "stays on Bridge");
  assert.ok(plan.notes.sld.held);
  assert.deepEqual([...scoredLower(rec("c", "Follow-Up", "2026-02-01", { sld: [2, 3] }), first)], [], "better is not lower");
  assert.deepEqual([...scoredLower(rec("c", "Follow-Up", "2026-02-01", { sld: [2, 2] }), first)], [], "the same is not lower");
  const hurt = rec("d", "Follow-Up", "2026-02-01", { sld: [0, 2] });
  assert.deepEqual([...scoredLower(hurt, first)], ["sld"]);
  assert.deepEqual(picks(hurt, [first]), []);
  const blank = rec("e", "Follow-Up", "2026-02-01", { sld: [null, 1] });
  assert.deepEqual([...scoredLower(blank, first)], [], "an unscored side is not compared");
});
