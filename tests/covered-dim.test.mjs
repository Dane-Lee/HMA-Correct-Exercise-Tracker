// Exercises whose job is already on the sheet are dimmed in the builder, and
// stay selectable (owner, 2026-12-31). Runs the real function.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const html = readFileSync(fileURLToPath(new URL("../index.html", import.meta.url)), "utf8").split("\r\n").join("\n");
const at = html.indexOf("function coveredBySelection(");
const { coveredBySelection, coverKey, EXERCISE_CATEGORY } = new Function(
  `${html.slice(html.indexOf("const MOVEMENTS="), html.indexOf("const QUALITY_TYPES="))}
   ${html.slice(at, html.indexOf("\n}\n", at) + 3)}; return { coveredBySelection, coverKey, EXERCISE_CATEGORY };`)();

test("a Lunge exercise dims the comparable Single Leg Dip ones", () => {
  const c = coveredBySelection({ l3: true });                     // Reverse Lunge
  assert.equal(EXERCISE_CATEGORY.l7, "sld");
  assert.deepEqual(c.l7, ["l3"], "Single Leg Squat");
  assert.deepEqual(c.b4, ["l3"], "Single Leg Sit to Stand");
  assert.ok(!c.l3, "the ticked one is never dimmed");
  assert.ok(!c.s1 && !c.s5, "other areas are not dimmed");
});
test("a stretch does not cover strengthening of the same area", () => {
  assert.equal(coverKey("sh1").split("::")[0], coverKey("sh3").split("::")[0]);
  assert.ok(!coveredBySelection({ sh1: true }).sh3);
});
test("ticking a dimmed one clears it; nothing ticked dims nothing", () => {
  assert.ok(!coveredBySelection({ l3: true, l7: true }).l7);
  assert.deepEqual(coveredBySelection({ l3: true, l7: true }).b4, ["l3", "l7"]);
  assert.deepEqual(coveredBySelection({}), {});
});
test("Pass Through and Internal Rotation with Strap do not dim each other", () => {
  assert.ok(!coveredBySelection({ sh6: true }).sh9 && !coveredBySelection({ sh9: true }).sh6);
});
