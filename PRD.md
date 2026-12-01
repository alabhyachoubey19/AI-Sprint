# PRD: Meeting Notes → Action Items

**Event:** Electromania AI Sprint (1-Hour Build Challenge), Problem 06
**Team:** <Your Name> + Pawni
**Time budget:** 60 minutes, strict
**Stack:** Vanilla HTML + CSS + JavaScript. No framework, no build step, no API calls, no backend.

---

## 1. Problem

Given messy meeting notes, extract every task with its **owner** and **deadline**, including relative deadlines ("by Friday", "tomorrow") resolved against the **meeting date**.

**Output:** a table of tasks with `owner`, `deadline`, and the `original sentence`.

**Must handle:**
1. A task with **no owner**
2. **Two dates in one sentence**
3. **Relative dates** worked out from the meeting date

## 2. Scoring alignment (what we optimise for)

| Criterion | Pts | How we win it |
|---|---|---|
| Correctness on unseen data | 40 | Rule-based, general parser. No hardcoded answers. Tested on 6+ messy samples. |
| Edge cases & robustness | 20 | Never crashes. Empty input, bad dates, odd formatting all handled. Uncertain results are flagged, not guessed silently. |
| Usefulness to a real user | 15 | Paste notes, pick meeting date, get a clean table. Copy and CSV export. |
| Technical depth & code explanation | 15 | Small readable modules, each commented. Each member can explain their own files. |
| Clarity of interface | 10 | One screen: input left, table right. |

**Rule:** a working feature with good edge-case handling beats a pretty screen.

## 3. Scope

**In scope:** one screen; paste notes; meeting date input; optional attendee list; results table; copy/CSV export; flags for uncertain rows.
**Out of scope:** login, database, deployment, calendar integration, real LLM calls.

## 4. Users

A student who pastes messy notes from a group project meeting and wants a clear "who does what by when" list.

## 5. Architecture and file ownership

```
meeting-notes-to-actions/
├── PRD.md
├── README.md
├── index.html            (Pawni)
├── css/style.css         (Pawni)
├── src/
│   ├── config.js         (You)    all tunable rules live here
│   ├── dateResolver.js   (Pawni)  text -> dates
│   ├── extractor.js      (You)    notes -> tasks
│   └── app.js            (Pawni)  UI wiring, export
├── tests/
│   ├── sample-notes/     (You)    messy .txt inputs
│   ├── date.test.js      (Pawni)
│   └── extractor.test.js (You)
└── docs/AI_PROMPTS.md    (both)   log of prompts used
```

Each person edits **only their own files**. This avoids merge conflicts. If you need a change in someone else's file, ask them.

Modules are plain scripts that attach to `window` in the browser and use `module.exports` in Node, so `index.html` opens by double-click with no server.

```js
// bottom of every module
if (typeof module !== 'undefined') module.exports = API; else window.API_NAME = API;
```

## 6. Data contracts (both sides code against these, do not change without telling the other)

### 6.1 `DateResolver.resolveDates(text, meetingDate, config) -> DateHit[]`

`meetingDate` is a JS `Date` (local midnight).

```js
DateHit = {
  raw: "by next Friday",      // matched text
  iso: "2026-12-18",          // YYYY-MM-DD, or null if unresolvable
  kind: "relative" | "absolute" | "vague",   // vague = "ASAP", "soon", "EOD" without date
  index: 14,                  // start position in text
  cue: "by" | "before" | "on" | null,        // deadline cue word right before it, if any
  needsReview: false          // true if ambiguous, e.g. 03/04/2026
}
```

Must return hits in order of appearance. Must never throw. Returns `[]` if nothing found.

### 6.2 `Extractor.extractTasks(notesText, meetingDate, config, attendees) -> Task[]`

```js
Task = {
  id: 1,
  task: "Send the revised budget",       // cleaned action text
  owner: "Rahul" | "Unassigned",
  deadline: "2026-12-11" | null,
  deadlineRaw: "by Friday" | null,
  allDates: ["2026-12-11", "2026-12-14"], // every date found in the sentence
  originalSentence: "Rahul will send ...",
  flags: ["no_owner", "no_deadline", "multiple_dates", "ambiguous_date", "vague_deadline"]
}
```

### 6.3 `config.js` (single object `CONFIG`)

```js
CONFIG = {
  weekStartsOn: 1,              // 0 = Sunday, 1 = Monday
  dateFormat: "DMY",            // DMY | MDY for 03/04/2026
  nextWeekdayMode: "nextWeek",  // "next Friday" = Friday of next calendar week
  sameWeekdayMeansNextWeek: true, // meeting on Fri, "by Friday" -> next Fri
  eodTime: "17:00",
  endOfWeekDay: 5,              // "end of week" = Friday
  actionCues: [...],            // will, to, should, must, need to, please, action item, todo ...
  skipCues: [...],              // completed, done, discussed, decided, FYI ...
  vagueWords: [...],            // asap, soon, whenever ...
  noOwnerWords: [...],          // someone, somebody, team, we, anyone ...
  unassignedLabel: "Unassigned",
  extraColumns: [],             // twist-friendly: add output columns
  filters: {}                   // twist-friendly: e.g. dropNoDeadline: true
}
```

**Twist rule:** a new rule is announced at the start. Prefer solving it by changing `config.js` or adding one small function, not by rewriting the parser.

## 7. Parsing rules

### 7.1 Preprocessing
- Normalise whitespace, smart quotes and bullet characters (`-`, `*`, `•`, `1.`, `a)`).
- Split into lines, then into sentences. Also split on `;` and on " and then ".
- Strip speaker prefixes like `Rahul:` but remember them as a possible owner for "I will ..." sentences.

### 7.2 Is this a task?
A sentence is a task if it has an action cue (will, to, should, must, needs to, please, let's, action item, TODO, assigned to, responsible for, follow up, "can you") **and** a verb.
Skip if it is past tense or a decision/discussion with no future action ("completed", "decided", "discussed").
Skip negations like "no need to".

### 7.3 Owner
1. `Name will/to/should/needs to ...`
2. `@Name`, `assigned to Name`, `Name:` prefix with action
3. `Name and Name will ...` -> `"Name1, Name2"`
4. `I will` + speaker prefix -> the speaker
5. Attendee list (if given) improves name matching
6. Otherwise -> `Unassigned` + flag `no_owner` (also for "someone", "we", "team", "anyone")

### 7.4 Dates (relative to the meeting date)
Must support at least: `today`, `tomorrow`, `day after tomorrow`, `tmrw/tmw`, `yesterday` (flag as past), weekday names (`Fri`, `Friday`, `this Friday`, `next Friday`, `by Friday`), `next week`, `this week`, `end of week/EOW`, `end of month/EOM`, `EOD`, `in 3 days`, `in 2 weeks`, `next month`, absolute formats (`15 Dec`, `Dec 15`, `15th December 2026`, `2026-12-15`, `15/12/2026`, `15-12-26`). Year defaults to the meeting year. Build dates with `new Date(y, m, d)` and format manually. **Never use `toISOString()`** (timezone shift bug).

Vague words (`ASAP`, `soon`) -> `kind: "vague"`, deadline null, flag `vague_deadline`.

### 7.5 Two dates in one sentence
1. If each date has its own action clause ("send draft by Wed **and** the final by next Fri") -> **split into separate task rows**, each with its own deadline.
2. Otherwise, the deadline is the date following a deadline cue (`by`, `before`, `due`, `until`, `no later than`). If there is none, use the **last** date.
3. Always store every date in `allDates` and add flag `multiple_dates`.

### 7.6 Robustness
- Empty or whitespace input -> friendly message, no crash.
- Invalid meeting date -> fall back to today and show a notice.
- Invalid dates like `31 Feb` -> `iso: null`, flag `ambiguous_date`.
- Very long input (5,000+ words) still renders.
- Unicode, mixed case, extra blank lines, Windows line endings.

## 8. UI spec (one screen)

- Left panel: large textarea for notes, `Meeting date` input (default: auto-detected from notes like `Date: 3 Dec 2026`, else today), optional `Attendees` input (comma-separated), `Extract` button, `Load sample` button.
- Right panel: table with columns `#`, `Task`, `Owner`, `Deadline`, `Original sentence`. Flags shown as small coloured badges (Unassigned = amber, multiple dates = blue, ambiguous/vague = red).
- Buttons: `Copy table`, `Download CSV`.
- Shows count: "7 tasks · 2 unassigned · 1 needs review".
- Plain, readable, responsive. No heavy styling.

## 9. Acceptance examples (meeting date: Monday 2026-12-07)

| Input sentence | Owner | Deadline | Flags |
|---|---|---|---|
| Rahul will send the revised budget by Friday. | Rahul | 2026-12-11 | |
| Priya to book the venue tomorrow. | Priya | 2026-12-08 | |
| Someone needs to update the website. | Unassigned | none | no_owner, no_deadline |
| Amit will share the draft by Wednesday and the final by next Friday. | Amit | 2026-12-09 and 2026-12-18 (two rows) | |
| Neha to submit the report by 15 Dec, kickoff is on 10 Dec. | Neha | 2026-12-15 | multiple_dates |
| Sara will review the slides ASAP. | Sara | none | vague_deadline |
| We completed the survey last week. | (not a task) | | |

## 10. Twist (fill in when announced)

> **Twist:** _<paste here at minute 0>_
> **Plan:** _<which config key or function changes>_

## 11. Test plan

- `tests/sample-notes/` has at least 6 messy notes: bullets, paragraphs, chat-style, WhatsApp-style, mixed date formats, all-caps, no punctuation.
- `node tests/date.test.js` and `node tests/extractor.test.js` must pass before each merge to main.
- Manual check: paste a brand-new note and eyeball the table.

## 12. Timeline (60 min)

| Minutes | Goal |
|---|---|
| 0–8 | Setup, twist into PRD, scaffold pushed, branches created |
| 8–25 | Phase 1: dateResolver (Pawni), config + extractor core (You). Merge #1 at ~25 |
| 25–38 | Phase 2: UI (Pawni), multi-date split + edge cases (You) |
| 38–46 | Integrate, run samples, fix bugs. Merge #2 |
| 46–50 | Feature freeze, README, final push, walkthrough rehearsal |
| 50–60 | Judges' unseen input. Hotfix only, through one person |

## 13. Definition of done

- [ ] Paste notes -> correct table on all sample notes
- [ ] No-owner, two-dates, relative-date cases all pass
- [ ] Twist implemented through config
- [ ] Works on a fresh, unseen note
- [ ] Code pushed to `main` on GitHub, README has run instructions
- [ ] Each member can explain their own files in 1 minute
