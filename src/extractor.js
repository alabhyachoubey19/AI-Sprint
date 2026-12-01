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
  noOwnerWords: [
    "someone",
    "somebody",
    "anyone",
    "anybody",
    "team",
    "we",
    "everyone",
    "nobody"
  ],
  vagueWords: ["asap", "soon", "whenever", "later", "at some point", "urgently"],
  deadlineCues: ["by", "before", "due", "until", "till", "no later than", "latest"],
  unassignedLabel: "Unassigned"
};

// Common sentence-start filler words, pronouns, days, months, and generic nouns that are not people's names.
const NON_NAME_WORDS = new Set([
  "the", "a", "an", "this", "that", "these", "those",
  "it", "he", "she", "they", "we", "you", "i", "me", "us", "him", "her", "them",
  "please", "let", "let's", "lets", "tell", "ask", "remind", "have", "get",
  "make", "ensure", "confirm", "check", "send", "update", "review", "follow",
  "notify", "ping", "can", "could", "would", "will", "shall", "should", "must",
  "action", "todo", "task", "tasks", "item", "items", "note", "notes",
  "next", "first", "then", "also", "so", "and", "or", "but", "if", "when",
  "while", "before", "after", "by", "on", "in", "at", "for", "from", "with",
  "to", "of", "as", "into", "about", "until", "till", "during",
  "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday",
  "january", "february", "march", "april", "may", "june", "july", "august",
  "september", "october", "november", "december",
  "today", "tomorrow", "yesterday", "eod", "eow", "asap", "fyi", "tbd",
  "all", "both", "each", "every", "some", "any", "no", "none", "one", "two",
  "client", "customer", "manager", "lead", "engineering", "design", "marketing",
  "sales", "product", "hr", "finance", "legal", "ops", "support", "management",
  "budget", "report", "meeting", "project", "website", "server", "database",
  "document", "docs", "proposal", "invoice", "schedule", "agenda", "release",
  "feature", "bug", "issue", "ticket", "slide", "slides", "deck", "email",
  "demo", "launch", "sprint", "plan", "draft", "file", "code", "api", "ui", "ux", "qa", "pr"
]);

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

// Properly capitalizes each word and hyphen/apostrophe segment of a person's name.
function capitalizeName(name) {
  if (!name || typeof name !== "string") {
    return "";
  }

  return name
    .trim()
    .replace(/^@+/, "")
    .replace(/[,.;:!?]+$/, "")
    .split(/\s+/)
    .filter(Boolean)
    .map((word) =>
      word
        .split(/([-'])/)
        .map((part) => {
          if (part === "-" || part === "'") {
            return part;
          }
          return part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
        })
        .join("")
    )
    .join(" ");
}

// Builds a case-insensitive lookup structure for the provided attendees list.
function buildAttendeeLookup(attendees) {
  const exactMap = new Map();
  const firstNameMap = new Map();

  if (!Array.isArray(attendees)) {
    return { exactMap, firstNameMap };
  }

  for (const entry of attendees) {
    if (typeof entry !== "string" || !entry.trim()) {
      continue;
    }
    const clean = capitalizeName(entry);
    const lower = clean.toLowerCase();
    exactMap.set(lower, clean);

    const firstWord = lower.split(/\s+/)[0];
    if (firstWord && !firstNameMap.has(firstWord)) {
      firstNameMap.set(firstWord, clean);
    }
  }

  return { exactMap, firstNameMap };
}

// Checks whether a word or phrase is in the configured noOwnerWords list (e.g., "someone", "we", "team").
function isNoOwnerWord(phrase, config) {
  if (!phrase || typeof phrase !== "string") {
    return false;
  }
  const lower = phrase.trim().replace(/^@+/, "").toLowerCase();
  const list = Array.isArray(config.noOwnerWords) ? config.noOwnerWords : [];
  return list.some((w) => typeof w === "string" && w.trim().toLowerCase() === lower);
}

// Validates a single candidate name token or multi-word name and returns { name, isAttendee } or null.
function validateSingleName(candidate, config, attendeeLookup, allowExplicitMention) {
  if (!candidate || typeof candidate !== "string") {
    return null;
  }

  const hadAtPrefix = candidate.trim().startsWith("@");
  const cleaned = candidate
    .trim()
    .replace(/^@+/, "")
    .replace(/[,.;:!?]+$/, "")
    .trim();

  if (!cleaned || cleaned.length > 40) {
    return null;
  }

  if (isNoOwnerWord(cleaned, config)) {
    return null;
  }

  const lower = cleaned.toLowerCase();

  // Prefer matching against the provided attendees array (case-insensitive).
  if (attendeeLookup.exactMap.has(lower)) {
    return { name: attendeeLookup.exactMap.get(lower), isAttendee: true };
  }
  if (!cleaned.includes(" ") && attendeeLookup.firstNameMap.has(lower)) {
    return { name: capitalizeName(cleaned), isAttendee: true };
  }

  const words = cleaned.split(/\s+/);
  if (words.length > 3) {
    return null;
  }

  for (const word of words) {
    const wordLower = word.toLowerCase();
    if (NON_NAME_WORDS.has(wordLower) || isNoOwnerWord(wordLower, config)) {
      return null;
    }
    if (!allowExplicitMention && !hadAtPrefix && !/^[A-Z][a-zA-Z'-]*$/.test(word)) {
      return null;
    }
    if (!/^[A-Za-z][a-zA-Z'-]*$/.test(word)) {
      return null;
    }
  }

  return { name: capitalizeName(cleaned), isAttendee: false };
}

// Parses a subject phrase (which may contain "Name1, Name2 and Name3" or lead-in verbs like "tell Rahul") into valid names.
function parseNameList(rawPhrase, config, attendeeLookup, allowExplicitMention) {
  if (!rawPhrase || typeof rawPhrase !== "string") {
    return [];
  }

  // Strip leading directive/filler words such as "tell", "ask", "remind", "please", "can you", "let's".
  let cleaned = rawPhrase.trim();
  let previous;
  do {
    previous = cleaned;
    cleaned = cleaned
      .replace(
        /^(?:please|let's|lets|can\s+you|could\s+you|would\s+you|will\s+you|tell|ask|remind|have|get|notify|ping|ensure|make\s+sure|so|then|also|next|first|and|but)\s+/i,
        ""
      )
      .trim();
  } while (cleaned !== previous);

  // Split by commas and "and" / "&" to support single and multiple owners ("Name1, Name2").
  const rawParts = cleaned
    .split(/\s*(?:,|\band\b|&)\s*/i)
    .map((part) => part.trim())
    .filter(Boolean);

  const validEntries = [];
  for (const part of rawParts) {
    // Also strip leading directive verbs on individual parts (e.g., "and tell Priya").
    const trimmedPart = part
      .replace(/^(?:tell|ask|remind|have|get|notify|ping|please)\s+/i, "")
      .trim();
    const result = validateSingleName(trimmedPart, config, attendeeLookup, allowExplicitMention);
    if (result) {
      validEntries.push(result);
    }
  }

  // If any candidates matched the attendees list, prefer those attendee matches.
  const attendeeMatches = validEntries.filter((entry) => entry.isAttendee);
  const chosen = attendeeMatches.length > 0 ? attendeeMatches : validEntries;

  // Deduplicate names while preserving order.
  const seen = new Set();
  const names = [];
  for (const entry of chosen) {
    const key = entry.name.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      names.push(entry.name);
    }
  }

  return names;
}

// Detects the task owner from a sentence using speaker context, explicit assignments, action cues, and attendees.
function detectOwner(sentence, config, attendees) {
  try {
    const cfg = getActiveConfig(config);
    const unassigned = cfg.unassignedLabel || "Unassigned";
    const attendeeLookup = buildAttendeeLookup(attendees);

    let text = "";
    let speaker = null;

    if (typeof sentence === "string") {
      const extracted = extractSpeakerPrefix(sentence.trim(), cfg);
      text = extracted.strippedText;
      speaker = extracted.speaker;
    } else if (sentence && typeof sentence === "object") {
      text = typeof sentence.text === "string" ? sentence.text.trim() : "";
      speaker = typeof sentence.speaker === "string" ? sentence.speaker.trim() : null;
    }

    if (!text) {
      return { owner: unassigned, flags: ["no_owner"] };
    }

    // Rule 4: First-person commitment ("I will" / "I'll" / "I should" / "I need to" / "I have to") with a known speaker.
    if (
      speaker &&
      /\bI(?:'ll|\s+(?:will|shall|should|must|need\s+to|have\s+to|am\s+going\s+to)|'m\s+going\s+to)\b/.test(text)
    ) {
      const validSpeaker = validateSingleName(speaker, cfg, attendeeLookup, true);
      if (validSpeaker) {
        return { owner: validSpeaker.name, flags: [] };
      }
    }

    // Rule 2a: Explicit "@Name" mentions (supports "@Rahul and @Priya").
    const atMentionMatch = text.match(
      /@[A-Za-z][a-zA-Z'-]*(?:\s*(?:,|\band\b|&)\s*@?[A-Za-z][a-zA-Z'-]*)*/
    );
    if (atMentionMatch) {
      const names = parseNameList(atMentionMatch[0], cfg, attendeeLookup, true);
      if (names.length > 0) {
        return { owner: names.join(", "), flags: [] };
      }
    }

    // Rule 2b: "assigned to Name" (stops before deadline/preposition phrases like "by Friday").
    const assignedToMatch = text.match(
      /\bassigned\s+to\s+(@?[A-Za-z][a-zA-Z'-]*(?:\s+[A-Za-z][a-zA-Z'-]*){0,2}(?:\s*(?:,|\band\b|&)\s*@?[A-Za-z][a-zA-Z'-]*(?:\s+[A-Za-z][a-zA-Z'-]*){0,2})*)/i
    );
    if (assignedToMatch) {
      const cleanedTarget = assignedToMatch[1]
        .split(/\s+(?:by|on|for|before|after|until|till|from|with|in|at|who|that|which)\b/i)[0]
        .trim();
      const names = parseNameList(cleanedTarget, cfg, attendeeLookup, true);
      if (names.length > 0) {
        return { owner: names.join(", "), flags: [] };
      }
    }

    // Rule 2c: "Name is/are responsible for ..."
    const responsibleMatch = text.match(
      /^(.+?)\s+(?:is|are)?\s*responsible\s+for\b/i
    );
    if (responsibleMatch) {
      const names = parseNameList(responsibleMatch[1], cfg, attendeeLookup, false);
      if (names.length > 0) {
        return { owner: names.join(", "), flags: [] };
      }
    }

    // Rules 1 & 3: "Name will/to/should/needs to/has to ..." and "Name1, Name2 and Name3 will/to ..."
    const actionOwnerMatch = text.match(
      /^(.+?)\s+(?:will|'ll|shall|should|must|needs\s+to|need\s+to|has\s+to|have\s+to|(?:is|are)\s+going\s+to|to\s+[a-z]{2,})\b/i
    );
    if (actionOwnerMatch) {
      let subjectChunk = actionOwnerMatch[1].trim();

      // If there is an introductory clause before a comma (e.g., "After the meeting, Rahul will..."), inspect the trailing clause if the first part isn't a name.
      if (subjectChunk.includes(",")) {
        const commaParts = subjectChunk.split(",").map((p) => p.trim()).filter(Boolean);
        const firstPartNames = parseNameList(commaParts[0], cfg, attendeeLookup, false);
        if (firstPartNames.length === 0 && commaParts.length > 1) {
          subjectChunk = commaParts.slice(1).join(", ");
        }
      }

      const names = parseNameList(subjectChunk, cfg, attendeeLookup, false);
      if (names.length > 0) {
        return { owner: names.join(", "), flags: [] };
      }
    }

    // Rule 6: noOwnerWords or no owner found -> return unassignedLabel with "no_owner" flag.
    return { owner: unassigned, flags: ["no_owner"] };
  } catch (err) {
    const fallbackUnassigned =
      config && typeof config.unassignedLabel === "string"
        ? config.unassignedLabel
        : FALLBACK_CONFIG.unassignedLabel;
    return { owner: fallbackUnassigned, flags: ["no_owner"] };
  }
}

function getHitRaw(hit) {
  if (typeof hit.raw === "string" && hit.raw) {
    return hit.raw;
  }
  return typeof hit.dateText === "string" ? hit.dateText : "";
}

function removeDatePhrase(text, hit) {
  const raw = getHitRaw(hit);
  if (!raw) {
    return text.trim();
  }

  const index =
    Number.isInteger(hit.index) &&
    text.slice(hit.index, hit.index + raw.length).toLowerCase() === raw.toLowerCase()
      ? hit.index
      : text.toLowerCase().indexOf(raw.toLowerCase());
  if (index < 0) {
    return text.trim();
  }

  return (text.slice(0, index) + text.slice(index + raw.length))
    .replace(/\s+([,.;!?])/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/^[\s,;:.!?-]+|[\s,;:.!?-]+$/g, "")
    .trim();
}

function getSharedActionPrefix(text, config) {
  const cues = Array.isArray(config.actionCues) ? config.actionCues : [];
  const orderedCues = cues
    .filter((cue) => typeof cue === "string" && cue.trim())
    .sort((a, b) => b.length - a.length);

  for (const cue of orderedCues) {
    const pattern = new RegExp(
      `\\b${escapeRegex(cue.trim())}\\b\\s+([A-Za-z][A-Za-z'-]*)`,
      "i"
    );
    const match = pattern.exec(text);
    if (match) {
      return text.slice(0, match.index + match[0].length).trim();
    }
  }
  return "";
}

function splitDateClauses(text, dateHits, config) {
  if (dateHits.length < 2) {
    return null;
  }

  const separators = [];
  const conjunction = /\band\b/gi;
  let match;
  while ((match = conjunction.exec(text)) !== null) {
    const before = dateHits.filter((hit) => hit.index < match.index);
    const after = dateHits.filter((hit) => hit.index > match.index);
    if (before.length && after.length) {
      separators.push({ index: match.index, length: match[0].length });
    }
  }
  if (separators.length !== dateHits.length - 1) {
    return null;
  }

  const parts = [];
  let start = 0;
  for (const separator of separators) {
    parts.push({ start, text: text.slice(start, separator.index).trim() });
    start = separator.index + separator.length;
  }
  parts.push({ start, text: text.slice(start).trim() });

  if (parts.length !== dateHits.length) {
    return null;
  }

  const sharedPrefix = getSharedActionPrefix(parts[0].text, config);
  if (!hasActionCue(parts[0].text, parts[0].text.toLowerCase(), config.actionCues)) {
    return null;
  }

  const clauses = [];
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const hit = dateHits[i];
    if (hit.index < part.start || hit.index >= part.start + part.text.length) {
      return null;
    }

    let clauseText = part.text;
    if (
      i > 0 &&
      !hasActionCue(clauseText, clauseText.toLowerCase(), config.actionCues)
    ) {
      if (!sharedPrefix || !/^(?:the|a|an|this|that|my|our|his|her|their|its)\b/i.test(clauseText)) {
        return null;
      }
      clauseText = `${sharedPrefix} ${clauseText}`;
    }
    clauses.push({ text: clauseText, hit });
  }

  return clauses;
}

function addFlag(flags, flag) {
  if (!flags.includes(flag)) {
    flags.push(flag);
  }
}

// Extracts task objects from raw meeting notes with detected owners and flags.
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

      let hits = [];
      try {
        const resolved = resolveDates(sentence.text, meetingDate, cfg);
        hits = Array.isArray(resolved)
          ? resolved.filter((hit) => hit && typeof hit === "object")
          : [];
      } catch (err) {
        hits = [];
      }

      const { owner, flags } = detectOwner(sentence, cfg, attendees);
      const dateHits = hits.filter((hit) => hit.kind !== "vague");
      const allDates = hits
        .filter((hit) => typeof hit.iso === "string" && hit.iso)
        .map((hit) => hit.iso);
      const datesAreMultiple = new Set(allDates).size > 1;
      const hasVagueHit = hits.some((hit) => hit.kind === "vague");
      const hasRealDate = dateHits.some((hit) => typeof hit.iso === "string" && hit.iso);
      const taskFlags = flags.slice();

      if (datesAreMultiple) {
        addFlag(taskFlags, "multiple_dates");
      }
      if (hits.some((hit) => hit.needsReview || (hit.iso === null && hit.kind !== "vague"))) {
        addFlag(taskFlags, "ambiguous_date");
      }
      if (hasVagueHit && !hasRealDate) {
        addFlag(taskFlags, "vague_deadline");
      } else if (hits.length === 0) {
        addFlag(taskFlags, "no_deadline");
      }

      const deadlineCues = Array.isArray(cfg.deadlineCues)
        ? cfg.deadlineCues.map((cue) => String(cue).trim().toLowerCase())
        : [];
      const chooseDeadlineHit = (candidates) =>
        candidates.find(
          (hit) => typeof hit.cue === "string" && deadlineCues.includes(hit.cue.toLowerCase())
        ) || candidates[candidates.length - 1] || null;

      const splitClauses = splitDateClauses(
        sentence.text,
        dateHits.filter((hit) => Number.isInteger(hit.index)),
        cfg
      );
      const taskClauses = splitClauses || [{ text: sentence.text, hit: null }];

      for (const clause of taskClauses) {
        const deadlineHit = clause.hit || chooseDeadlineHit(dateHits);
        tasks.push({
          id: `task-${tasks.length + 1}`,
          task: clause.hit ? removeDatePhrase(clause.text, clause.hit) : hits.reduce(
            (cleaned, hit) => removeDatePhrase(cleaned, hit),
            sentence.text
          ),
          owner: owner,
          deadline: deadlineHit && typeof deadlineHit.iso === "string" ? deadlineHit.iso : null,
          deadlineRaw: deadlineHit ? getHitRaw(deadlineHit) || null : null,
          allDates: allDates,
          originalSentence: sentence.originalText,
          flags: taskFlags.slice()
        });
      }
    }

    return tasks;
  } catch (err) {
    return [];
  }
}

// Export public functions for both Node.js (CommonJS) and browser environments.
const Extractor = { extractTasks, splitSentences, isTask, detectOwner };

if (typeof module !== "undefined" && module.exports) {
  module.exports = Extractor;
} else if (typeof window !== "undefined") {
  window.Extractor = Extractor;
}
