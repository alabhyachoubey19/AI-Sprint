// src/extractor.js

// Built-in fallback settings used if config.js is not loaded or unavailable.
const FALLBACK_CONFIG = {
  actionCues: [
    "will",
    "going to",
    "to",
    "should",
    "must",
    "needs to",
    "need to",
    "has to",
    "please",
    "let's",
    "action item",
    "todo",
    "assigned to",
    "responsible for",
    "follow up",
    "can you",
    "shall"
  ],
  skipCues: [
    "completed",
    "done",
    "finished",
    "discussed",
    "decided",
    "agreed",
    "fyi",
    "noted",
    "was",
    "were",
    "had"
  ],
  unassignedLabel: "Unassigned"
};

// Stub date resolver used when DateResolver is not available in the environment.
function stubResolveDates() {
  return [];
}

let loadedConfig = null;
let loadedDateResolver = null;

// In Node.js, try loading config.js and dateResolver.js without crashing if missing.
if (typeof require !== "undefined") {
  try {
    loadedConfig = require("./config.js");
  } catch (err) {
    loadedConfig = null;
  }

  try {
    loadedDateResolver = require("./dateResolver.js");
  } catch (err) {
    loadedDateResolver = null;
  }
}

// Returns the active configuration object from arguments, Node require, browser window, or fallback defaults.
function getActiveConfig(customConfig) {
  if (customConfig && typeof customConfig === "object") {
    return Object.assign({}, FALLBACK_CONFIG, customConfig);
  }
  if (loadedConfig && typeof loadedConfig === "object") {
    return Object.assign({}, FALLBACK_CONFIG, loadedConfig);
  }
  if (typeof window !== "undefined" && window.CONFIG && typeof window.CONFIG === "object") {
    return Object.assign({}, FALLBACK_CONFIG, window.CONFIG);
  }
  return FALLBACK_CONFIG;
}

// Returns the date resolution function from Node require, browser window, or the empty-array stub.
function getResolveDates() {
  const resolver =
    loadedDateResolver ||
    (typeof window !== "undefined" ? window.DateResolver : null);

  if (resolver && typeof resolver.resolveDates === "function") {
    return resolver.resolveDates.bind(resolver);
  }
  if (typeof resolver === "function") {
    return resolver;
  }
  return stubResolveDates;
}

// Escapes special regular expression characters so plain strings can be matched safely.
function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Cleans raw meeting notes by fixing line endings, smart quotes, tabs, list bullets, and extra blank lines.
function normalize(text) {
  try {
    if (typeof text !== "string" || !text.trim()) {
      return "";
    }

    // Standardize Windows/old-Mac line endings to Unix newlines.
    let cleaned = text.replace(/\r\n?/g, "\n");

    // Replace curly/smart single and double quotes with standard ASCII quotes.
    cleaned = cleaned
      .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
      .replace(/[\u201C\u201D\u201E\u201F]/g, '"');

    // Convert tabs to spaces so indentation and spacing are uniform.
    cleaned = cleaned.replace(/\t+/g, " ");

    // Process each line to strip leading bullets (-, *, •, 1., 1), a)) and collapse extra spaces.
    const lines = cleaned.split("\n").map((line) => {
      let current = line.trim();

      // Repeatedly strip leading bullet markers in case of nested bullets like "- 1) Task".
      let previous;
      do {
        previous = current;
        current = current
          .replace(/^(?:[-*•–—▪◦‣]|\d+[.)]|[a-zA-Z][.)])\s+/, "")
          .replace(/^•\s*/, "")
          .trim();
      } while (current !== previous);

      // Collapse multiple spaces within the line into a single space.
      return current.replace(/ {2,}/g, " ");
    });

    // Rejoin lines and collapse multiple consecutive blank lines into at most one blank line.
    return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  } catch (err) {
    return "";
  }
}

// Checks whether a prefix before a colon looks like a person's name rather than a label like "FYI" or "Note".
function isLikelySpeakerName(candidate, config) {
  if (!candidate) {
    return false;
  }

  const trimmed = candidate.trim();
  // Speaker names should be reasonably short (1 to 3 words) and start with a letter.
  if (trimmed.length < 2 || trimmed.length > 35 || !/^[A-Za-z]/.test(trimmed)) {
    return false;
  }

  const words = trimmed.split(/\s+/);
  if (words.length > 3) {
    return false;
  }

  const lower = trimmed.toLowerCase();
  const nonSpeakerLabels = new Set([
    "note",
    "notes",
    "update",
    "updates",
    "summary",
    "decision",
    "decisions",
    "action",
    "task",
    "tasks",
    "reminder",
    "context",
    "background",
    "status",
    "agenda",
    "question",
    "issue",
    "risk",
    "blocker",
    ...(Array.isArray(config.skipCues) ? config.skipCues.map((c) => c.toLowerCase()) : []),
    ...(Array.isArray(config.actionCues) ? config.actionCues.map((c) => c.toLowerCase()) : [])
  ]);

  return !nonSpeakerLabels.has(lower);
}

// Extracts a leading "Name:" speaker prefix from a line if present, returning both the speaker and remaining text.
function extractSpeakerPrefix(line, config) {
  const match = line.match(/^([A-Za-z][A-Za-z0-9 .'-]{0,34}):\s+(.+)$/);
  if (match && isLikelySpeakerName(match[1], config)) {
    return {
      speaker: match[1].trim(),
      strippedText: match[2].trim()
    };
  }
  return {
    speaker: null,
    strippedText: line.trim()
  };
}

// Splits a single line on '.', '!', '?', and ';' while protecting decimal numbers and common abbreviations.
function splitLineIntoSegments(line) {
  const placeholder = "\u0000";

  // Protect decimal numbers (e.g., 3.5) and common abbreviations (e.g., Dr., e.g., etc.) from false splits.
  const protectedLine = line
    .replace(/(\d)\.(\d)/g, `$1${placeholder}$2`)
    .replace(/\b(Mr|Mrs|Ms|Dr|Prof|Sr|Jr|vs|etc|e\.g|i\.e|Dept|Fig|No)\./gi, (m) =>
      m.replace(/\./g, placeholder)
    );

  // Split after sentence-ending punctuation or semicolons followed by whitespace or end-of-line.
  const rawParts = protectedLine
    .split(/(?<=[.!?;])(?:\s+|$)/)
    .map((part) => part.replace(new RegExp(placeholder, "g"), ".").trim())
    .filter(Boolean);

  return rawParts.length > 0 ? rawParts : [line.trim()];
}

// Splits normalized text by lines first and then by sentence punctuation and ';', preserving originalText and speaker.
function splitSentences(text) {
  try {
    const normalized = normalize(text);
    if (!normalized) {
      return [];
    }

    const config = getActiveConfig();
    const lines = normalized.split("\n").filter((line) => line.trim().length > 0);
    const sentences = [];

    for (const line of lines) {
      const { speaker, strippedText } = extractSpeakerPrefix(line, config);
      const rawSegments = splitLineIntoSegments(line);
      const cleanSegments = splitLineIntoSegments(strippedText);

      for (let i = 0; i < cleanSegments.length; i++) {
        const cleanText = cleanSegments[i];
        if (!cleanText) {
          continue;
        }
        const originalText = rawSegments[i] || cleanText;
        sentences.push({
          text: cleanText,
          originalText: originalText,
          speaker: speaker
        });
      }
    }

    return sentences;
  } catch (err) {
    return [];
  }
}

// Checks whether a sentence contains a negation phrase that cancels an action item (such as "won't" or "no need to").
function hasNegation(lowerText) {
  const negationPatterns = [
    /\bwon't\b/,
    /\bwill\s+not\b/,
    /\bno\s+need\s+to\b/,
    /\b(?:don't|do\s+not|doesn't|does\s+not|didn't|did\s+not)\s+need\s+to\b/,
    /\b(?:don't|do\s+not|doesn't|does\s+not)\s+have\s+to\b/,
    /\b(?:shouldn't|should\s+not)\b/,
    /\b(?:mustn't|must\s+not)\b/,
    /\b(?:can't|cannot|can\s+not|couldn't|could\s+not)\b/,
    /\b(?:wouldn't|would\s+not)\b/,
    /\b(?:not|isn't|aren't|am\s+not)\s+going\s+to\b/,
    /\bno\s+action\s+(?:needed|required)\b/,
    /\bnothing\s+to\s+do\b/
  ];

  return negationPatterns.some((pattern) => pattern.test(lowerText));
}

// Checks whether a sentence has a skip cue, decision/FYI marker, or completed past-tense phrasing.
function isPastOrNonAction(lowerText, skipCues) {
  if (Array.isArray(skipCues)) {
    for (const cue of skipCues) {
      if (!cue || typeof cue !== "string") {
        continue;
      }
      const pattern = new RegExp(`\\b${escapeRegex(cue.trim().toLowerCase())}\\b`);
      if (pattern.test(lowerText)) {
        return true;
      }
    }
  }

  // Catch completed status phrases like "already sent" or "already fixed".
  if (/\balready\s+(?:sent|done|finished|completed|fixed|handled|submitted|updated|merged|deployed)\b/.test(lowerText)) {
    return true;
  }

  return false;
}

// Checks whether a sentence contains at least one configured action cue (including "<Name> to <verb>").
function hasActionCue(originalCaseText, lowerText, actionCues) {
  if (!Array.isArray(actionCues)) {
    return false;
  }

  for (const cue of actionCues) {
    if (!cue || typeof cue !== "string") {
      continue;
    }

    const normalizedCue = cue.trim().toLowerCase();
    if (!normalizedCue) {
      continue;
    }

    // Special rule: "to" only counts as an action cue when it immediately follows a person's name.
    if (normalizedCue === "to") {
      if (/(?:^|,\s*)[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?\s+to\s+[a-z]+\b/.test(originalCaseText)) {
        return true;
      }
      continue;
    }

    // Support contractions like "we'll" or "I'll" alongside the "will" cue.
    if (normalizedCue === "will") {
      if (/\b(?:will|[a-z]+'ll)\b/.test(lowerText)) {
        return true;
      }
      continue;
    }

    const pattern = new RegExp(`\\b${escapeRegex(normalizedCue)}\\b`);
    if (pattern.test(lowerText)) {
      return true;
    }
  }

  return false;
}

// Determines if a sentence is an actionable task: has an action cue, is not negated, and is not past tense or FYI/decision.
function isTask(sentence, config) {
  try {
    const rawText =
      typeof sentence === "string"
        ? sentence
        : sentence && typeof sentence.text === "string"
        ? sentence.text
        : "";

    const trimmed = rawText.trim();
    if (!trimmed) {
      return false;
    }

    const cfg = getActiveConfig(config);
    const lowerText = trimmed.toLowerCase();

    if (hasNegation(lowerText)) {
      return false;
    }

    if (isPastOrNonAction(lowerText, cfg.skipCues)) {
      return false;
    }

    return hasActionCue(trimmed, lowerText, cfg.actionCues);
  } catch (err) {
    return false;
  }
}

// Extracts task objects from raw meeting notes; owner assignment and date resolution are deferred to later steps.
function extractTasks(notesText, meetingDate, config, attendees) {
  try {
    if (typeof notesText !== "string" || !notesText.trim()) {
      return [];
    }

    const cfg = getActiveConfig(config);
    const resolveDates = getResolveDates();
    const sentences = splitSentences(notesText);
    const tasks = [];

    for (const sentence of sentences) {
      if (!isTask(sentence, cfg)) {
        continue;
      }

      // Invoke resolveDates safely (returns [] when stubbed; full date parsing is added in the next step).
      let dates = [];
      try {
        const resolved = resolveDates(sentence.text, meetingDate, cfg);
        dates = Array.isArray(resolved) ? resolved : [];
      } catch (err) {
        dates = [];
      }

      tasks.push({
        id: `task-${tasks.length + 1}`,
        task: sentence.text,
        owner: cfg.unassignedLabel,
        deadline: null,
        deadlineRaw: null,
        allDates: dates,
        originalSentence: sentence.originalText,
        flags: []
      });
    }

    return tasks;
  } catch (err) {
    return [];
  }
}

// Export public functions for both Node.js (CommonJS) and browser environments.
const Extractor = { extractTasks, splitSentences, isTask };

if (typeof module !== "undefined" && module.exports) {
  module.exports = Extractor;
} else if (typeof window !== "undefined") {
  window.Extractor = Extractor;
}