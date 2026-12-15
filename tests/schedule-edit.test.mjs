// The Weekly Exercise Schedule can be edited by hand after the system builds it
// (owner, 2026-12-15: "I need to have editing capabilities after it is
// generated so I can have the final say"). Runs the real functions out of
// index.html. What this guards:
//   - an edited week survives a reprint and a change of selection, instead of
//     being silently re-planned;
//   - the saved program stays acceptable to Cadence, which reads days as ISO
//     weekdays and refuses an exercise with no day or a day outside work_days;
//   - the printed Frequency and rest days agree with the printed week.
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
// A top-level const, however many lines it spans (same walk as cadence-payload).
const konst = (name) => {
  const m = html.match(new RegExp("const[ ]+" + name + "[ ]*=[ ]*"));
  assert.ok(m, `could not locate ${name}`);
  const from = html.indexOf("=", m.index) + 1;
  let depth = 0, i = from;
  for (; i < html.length; i++) {
    const c = html[i];
    if ("{[".includes(c)) depth++;
    else if ("}]".includes(c)) { depth--; if (depth === 0) { i++; break; } }
    else if (depth === 0 && (c === ";" || c === "\n")) break;
  }
  return `const ${name}=${html.slice(from, i)};`;
};

const EX_TYPE = { f1: "flexibility", f2: "flexibility", m1: "mobility", s1: "strength", s2: "strength" };
const EX_DURATION = { f1: 120, f2: 180, m1: 240, s1: 300, s2: 420 };

const api = new Function(
  "EX_TYPE", "EX_DURATION", "state",
  `let records = state.records, currentEmpForSheet = state.records[0], customSetsReps = {};
   let _currentSheet = state.sheet, _schedDraft = state.draft;
   const saveRecords = () => {}, renderTable = () => {}, _paintScheduleEditor = () => {}, self = globalThis;
   ${["SCHED_WORK_DAYS", "SCHED_ALL_DAYS", "SESSION_BUDGET_SEC", "SCHED_TYPE_DAYS", "FREQ_BY_TYPE"].map(konst).join("\n")}
   ${["_scheduleFromProgram", "_schedFromDays", "_carryEditedSchedule", "_programMatchesSelection", "sameProgram",
      "persistProgram", "_freqLabel", "_orderDayExercises", "_buildCalendarPage", "_footerCompany",
      "toggleSchedDay", "toggleSchedColumn"].map(fn).join("\n")}
   return { _scheduleFromProgram, _schedFromDays, _carryEditedSchedule, persistProgram, _freqLabel,
            _buildCalendarPage, toggleSchedDay, toggleSchedColumn };`
);
const load = (state = {}) => api(EX_TYPE, EX_DURATION, { records: [{ id: "r1", name: "Test" }], ...state });
const ex = (id) => ({ id, name: id.toUpperCase(), sets: "2x10" });

// 1. A hand-edited week can use Days 6 and 7, and its load counts them.
{
  const { _schedFromDays } = load();
  const s = _schedFromDays([ex("f1"), ex("s1")], { f1: [1, 6], s1: [6, 7] }, true);
  assert.equal(s.dayLoad[6], 420, "Day 6 is loaded");
  assert.equal(s.peakSec, 420, "and can be the longest day");
  assert.equal(s.edited, true);
}

// 2. Saving an edited week: work_days are the days it uses, and it is marked.
{
  const records = [{ id: "r1", name: "Test" }];
  const { persistProgram, _schedFromDays, _scheduleFromProgram } = load({ records });
  const chosen = [ex("f1"), ex("s1")];
  persistProgram(chosen, _schedFromDays(chosen, { f1: [1, 3], s1: [3, 6] }, true));
  const p = records[0].program;
  assert.deepEqual(p.work_days, [1, 3, 6], "a 3-day week tells Cadence 3 days, and includes Day 6");
  assert.equal(p.schedule_edited, true);
  for (const e of p.exercises) {
    assert.ok(e.days.length > 0, "Cadence refuses an exercise with no day");
    assert.ok(e.days.every((d) => p.work_days.includes(d)), "Cadence refuses a day outside work_days");
  }
  // Reprinted, the saved week comes back exactly, still marked as edited.
  const again = _scheduleFromProgram(p, chosen);
  assert.deepEqual(again.days, { f1: [1, 3], s1: [3, 6] });
  assert.equal(again.edited, true);

  // The automatic week is unchanged: Monday to Friday, no mark.
  persistProgram(chosen, { days: { f1: [1, 2, 3, 4, 5], s1: [1, 3, 5] } });
  assert.deepEqual(records[0].program.work_days, [1, 2, 3, 4, 5]);
  assert.equal(records[0].program.schedule_edited, undefined);
}

// 3. The mark never reaches Cadence's payload.
{
  const payload = html.slice(html.indexOf("function buildPlanPayload("), html.indexOf("function exportPlanForCadence("));
  assert.doesNotMatch(payload, /schedule_edited|\.\.\.prog/, "schedule_edited is Tracker-only");
}

// 4. A change of selection keeps the edited days; a new exercise gets its usual
//    days among those in use, or all of them when none of its usual days are.
{
  const { _carryEditedSchedule } = load();
  const program = { schedule_edited: true, exercises: [{ id: "f1", days: [2, 4] }, { id: "m1", days: [1] }] };
  const s = _carryEditedSchedule(program, [ex("f1"), ex("f2"), ex("s1")]);
  assert.deepEqual(s.days.f1, [2, 4], "a kept exercise keeps its days");
  assert.deepEqual(s.days.f2, [1, 2, 4], "a new stretch goes on every day in use");
  assert.deepEqual(s.days.s1, [1], "a new strength exercise keeps to its usual days that are in use");
  assert.equal(s.edited, true);
  assert.equal("m1" in s.days, false, "a removed exercise is gone");
  const t = _carryEditedSchedule({ exercises: [{ id: "f1", days: [2, 4] }] }, [ex("f1"), ex("s1")]);
  assert.deepEqual(t.days.s1, [2, 4], "no usual day in use: it gets the days in use");
}

// 5. buildPrintSheet keeps an edited week when the selection changes.
{
  const build = fn("buildPrintSheet");
  assert.match(build, /saved\.schedule_edited[^\n]*_carryEditedSchedule\(saved,chosen\)/);
}

// 6. The printed Frequency agrees with the week.
{
  const { _freqLabel } = load();
  assert.equal(_freqLabel("f1", [1, 2, 3, 4, 5]), "5x/week", "usual days: usual wording");
  assert.equal(_freqLabel("s1", [1, 3, 5]), "2–3x/week");
  assert.equal(_freqLabel("f1", [1, 3, 5]), "3x/week", "fewer days than usual: the count");
  assert.equal(_freqLabel("s1", [2]), "1x/week");
  assert.equal(_freqLabel("s1", [1, 2, 3, 4, 5, 6]), "6x/week", "more days than usual: the count");
}

// 7. Every empty day is a rest day, including one mid-week.
{
  const { _buildCalendarPage } = load();
  const rest = (days) => (_buildCalendarPage([ex("f1")], { days: { f1: days } }).match(/Days? [^<]* — Rest/) || [""])[0];
  assert.equal(rest([1, 2, 3, 4, 5]), "Days 6 & 7 — Rest", "the usual week reads as before");
  assert.equal(rest([1, 3, 5]), "Days 2, 4, 6 & 7 — Rest");
  assert.equal(rest([1, 2, 3, 4, 5, 6]), "Day 7 — Rest");
  assert.equal(rest([1, 2, 3, 4, 5, 6, 7]), "", "no rest day, no line");
  assert.match(_buildCalendarPage([ex("f1")], { days: { f1: [6] } }), /Day 6<span/, "Day 6 gets its own box");
}

// 8. The editor never leaves an exercise with no day.
{
  const draft = { f1: [3], s1: [1, 3] };
  const sheet = { chosen: [ex("f1"), ex("s1")], sched: { days: {} } };
  const { toggleSchedDay, toggleSchedColumn } = load({ draft, sheet });
  toggleSchedDay("f1", 3);
  assert.deepEqual(draft.f1, [3], "its only day cannot be unticked");
  toggleSchedDay("f1", 6);
  assert.deepEqual(draft.f1, [3, 6], "a day is added, in order");
  toggleSchedDay("f1", 3);
  assert.deepEqual(draft.f1, [6], "then the old one can go: the exercise has moved");
  toggleSchedColumn(1);
  assert.deepEqual(draft.s1, [3], "a day's name clears that day");
  toggleSchedColumn(3);
  assert.deepEqual(draft.s1, [3], "but not an exercise's only day");
  toggleSchedColumn(7);
  assert.deepEqual(draft, { f1: [6, 7], s1: [3, 7] }, "an empty day's name puts every exercise on it");
}

// 9. The button is on the print page, beside Print, and the editor never prints.
{
  const bar = html.slice(html.indexOf('<div id="ex-print"'), html.indexOf('id="print-sheet"'));
  assert.match(bar, /class="no-print"/);
  assert.match(bar, /onclick="openScheduleEditor\(\)">Edit Schedule</);
  assert.match(fn("openScheduleEditor"), /el\.className='no-print'/);
}

console.log("All schedule-edit checks passed.");
