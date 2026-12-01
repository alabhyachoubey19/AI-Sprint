# Meeting Notes → Action Items

A small, offline, browser based tool for turning meeting notes into action items with owners, deadlines, and review flags. It uses plain HTML, CSS, and JavaScript; there is no build step, backend, or API.

## Run

Open `index.html` in a current browser. Paste notes, choose the meeting date (or leave it empty to detect a `Date: YYYY-MM-DD` line in the notes), optionally enter attendee names separated by commas, and select **Extract action items**. Use **Copy table** or **Download CSV** to take the results with you.

Select **Load sample** to try the included acceptance examples. Dates such as “tomorrow” and “by Friday” are resolved from the meeting date. Rows are flagged when an owner is missing, multiple dates appear, or a deadline needs review.

## Files

- `src/config.js` — tunable parser and date rules
- `src/dateResolver.js` — relative and absolute date parsing
- `src/extractor.js` — sentence splitting, task detection, owner detection, and output flags
- `src/app.js` — browser interface, rendering, copy, and CSV export
- `test/date.test.js`, `test/extractor.test.js` — focused Node tests
- `tests/sample-notes/` — six messy-note fixtures and the batch extractor test

## Run checks

With Node.js installed, run `node test/date.test.js`, `node test/extractor.test.js`, and `node tests/extractor.test.js` from this folder.

## Parsing notes

This is a rule based parser. It is designed to surface likely tasks, not to silently invent certainty. Review rows carrying ambiguous, vague, or missing deadline flags, and check that the selected meeting date matches the notes.

## AI prompts used

The following project prompts were used during implementation and handoff:

1. “This is our PS; the folder contains what I have done. Help me finish the project, and consider that I also have a teammate working alongside me. The other image is the work split Claude gave me.” The attached project brief specified extracting tasks, owners, and deadlines from messy meeting notes, including missing owners, multiple dates, and relative dates. The attached work split assigned parser and test work to one teammate and date resolution and UI work to Pawni.
2. “Do whatsoever you want to do and whatever you can do, Pawni is doing her work, manage and pull everything and merge branches and do whatsoever you can and tell me what I have to do step by step.”
3. “Now what should I do?”
4. “Push all the prompts used in the README file and then commit it.”
