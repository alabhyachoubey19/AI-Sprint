/**
 * config.js
 * Every tunable rule for the Meeting Notes -> Action Items parser lives here.
 * Twist rule announced? Try changing a key below (or adding one) before touching parser code.
 *
 * Wrapped in an IIFE so the browser does NOT get a global `const CONFIG`
 * that would clash with other scripts doing `const CONFIG = window.CONFIG`.
 */
(function () {
  const CONFIG = {
    // ---------- DATE BEHAVIOUR (used by dateResolver.js) ----------

    // First day of the week. 0 = Sunday, 1 = Monday.
    // Changes what "next week", "this week" and "start of week" mean.
    weekStartsOn: 1,

    // How to read ambiguous numeric dates like 03/04/2026.
    // "DMY" = 3 April 2026, "MDY" = March 4 2026.
    dateFormat: "DMY",

    // What "next Friday" means.
    // "nextWeek"  = the Friday of the NEXT calendar week (e.g. meeting Mon 7 Dec -> 18 Dec).
    // "upcoming"  = the first Friday after the meeting (Mon 7 Dec -> 11 Dec).
    nextWeekdayMode: "nextWeek",

    // If the meeting happens ON a weekday and the notes say "by <that weekday>":
    // true  = treat it as next week's (meeting Fri, "by Friday" -> next Fri).
    // false = treat it as today.
    sameWeekdayMeansNextWeek: true,

    // Time used for "EOD" / "end of day" (24h HH:MM). Shown if the UI displays times.
    eodTime: "17:00",

    // Which weekday "end of week" / "EOW" resolves to. 0 = Sun ... 5 = Fri, 6 = Sat.
    // Set to 6 or 0 if the twist says weekends count.
    endOfWeekDay: 5,

    // ---------- TASK DETECTION (used by extractor.js) ----------

    // A sentence needs at least one of these phrases to be treated as a task.
    // Add words here to catch more tasks; remove words to be stricter.
    // Matched as whole words, case-insensitive. "to" only counts right after a name or owner word.
    actionCues: [
      "will", "going to", "to", "should", "must",
      "needs to", "need to", "has to", "shall",
      "please", "let's", "let us", "can you",
      "action item", "todo", "to-do",
      "assigned to", "responsible for", "follow up", "follow-up",
      "i'll", "we'll", "he'll", "she'll", "they'll"
    ],

    // Sentences containing these are treated as past events, decisions or FYIs, NOT tasks.
    // Add words here if finished work keeps showing up as tasks.
    skipCues: [
      "completed", "done", "finished", "discussed", "decided",
      "agreed", "fyi", "noted", "was", "were", "had"
    ],

    // Phrases that cancel an action cue ("no need to send" is not a task).
    // Checked before actionCues. Add more negations here.
    negationCues: [
      "no need to", "don't need to", "do not need to", "doesn't need to",
      "won't", "will not", "not going to", "shouldn't", "should not", "cancel"
    ],

    // ---------- OWNER DETECTION (used by extractor.js) ----------

    // Words that look like an owner but mean "nobody specific".
    // Matching one of these makes the owner "Unassigned" and adds the no_owner flag.
    noOwnerWords: [
      "someone", "somebody", "anyone", "anybody",
      "team", "we", "everyone", "nobody"
    ],

    // Label shown in the Owner column when no owner is found.
    // Change it to "TBD", "-", etc.
    unassignedLabel: "Unassigned",

    // ---------- DEADLINE BEHAVIOUR (used by extractor.js / dateResolver.js) ----------

    // Words meaning "soon" without a real date. They give deadline = null
    // and the vague_deadline flag instead of a guessed date.
    vagueWords: [
      "asap", "soon", "whenever", "later",
      "at some point", "urgently"
    ],

    // Words right before a date that mark it as THE deadline when a sentence has
    // several dates. Order does not matter.
    deadlineCues: [
      "by", "before", "due", "until", "till", "no later than", "latest"
    ],

    // ---------- OUTPUT (used by app.js / extractor.js) ----------

    // Extra output columns for a twist like "add a priority column".
    // Each item: { key: "priority", label: "Priority", compute: (task) => "High" }
    // The UI and CSV export render these after the default columns.
    extraColumns: [],

    // Output filters for twists like "ignore tasks with no deadline".
    // Examples: { dropNoDeadline: true }, { dropUnassigned: true },
    //           { sortBy: "deadline" }, { onlyOwner: "Rahul" }
    // Empty object = no filtering and no sorting.
    filters: {}
  };

  // Works in Node (tests) and in the browser (index.html opened directly).
  if (typeof module !== "undefined") module.exports = CONFIG;
  else window.CONFIG = CONFIG;
})();