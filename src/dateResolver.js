/**
 * Resolves relative and absolute dates from meeting note text.
 * Supports: today, tomorrow, tmrw, day after tomorrow, yesterday,
 * weekdays (Fri, Friday, this Friday, next Friday, by Friday),
 * next week, end of week/EOW, EOM, EOD, in N days/weeks, next month,
 * and absolute dates (15 Dec, Dec 15, 2026-12-15, 15/12/2026, 31 Feb).
 */
function resolveDates(text, meetingDate, config = {}) {
  const dateFormat = config.dateFormat || "DMY";
  const baseDate =
    meetingDate instanceof Date && !Number.isNaN(meetingDate.getTime())
      ? new Date(meetingDate.getFullYear(), meetingDate.getMonth(), meetingDate.getDate())
      : parseLocalISO(meetingDate);
  if (!baseDate || typeof text !== "string") return [];

  const hits = [];
  const monthMap = {
    jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2,
    apr: 3, april: 3, may: 4, jun: 5, june: 5, jul: 6, july: 6,
    aug: 7, august: 7, sep: 8, sept: 8, september: 8,
    oct: 9, october: 9, nov: 10, november: 10, dec: 11, december: 11
  };
  const dayMap = {
    sun: 0, sunday: 0, mon: 1, monday: 1, tue: 2, tues: 2, tuesday: 2,
    wed: 3, wednesday: 3, thu: 4, thur: 4, thurs: 4, thursday: 4,
    fri: 5, friday: 5, sat: 6, saturday: 6
  };

  // Master regex capturing optional cue word + date expression
  const pattern = /\b(?:(no later than|by|before|on|due|until|till|latest)\s+)?(day after tomorrow|tomorrow|tmrw|today|yesterday|eod|eow|end of week|eom|next week|next month|in\s+\d+\s+(?:day|days|week|weeks)|(?:this|next)?\s*(?:mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)|\d{4}-\d{2}-\d{2}|\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}|\d{1,2}(?:st|nd|rd|th)?\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s+\d{4})?|(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?)\b/gi;

  let match;
  while ((match = pattern.exec(text)) !== null) {
    const fullMatch = match[0];
    const cue = match[1] ? match[1].toLowerCase() : null;
    const rawExpr = match[2].trim();
    const lower = rawExpr.toLowerCase();

    let resolved = null;
    let needsReview = false;

    // 1. Simple relative keywords
    if (lower === "today" || lower === "eod") {
      resolved = formatISO(baseDate);
    } else if (lower === "tomorrow" || lower === "tmrw") {
      resolved = formatISO(addDays(baseDate, 1));
    } else if (lower === "day after tomorrow") {
      resolved = formatISO(addDays(baseDate, 2));
    } else if (lower === "yesterday") {
      resolved = formatISO(addDays(baseDate, -1));
    } else if (lower === "eow" || lower === "end of week") {
      // Friday of current week
      const diff = (5 - baseDate.getDay() + 7) % 7;
      resolved = formatISO(addDays(baseDate, diff));
    } else if (lower === "eom") {
      const lastDay = new Date(baseDate.getFullYear(), baseDate.getMonth() + 1, 0);
      resolved = formatISO(lastDay);
    } else if (lower === "next week") {
      resolved = formatISO(addDays(baseDate, 7));
    } else if (lower === "next month") {
      const d = buildValidDate(baseDate.getFullYear(), baseDate.getMonth() + 1, baseDate.getDate());
      resolved = d ? formatISO(d) : null;
      if (!resolved) needsReview = true;
    }
    // 2. "in N days/weeks"
    else if (/^in\s+(\d+)\s+(day|days|week|weeks)$/i.test(lower)) {
      const m = lower.match(/^in\s+(\d+)\s+(day|days|week|weeks)$/i);
      const count = parseInt(m[1], 10);
      const mult = m[2].startsWith("week") ? 7 : 1;
      resolved = formatISO(addDays(baseDate, count * mult));
    }
    // 3. Weekdays: "Friday", "this Friday", "next Friday"
    else if (/^(?:(this|next)\s+)?([a-z]+)$/i.test(lower) && dayMap[lower.replace(/^(this|next)\s+/, "")] !== undefined) {
      const parts = lower.split(/\s+/);
      const modifier = parts.length === 2 ? parts[0] : null;
      const targetDay = dayMap[parts[parts.length - 1]];
      let diff = (targetDay - baseDate.getDay() + 7) % 7;
      if (diff === 0 && modifier !== "this") diff = 7;
      if (modifier === "next" && diff < 7) diff += 7;
      resolved = formatISO(addDays(baseDate, diff));
    }
    // 4. ISO format YYYY-MM-DD
    else if (/^\d{4}-\d{2}-\d{2}$/.test(lower)) {
      const [y, m, d] = lower.split("-").map(Number);
      const valid = buildValidDate(y, m - 1, d);
      if (valid) resolved = formatISO(valid);
      else needsReview = true;
    }
    // 5. Numeric slash/dash DD/MM/YYYY or MM/DD/YYYY
    else if (/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/.test(lower)) {
      const [, p1, p2, p3] = lower.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
      const year = p3.length === 2 ? 2000 + Number(p3) : Number(p3);
      const day = dateFormat === "MDY" ? Number(p2) : Number(p1);
      const month = dateFormat === "MDY" ? Number(p1) - 1 : Number(p2) - 1;
      const valid = buildValidDate(year, month, day);
      if (valid) resolved = formatISO(valid);
      else needsReview = true;
    }
    // 6. Month name formats: "15 Dec", "15th December 2026", "Dec 15"
    else {
      const dmyMatch = lower.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]+)(?:\s+(\d{4}))?$/);
      const mdyMatch = lower.match(/^([a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?$/);
      let day, month, year;
      if (dmyMatch && monthMap[dmyMatch[2]] !== undefined) {
        day = Number(dmyMatch[1]);
        month = monthMap[dmyMatch[2]];
        year = dmyMatch[3] ? Number(dmyMatch[3]) : baseDate.getFullYear();
      } else if (mdyMatch && monthMap[mdyMatch[1]] !== undefined) {
        month = monthMap[mdyMatch[1]];
        day = Number(mdyMatch[2]);
        year = mdyMatch[3] ? Number(mdyMatch[3]) : baseDate.getFullYear();
      }
      if (day !== undefined) {
        const valid = buildValidDate(year, month, day);
        if (valid) resolved = formatISO(valid);
        else needsReview = true;
      }
    }

    const dayMonthMatch = lower.match(/^\d{1,2}(?:st|nd|rd|th)?\s+([a-z]+)/);
    const monthDayMatch = lower.match(/^([a-z]+)\s+\d{1,2}/);
    const isAbsolute =
      /^\d{4}-\d{2}-\d{2}$/.test(lower) ||
      /^\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}$/.test(lower) ||
      (dayMonthMatch && monthMap[dayMonthMatch[1]] !== undefined) ||
      (monthDayMatch && monthMap[monthDayMatch[1]] !== undefined);

    hits.push({
      raw: fullMatch,
      dateText: rawExpr,
      cue: cue,
      iso: resolved,
      needsReview: needsReview,
      index: match.index,
      kind: isAbsolute ? "absolute" : "relative"
    });
  }

  if (Array.isArray(config.vagueWords)) {
    for (const word of config.vagueWords) {
      if (typeof word !== "string" || !word.trim()) continue;
      const vaguePattern = new RegExp(`\\b${escapeRegex(word.trim())}\\b`, "gi");
      let vagueMatch;
      while ((vagueMatch = vaguePattern.exec(text)) !== null) {
        hits.push({
          raw: vagueMatch[0],
          iso: null,
          kind: "vague",
          index: vagueMatch.index,
          cue: null,
          needsReview: false
        });
      }
    }
  }

  return hits.sort((a, b) => a.index - b.index);
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseLocalISO(str) {
  if (!str || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return null;
  const [y, m, d] = str.split("-").map(Number);
  return buildValidDate(y, m - 1, d);
}

function buildValidDate(y, m, d) {
  const dt = new Date(y, m, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m || dt.getDate() !== d) return null;
  return dt;
}

function addDays(date, days) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function formatISO(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// Export for both Node.js tests and Browser window
const DateResolver = { resolveDates };
if (typeof window !== "undefined") window.DateResolver = DateResolver;
if (typeof module !== "undefined") module.exports = DateResolver;