// Exercise instructions are one idea per line, with no bullet points (owner,
// 2026-12-21: "Separate the ideas within it ... Don't use bulletpoints
// though"). Pigeon Stretch is his own wording and is pinned verbatim.
// What this guards:
//   - every instruction is split into lines, each a sentence of its own;
//   - nothing in them is a bullet or a list marker;
//   - the printed sheet and the Exercise Library keep the line breaks.
// Cadence's copy is generated from this library and checked against it by
// HMA-Cadence/test/exerciseLibrary.test.js and the suite's
// test_cadence_exercise_library.py.
// Run with: npm test
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const html = readFileSync(fileURLToPath(new URL("../index.html", import.meta.url)), "utf8").split("\r\n").join("\n");

// Every library entry's instructions, decoded as the page decodes them.
const entries = [...html.matchAll(/\{id:'([a-z0-9]+)',name:'((?:[^'\\]|\\.)*)',inst:'((?:[^'\\]|\\.)*)'/g)]
  .map((m) => ({ id: m[1], name: m[2], inst: new Function(`return '${m[3]}'`)() }));
assert.ok(entries.length >= 60, `found the library (${entries.length})`);

// 1. His wording for Pigeon Stretch, exactly.
assert.equal(entries.find((e) => e.id === "l2").inst,
  "Stand facing a table.\nRaise leg, bend knee, and place lower leg on edge of table.\nSlowly lean forward until you feel a stretch in the outside of your hip.");

for (const { id, name, inst } of entries) {
  const lines = inst.split("\n");
  // 2. Split into lines, each a whole sentence.
  assert.ok(lines.length >= 2, `${id} ${name}: one idea per line`);
  for (const l of lines) {
    assert.equal(l, l.trim(), `${id}: no stray spaces around a line`);
    assert.ok(l.length > 0, `${id}: no empty lines`);
    assert.match(l, /^[A-Z0-9]/, `${id}: each line starts as a sentence: "${l}"`);
    assert.match(l, /\.$/, `${id}: each line ends with a full stop: "${l}"`);
  }
  // 3. No bullets or list markers.
  assert.ok(!/^\s*([-*•·▪◦‣]|\d+[.)])\s/m.test(inst), `${id}: no bullets`);
  assert.ok(!/[•·▪◦‣]/.test(inst), `${id}: no bullet characters`);
}

// 4. Both places the Tracker shows instructions keep the breaks.
const instHtml = new Function(`${html.match(/const escHtml=.*\n/)[0]}${html.match(/const instHtml=.*\n/)[0]}return instHtml;`)();
assert.equal(instHtml('A "b" & c.\nD.'), "A &quot;b&quot; &amp; c.<br>D.");
assert.match(html, /<div class="print-ex-inst">\$\{instHtml\(ex\.inst\)\}<\/div>/, "the printed sheet uses instHtml");
assert.match(html, /<div class="lib-inst">\$\{instHtml\(ex\.inst\)\}<\/div>/, "the Exercise Library uses instHtml");

console.log("instructions: ok");
