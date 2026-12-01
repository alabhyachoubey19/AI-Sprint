const assert = require("node:assert/strict");
const { extractTasks } = require("../src/extractor.js");

const MEETING_DATE = new Date(2026, 11, 7);

const [singleDate] = extractTasks(
  "Rahul will send the revised budget by Friday.",
  MEETING_DATE
);
assert.equal(singleDate.deadline, "2026-12-11");
assert.equal(singleDate.deadlineRaw, "by Friday");
assert.equal(singleDate.task, "Rahul will send the revised budget");
assert.deepEqual(singleDate.allDates, ["2026-12-11"]);
assert.deepEqual(singleDate.flags, []);

const [latestCue] = extractTasks(
  "Rahul will send the revised budget no later than Friday.",
  MEETING_DATE
);
assert.equal(latestCue.deadline, "2026-12-11");
assert.equal(latestCue.deadlineRaw, "no later than Friday");
assert.equal(latestCue.task, "Rahul will send the revised budget");

const [multipleDates] = extractTasks(
  "Neha to submit the report by 15 Dec, kickoff is on 10 Dec.",
  MEETING_DATE
);
assert.equal(multipleDates.deadline, "2026-12-15");
assert.equal(multipleDates.deadlineRaw, "by 15 Dec");
assert.deepEqual(multipleDates.allDates, ["2026-12-15", "2026-12-10"]);
assert.ok(multipleDates.flags.includes("multiple_dates"));

const splitTasks = extractTasks(
  "Amit will share the draft by Wednesday and the final by next Friday.",
  MEETING_DATE
);
assert.equal(splitTasks.length, 2);
assert.deepEqual(splitTasks.map((task) => task.id), ["task-1", "task-2"]);
assert.deepEqual(splitTasks.map((task) => task.deadline), ["2026-12-09", "2026-12-18"]);
assert.deepEqual(
  splitTasks.map((task) => task.task),
  ["Amit will share the draft", "Amit will share the final"]
);
assert.ok(splitTasks.every((task) => task.originalSentence === splitTasks[0].originalSentence));

const [vagueDeadline] = extractTasks(
  "Sara will review the slides ASAP.",
  MEETING_DATE
);
assert.equal(vagueDeadline.deadline, null);
assert.deepEqual(vagueDeadline.flags, ["vague_deadline"]);

const [invalidDate] = extractTasks(
  "Rahul will submit the report by 31 Feb.",
  MEETING_DATE
);
assert.equal(invalidDate.deadline, null);
assert.ok(invalidDate.flags.includes("ambiguous_date"));

const [noDeadline] = extractTasks(
  "Priya will book the venue.",
  MEETING_DATE
);
assert.equal(noDeadline.deadline, null);
assert.ok(noDeadline.flags.includes("no_deadline"));

console.log("All extractor tests passed.");