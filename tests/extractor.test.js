const fs = require("node:fs");
const path = require("node:path");
const { extractTasks } = require("../src/extractor.js");

const cases = [
  {
    filename: "notes1.txt",
    expected: [
      { owner: "Rahul", deadline: "2026-12-11" },
      { owner: "Priya", deadline: "2026-12-08" },
      { owner: "Unassigned", deadline: "2026-12-15" },
      { owner: "Amit", deadline: "2026-12-09" },
      { owner: "Amit", deadline: "2026-12-18" }
    ]
  },
  {
    filename: "notes2.txt",
    expected: [
      { owner: "Elena", deadline: "2026-12-15" },
      { owner: "Marco", deadline: "2026-12-11" }
    ]
  },
  {
    filename: "notes3.txt",
    expected: [
      { owner: "Priya", deadline: "2026-12-11" },
      { owner: "Priya", deadline: "2026-12-10" }
    ]
  },
  {
    filename: "notes4.txt",
    expected: [
      { owner: "Neha", deadline: "2026-12-15" },
      { owner: "Manu", deadline: "2026-12-15" },
      { owner: "Anita", deadline: "2026-12-15" }
    ]
  },
  {
    filename: "notes5.txt",
    expected: [
      { owner: "Rahul", deadline: "2026-12-11" },
      { owner: "Priya", deadline: "2026-12-10" },
      { owner: "Unassigned", deadline: "2026-12-11" }
    ]
  },
  {
    filename: "notes6.txt",
    expected: []
  }
];

let passed = 0;
let failed = 0;

for (const testCase of cases) {
  try {
    const filePath = path.join(__dirname, "sample-notes", testCase.filename);
    const notes = fs.readFileSync(filePath, "utf8");
    const dateLine = notes.split(/\r?\n/, 1)[0];
    const dateMatch = dateLine.match(/^Date:\s*(\d{4})-(\d{2})-(\d{2})$/);
    if (!dateMatch) {
      throw new Error("first line must be Date: YYYY-MM-DD");
    }

    const meetingDate = new Date(
      Number(dateMatch[1]),
      Number(dateMatch[2]) - 1,
      Number(dateMatch[3])
    );
    const actual = extractTasks(notes, meetingDate).map(({ owner, deadline }) => ({
      owner,
      deadline
    }));
    const matches =
      actual.length === testCase.expected.length &&
      actual.every(
        (task, index) =>
          task.owner === testCase.expected[index].owner &&
          task.deadline === testCase.expected[index].deadline
      );

    if (!matches) {
      throw new Error(
        `expected ${JSON.stringify(testCase.expected)}, got ${JSON.stringify(actual)}`
      );
    }

    passed++;
    console.log(`PASS ${testCase.filename}`);
  } catch (error) {
    failed++;
    console.log(`FAIL ${testCase.filename}: ${error.message}`);
  }
}

console.log(`Summary: ${passed} passed, ${failed} failed.`);
if (failed > 0) {
  process.exitCode = 1;
}
