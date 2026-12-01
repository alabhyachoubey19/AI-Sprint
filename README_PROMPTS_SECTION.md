## AI Prompts Used

This project was vibe coded with an AI assistant (GitHub Copilot in VS Code). We built it in small steps, one module per prompt, then tested and fixed with follow-up prompts. Prompts are listed in the order we used them.

### Shared context (pasted first in every AI chat)
```
We're building a 1-hour hackathon project: "Meeting Notes to Action Items".
Stack: vanilla HTML/CSS/JS only. No frameworks, no build step, no network calls,
no hardcoded answers. It must work on any unseen meeting notes.
Follow the file layout and data contracts in the PRD EXACTLY.
Every module uses: if (typeof module !== 'undefined') module.exports = API; else window.NAME = API;
Comment every function in plain English so I can explain it to judges.
Only write the file I ask for. Never use toISOString() for dates.
[PRD.md pasted here]
```

### Prompt 1: config.js
```
Write src/config.js per PRD section 6.3. Export a single CONFIG object.
Fill every word list with realistic values:
- actionCues: will, going to, to (after a name), should, must, needs to, need to, has to,
  please, let's, action item, todo, assigned to, responsible for, follow up, can you, shall
- skipCues: completed, done, finished, discussed, decided, agreed, fyi, noted, was, were, had
- vagueWords: asap, soon, whenever, later, at some point, urgently
- noOwnerWords: someone, somebody, anyone, anybody, team, we, everyone, nobody
- weekStartsOn 1, dateFormat "DMY", nextWeekdayMode "nextWeek",
  sameWeekdayMeansNextWeek true, eodTime "17:00", endOfWeekDay 5,
  unassignedLabel "Unassigned", extraColumns [], filters {}
Use the export pattern: if (typeof module !== 'undefined') module.exports = CONFIG; else window.CONFIG = CONFIG;
Add a comment above each key explaining what changing it does.
```

### Prompt 2: extractor core (split and classify)
```
Write src/extractor.js. Export { extractTasks, splitSentences, isTask }.
Implement ONLY: normalize(text), splitSentences(text) (lines, sentence punctuation, ';',
speaker prefixes), isTask(sentence, config) (action cues, skip past tense/decisions,
reject negations), and extractTasks returning Task objects with owner/dates left for the next step.
Never throw. Empty input returns [].
```

### Prompt 3: owner detection
```
Add detectOwner(sentence, config, attendees) per PRD 7.3: "Name will/to/should...", "@Name",
"assigned to Name", "A and B will", "I will" + speaker, attendee matching, and
noOwnerWords/nothing found -> "Unassigned" with flag no_owner.
Handle "tell Rahul to send" (owner = Rahul). Wire it into extractTasks. Touch nothing else.
```

### Prompt 4: dates, multi-date split and flags
```
Update extractTasks to use DateResolver.resolveDates per PRD 7.4 and 7.5:
store allDates, flags (multiple_dates, vague_deadline, ambiguous_date, no_deadline),
split into separate rows when each date has its own clause and verb,
otherwise pick the date after a deadline cue (else the last date),
and remove the date phrase from the task text. Keep ids sequential.
```

### Prompt 5: sample notes and tests
```
Create 6 realistic messy meeting-note files in tests/sample-notes covering bullets, a paragraph,
WhatsApp-style chat, mixed date formats, ALL CAPS, no punctuation, no-owner tasks,
two dates in one sentence, past-tense non-tasks, and typos (tmrw, fri, nxt week).
Write tests/extractor.test.js (plain node) asserting expected owners and ISO deadlines.
```

### Prompt 6: debugging (used repeatedly)
```
Bug in src/dateResolver.js: resolveDates('send it by Friday and tomorrow', new Date(2026,11,7), CONFIG)
returns []. Expected "by Friday" -> 2026-12-11 and "tomorrow" -> 2026-12-08.
Find the root cause and give a minimal patch only. Don't refactor.
```
```
These tests fail: <output>. Give the root cause for each failure and a minimal patch.
Don't refactor. Don't break passing tests.
```

### Prompts for the date resolver and UI (Pawni)
> Pawni: paste your own prompts for `dateResolver.js` and for `index.html` / `app.js` / `style.css` here.

### Prompt 7: README
```
Write README.md: what the tool does, how to run it, a short overview of how the parser works
(split -> classify -> owner -> dates -> deadline), the config keys, how no-owner / two-dates /
relative dates are handled, and known limitations. Keep it under 60 lines.
```

### Twist prompt
```
New rule announced: "<twist>". Propose the SMALLEST change, ideally a CONFIG key plus one small function.
Do not rewrite unrelated code. Show only the changed parts.
```

### How we used AI responsibly
- Each prompt targeted **one file** with a written contract (PRD section 6), so output could be checked.
- We **ran a check after every prompt** (small node commands, then `tests/`) and committed only when it passed.
- We **verified expected dates by hand** against the calendar instead of trusting generated test values.
- Each team member can explain their own modules: config, extractor and tests (one of us), date resolver and UI (the other).
