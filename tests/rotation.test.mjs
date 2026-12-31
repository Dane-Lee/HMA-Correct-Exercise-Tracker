// Rotation between exercises that do the same job, and the owner's lists.
//
// Owner, 2026-12-16 (SELECTION-AUDIT.md, D1 and D2):
// - D1: when exercises do the same job at the same level, the pick rotates
//   instead of always going to the first one. The same record always gets the
//   same sheet. Different people get different exercises. A Follow-Up or
//   Re-Assessment prefers one the person did not have last time, found by
//   badge number.
//   Since 2026-12-31 (owner: "the score decides") this holds between stretches and
//   between different chains. Steps of one progression chain follow the score and
//   the last program instead: tests/chains.test.mjs.
// - D2: one list per movement (SCORE_ORDER) decides what a movement gets from
//   its score alone, in the order he approved.
//
// The regroup of 2026-12-21 moved eight exercises between movements and left
// SCORE_ORDER naming them under their old ones. Nothing caught it, because
// scoreRank quietly ranks an unlisted exercise last. The list checks below
// would have.
//
// Synthetic records only.

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const html = readFileSync(fileURLToPath(new URL("../index.html", import.meta.url)), "utf8");
const start = html.indexOf("const MOVEMENTS=");
const end = html.indexOf("const QUALITY_TYPES=");
assert.ok(start > 0 && end > start, "could not locate the planner block");
const {
  suggestPlan, planForRecord, lastProgramIds, SCORE_ORDER, HAND_PICK_ONLY, NO_ROTATE,
  CHAIN_AT, rotGroup, KIND_OF_TYPE, EX_TYPE, EX_STAGE, EXERCISE_CATEGORY, CAT_EXERCISES,
} = new Function(`${html.slice(start, end)}; return { suggestPlan, planForRecord, lastProgramIds,
  SCORE_ORDER, HAND_PICK_ONLY, NO_ROTATE, CHAIN_AT, rotGroup, KIND_OF_TYPE, EX_TYPE, EX_STAGE,
  EXERCISE_CATEGORY, CAT_EXERCISES };`)();

const KEYS = ["lunge", "sld", "shoulder", "trunk", "cervical"];
const ALL_IDS = new Set(Object.values(CAT_EXERCISES).flat().map((e) => e.id));
const kindOf = (id) => KIND_OF_TYPE[EX_TYPE[id]] === "lengthen" ? "stretch"
  : EX_STAGE[id] === "integrate" ? "loaded" : "activation";

test("his lists name each exercise once, under the movement it belongs to now", () => {
  const seen = new Map();
  for (const key of KEYS) {
    const lists = SCORE_ORDER[key];
    assert.ok(lists, `${key} has no list`);
    for (const [kind, jobs] of Object.entries(lists)) for (const job of jobs) for (const id of job) {
      assert.ok(ALL_IDS.has(id), `${key} ${kind}: ${id} is not in the library`);
      assert.ok(!seen.has(id), `${id} is listed twice (${seen.get(id)} and ${key} ${kind})`);
      seen.set(id, `${key} ${kind}`);
      assert.equal(EXERCISE_CATEGORY[id], key,
        `${id} is listed under ${key} but lives under ${EXERCISE_CATEGORY[id]}: moved without re-slotting`);
      assert.equal(kindOf(id), kind, `${id} is listed as ${kind} but is a ${kindOf(id)} exercise, so it is never found there`);
      assert.ok(!HAND_PICK_ONLY.has(id), `${id} is hand-pick only and must not be listed`);
    }
  }
});

test("exercises listed together do the same job, so they really rotate", () => {
  for (const key of KEYS) for (const [kind, jobs] of Object.entries(SCORE_ORDER[key])) for (const job of jobs) {
    const groups = new Set(job.map(rotGroup));
    assert.equal(groups.size, 1, `${key} ${kind} [${job}] mixes jobs: ${[...groups].join(" / ")}`);
  }
  for (const id of NO_ROTATE) assert.equal(rotGroup(id), id, `${id} must never swap`);
});

// Five movements at 2/2 with nothing ticked: the case where every person used
// to get the identical sheet.
const plain = (L, R) => KEYS.map((key) => ({ key, left: L, right: R, isHyper: false, faultIds: [], quality: [] }));
const FINDING = { lunge: "lunge-control", sld: "sld-control", shoulder: "sh-top-reach", trunk: "trunk-rom", cervical: "cerv-rom" };
const sheet = (plan) => KEYS.map((k) => plan[k].ids.join(",")).join(" | ");

test("the same record always gets the same sheet; different records differ", () => {
  for (const [L, R] of [[1, 1], [2, 1], [2, 2], [3, 2]]) {
    assert.equal(sheet(suggestPlan(plain(L, R), { seed: "rec-1" })), sheet(suggestPlan(plain(L, R), { seed: "rec-1" })),
      `${L}/${R}: the same seed gave two sheets`);
  }
  for (const [L, R] of [[1, 1], [2, 2]]) {
    const distinct = new Set(Array.from({ length: 60 }, (_, i) => sheet(suggestPlan(plain(L, R), { seed: `rec-${i}` }))));
    assert.ok(distinct.size >= 20, `60 people at ${L}/${R} got only ${distinct.size} different sheets`);
  }
});

// Owner, 2026-12-31: with nothing ticked the area rotates too.
test("nothing ticked: the area rotates inside his lists; the kinds and the count do not", () => {
  const areas = {};
  for (const [L, R] of [[1, 1], [1, 2], [1, 3], [2, 2], [2, 3]]) for (const key of KEYS) {
    const alone = (seed) => suggestPlan([{ key, left: L, right: R, faultIds: [], quality: [] }], { seed })[key];
    const kinds = (p) => p.ids.map(kindOf).join();
    for (let i = 0; i < 60; i++) {
      const p = alone(`p${i}`);
      assert.equal(kinds(p), kinds(alone("p0")), `${key} ${L}/${R}: the kinds of work changed with the person`);
      for (const id of p.ids) {
        assert.ok(SCORE_ORDER[key][kindOf(id)].flat().includes(id), `${key}: ${id} is not on his list`);
        (areas[`${key} ${kindOf(id)}`] ??= new Set()).add(rotGroup(id));
      }
    }
  }
  // Every job on his lists comes up for someone.
  for (const key of KEYS) for (const [kind, jobs] of Object.entries(SCORE_ORDER[key])) if (jobs.length)
    assert.equal(areas[`${key} ${kind}`].size, jobs.length, `${key} ${kind}: some of his areas never come up`);
});

test("a ticked finding or quality puts his order back in charge", () => {
  const first = (seed, extra) => suggestPlan([{ key: "sld", left: 1, right: 3, faultIds: [], quality: [], ...extra }], { seed }).sld.ids[1];
  for (let i = 0; i < 40; i++) {
    assert.equal(first(`p${i}`, { faultIds: ["sld-control"] }), "s5");
    assert.equal(first(`p${i}`, { faultIds: ["sld-hips-level"] }), "s6");
  }
  // Effort points at nothing, so it counts as nothing ticked.
  assert.ok(new Set(Array.from({ length: 40 }, (_, i) => first(`p${i}`, { faultIds: ["sld-effort"] }))).size > 1);
});

test("with findings ticked, rotation changes which exercise does a job, never which jobs", () => {
  for (const [L, R] of [[1, 1], [1, 2], [2, 1], [2, 2], [2, 3], [3, 2]]) {
    const jobs = (seed) => { const p = suggestPlan(plain(L, R).map((e) => ({ ...e, faultIds: [FINDING[e.key]] })), { seed });
      return KEYS.map((k) => p[k].ids.map(rotGroup).sort().join(",")).join(" | "); };
    const first = jobs("a");
    for (let i = 0; i < 25; i++) assert.equal(jobs(`p${i}`), first, `${L}/${R}: the jobs changed with the seed`);
  }
});

test("a Follow-Up prefers, within each job, what the person did not have last time", () => {
  const ticked = (L, R) => plain(L, R).map((e) => ({ ...e, faultIds: [FINDING[e.key]] }));
  let checked = 0;
  for (const [L, R] of [[1, 1], [2, 1], [2, 2], [3, 2]]) for (let i = 0; i < 20; i++) {
    const before = suggestPlan(ticked(L, R), { seed: `x${i}` });
    const last = new Set(KEYS.flatMap((k) => before[k].ids));
    const after = suggestPlan(ticked(L, R), { seed: `x${i}`, avoid: last });
    for (const k of KEYS) for (const id of before[k].ids) {
      const job = Object.values(SCORE_ORDER[k]).flat().find((j) => j.includes(id));
      if (!job || job.length < 2) continue;            // nothing to swap to
      if (CHAIN_AT[id]) continue;                      // moves up instead (chains.test.mjs)
      assert.ok(!after[k].ids.includes(id), `${L}/${R} ${k}: ${id} came back although its job has others`);
      assert.ok(after[k].ids.some((x) => job.includes(x)), `${L}/${R} ${k}: the job of ${id} was dropped`);
      checked++;
    }
  }
  assert.ok(checked >= 40, `only ${checked} swaps were checked`);
});

// ---- finding the person's last program -------------------------------------
const prog = (ids, at = "2026-01-01T00:00:00Z") => ({ finalized_at: at, exercises: ids.map((id) => ({ id })) });
const rec = (o) => ({ id: "r-" + Math.random().toString(36).slice(2), badge: "1001", type: "Follow-Up", date: "2026-06-01", ...o });

test("the last program is the latest earlier one with the same badge", () => {
  const older = rec({ date: "2026-01-10", type: "Initial", program: prog(["l1", "s3"]) });
  const newer = rec({ date: "2026-03-10", type: "Follow-Up", program: prog(["l2", "s4"]) });
  const other = rec({ date: "2026-05-01", badge: "2002", program: prog(["c1"]) });
  const later = rec({ date: "2026-09-01", program: prog(["t2"]) });
  const noProg = rec({ date: "2026-05-20" });
  const now = rec({});
  assert.deepEqual([...lastProgramIds(now, [older, newer, other, later, noProg, now])].sort(), ["l2", "s4"]);
  // Two on the same day: the later-finalized one.
  const sameDayA = rec({ date: "2026-04-01", program: prog(["sh1"], "2026-04-01T09:00:00Z") });
  const sameDayB = rec({ date: "2026-04-01", program: prog(["sh2"], "2026-04-01T15:00:00Z") });
  assert.deepEqual([...lastProgramIds(now, [sameDayA, sameDayB])], ["sh2"]);
  // Badge compared trimmed.
  assert.ok(lastProgramIds(rec({ badge: " 1001 " }), [newer]));
});

test("no last program for an Initial, a missing badge, or a first record", () => {
  const earlier = rec({ date: "2026-01-10", program: prog(["l1"]) });
  assert.equal(lastProgramIds(rec({ type: "Initial" }), [earlier]), null);
  assert.equal(lastProgramIds(rec({ badge: "" }), [earlier]), null);
  assert.equal(lastProgramIds(rec({ type: "" }), [earlier]), null);
  assert.equal(lastProgramIds(rec({}), []), null);
  const self = rec({ program: prog(["l1"]) });
  assert.equal(lastProgramIds(self, [self]), null, "a record is not its own last program");
});

test("reopening a record gives the same sheet; a Follow-Up avoids last time's", () => {
  const scores = Object.fromEntries(KEYS.map((k) => [k, [{ val: 2, pain: false }, { val: 2, pain: false }]]));
  const initial = { id: "init-1", badge: "1001", type: "Initial", date: "2026-01-10", scores };
  const picked = (p) => Object.keys(p.selected).sort();
  const a = planForRecord(initial, []), b = planForRecord(initial, []);
  assert.deepEqual(picked(a), picked(b), "the same record reopened changed its sheet");
  initial.program = prog(picked(a));
  const follow = { id: "init-1-fu", badge: "1001", type: "Follow-Up", date: "2026-03-10", scores };
  const withHistory = picked(planForRecord(follow, [initial]));
  // A repeat is allowed only where the job has no other exercise to give.
  const jobOf = (id) => Object.values(SCORE_ORDER[EXERCISE_CATEGORY[id]]).flat().find((j) => j.includes(id)) || [id];
  const repeats = withHistory.filter((id) => initial.program.exercises.some((e) => e.id === id));
  for (const id of repeats) assert.equal(jobOf(id).length, 1, `the Follow-Up repeated ${id} although [${jobOf(id)}] has others`);
  assert.ok(repeats.length < withHistory.length, "the Follow-Up repeated the whole sheet");
});
