// Sets, reps and side are edited in separate boxes in the builder (owner,
// 2026-12-21), and still saved as one line of text. Runs the real functions
// out of index.html. What this guards:
//   - every library default splits into the boxes and joins back to exactly
//     itself, so opening an exercise and changing nothing saves nothing new;
//   - Left Side Only / Right Side Only read and write as words, and come back;
//   - a line typed into the old single box still opens in the boxes;
//   - only exercises done one side at a time offer a side, and Both Sides is
//     the one chosen by default;
//   - a click in Sets or Reps highlights the box's contents;
//   - Save Schedule, Cancel and Reset to Automatic return to the top of the
//     page, where Print / Save PDF is (owner, 2026-12-21).
// Run with: npm test
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const html = readFileSync(fileURLToPath(new URL("../index.html", import.meta.url)), "utf8").split("\r\n").join("\n");

const fn = (name) => {
  const s = html.indexOf(`function ${name}(`);
  const e = html.indexOf("\n}\n", s) + 3;
  assert.ok(s > 0 && e > s, `could not locate ${name}`);
  return html.slice(s, e);
};
const line = (start) => {
  const s = html.indexOf(start);
  assert.ok(s > 0, `could not locate ${start}`);
  return html.slice(s, html.indexOf("\n", s));
};

const api = new Function(
  "customSetsReps", "selectedExercises", "exName",
  `${line("const escHtml=")}
   ${line("const SIDE_UNIT_RE=")}
   ${line("const SIDE_CHOICES=")}
   ${html.slice(html.indexOf("const CHAINS=["), html.indexOf("/* Of the exercises that fit a pick, keep one step"))}
   ${["splitSets", "joinSets", "stepButton", "setsRepsEditor"].map(fn).join("\n")}
   return { splitSets, joinSets, setsRepsEditor };`
);
const { splitSets, joinSets, setsRepsEditor } = api({}, {}, (id) => id);

// Every default in the library, read from the page.
const defaults = [...new Set([...html.matchAll(/sets:'([^']*)'/g)].map((m) => m[1]))];
assert.ok(defaults.length >= 20, "found the library's defaults");

// 1. Every default goes into the boxes and comes back unchanged.
for (const d of defaults) assert.equal(joinSets(splitSets(d)), d, `round trip: ${d}`);

// 2. The boxes hold what he would expect to type over.
assert.deepEqual(splitSets("2x30 sec hold each side"), { sets: "2", reps: "30 sec hold", side: "both", unit: "side" });
assert.deepEqual(splitSets("3x10-15"), { sets: "3", reps: "10-15", side: "both", unit: null });
assert.deepEqual(splitSets("3x20 sec each arm"), { sets: "3", reps: "20 sec", side: "both", unit: "arm" });
assert.deepEqual(splitSets("3 rounds each side"), { sets: "3", reps: "rounds", side: "both", unit: "side" });
// "each direction" is not a side: it stays with the reps.
assert.deepEqual(splitSets("3x10 each direction"), { sets: "3", reps: "10 each direction", side: "both", unit: null });

// 3. One side only, written and read back.
assert.equal(joinSets({ sets: "2", reps: "8", side: "left", unit: "side" }), "2x8 left side only");
assert.equal(joinSets({ sets: "3", reps: "20 sec", side: "right", unit: "arm" }), "3x20 sec right arm only");
assert.deepEqual(splitSets("2x8 left side only"), { sets: "2", reps: "8", side: "left", unit: "side" });
assert.deepEqual(splitSets("2x8 Right side only"), { sets: "2", reps: "8", side: "right", unit: "side" });
// No unit, no side words, whatever was chosen.
assert.equal(joinSets({ sets: "3", reps: "12", side: "left", unit: null }), "3x12");

// 4. Lines typed into the old single box still open, and survive unchanged.
for (const typed of ["2x8 each side", "2-3x10, 5 sec hold", "as tolerated", "4x6 each leg"])
  assert.equal(joinSets(splitSets(typed)), typed, `old line kept: ${typed}`);

// 5. The editor: Sets and Reps boxes that highlight on click, and the three
//    side choices with Both Sides chosen by default.
{
  const sided = setsRepsEditor({ id: "l3", name: 'Reverse "Lunge"', sets: "3x10 each side" });
  assert.match(sided, /class="sets-reps-input sr-sets sr-select" value="3"/);
  assert.match(sided, /class="sets-reps-input sr-reps sr-select" value="10"/);
  const choices = [...sided.matchAll(/data-side="(\w+)" aria-checked="(true|false)"([^>]*)>([^<]+)</g)]
    .map((m) => [m[1], m[2], m[3].includes("disabled"), m[4]]);
  assert.deepEqual(choices, [
    ["both", "true", false, "Both Sides"],
    ["left", "false", false, "Left Side Only"],
    ["right", "false", false, "Right Side Only"],
  ]);
  assert.ok(!sided.includes('"Lunge""'), "an exercise name is escaped inside attributes");

  // A saved one-side line opens with that side chosen.
  const left = api({ l3: "2x8 left side only" }, {}, (id) => id).setsRepsEditor({ id: "l3", name: "Reverse Lunge", sets: "3x10 each side" });
  assert.match(left, /data-side="left" aria-checked="true"/);
  assert.match(left, /sr-sets sr-select" value="2"/);

  // Not done one side at a time: the choices show, disabled, with the reason.
  const plank = setsRepsEditor({ id: "co1", name: "Plank", sets: "3x30 sec" });
  assert.equal((plank.match(/class="sr-side"[^>]* disabled/g) || []).length, 3, "all three side choices are disabled");
  assert.match(plank, /sr-sides off"[^>]*title="Not done one side at a time\."/);
}
assert.match(html, /addEventListener\('focusin'[^\n]*sr-select[^\n]*\.select\(\)/, "keyboard entry highlights too");
assert.match(html, /addEventListener\('mouseup'[\s\S]{0,200}?sr-select[\s\S]{0,200}?preventDefault\(\);t\.select\(\)/,
  "the click that enters a box keeps it highlighted");

// 6. Every way out of the schedule editor goes to the top of the page.
{
  const close = fn("closeScheduleEditor");
  assert.match(close, /window\.scrollTo\(0,0\)/, "closing the schedule editor returns to the top");
  for (const via of ["saveScheduleEdit", "resetScheduleToAutomatic"])
    assert.match(fn(via), /closeScheduleEditor\(\)/, `${via} closes through closeScheduleEditor`);
  assert.match(html, /onclick="closeScheduleEditor\(\)">Cancel</, "Cancel closes through closeScheduleEditor");
  assert.ok(!/scrollIntoView/.test(fn("saveScheduleEdit")), "Save no longer scrolls down to the schedule page");
}

console.log("sets-reps: ok");

// Up / Down (owner, 2026-12-21): names where it goes, and is disabled with the
// reason when it cannot go (DESIGN-RULES rule 5), never hidden.
{
  const steps = (id, selected = {}) => [...api({}, selected, (x) => `<${x}>`)
    .setsRepsEditor({ id, name: "x", sets: "3x10" }).matchAll(/<button[^>]*sr-step"[^>]*>/g)].map((m) => m[0]);
  const [down, up] = steps("l3");
  assert.match(down, /title="Down to &lt;l4&gt;"/); assert.doesNotMatch(down, / disabled/);
  assert.match(up, /title="Up to &lt;l5&gt;"/); assert.doesNotMatch(up, / disabled/);
  assert.match(steps("s3")[0], /Already the easiest step\." .* disabled/);
  assert.match(steps("s4")[1], /Already the hardest step\." .* disabled/);
  assert.match(steps("s3", { s4: true })[1], /&lt;s4&gt; is already selected\." .* disabled/);
  for (const b of steps("l1")) assert.match(b, /No easier or harder version in the library\." .* disabled/);
  assert.match(steps("b8")[1], /Up to &lt;b9&gt;"/, "Cross Over Jumps is reached by his own Up click");
}
