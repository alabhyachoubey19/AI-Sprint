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
