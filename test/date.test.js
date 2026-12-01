const { resolveDates } = require("../src/dateResolver.js");

const MEETING_DATE = "2026-12-07"; // Monday
const cfgDMY = { dateFormat: "DMY" };
const cfgMDY = { dateFormat: "MDY" };

function test(label, text, expectedIso, expectedCue = null, expectedReview = false, cfg = cfgDMY) {
  const res = resolveDates(text, MEETING_DATE, cfg);
  console.assert(res.length > 0, `FAIL [${label}]: No date found in "${text}"`);
  if (res.length > 0) {
    console.assert(
      res[0].iso === expectedIso,
      `FAIL [${label}]: Expected ISO ${expectedIso}, got ${res[0].iso}`
    );
    console.assert(
      res[0].cue === expectedCue,
      `FAIL [${label}]: Expected cue ${expectedCue}, got ${res[0].cue}`
    );
    console.assert(
      res[0].needsReview === expectedReview,
      `FAIL [${label}]: Expected needsReview=${expectedReview}, got ${res[0].needsReview}`
    );
  }
}

test("Today / EOD", "Send report by EOD", "2026-12-07", "by");
test("Tomorrow", "Finish slides tomorrow", "2026-12-08", null);
test("Tmrw shorthand", "Call client tmrw", "2026-12-08", null);
test("Day after tomorrow", "Deploy day after tomorrow", "2026-12-09", null);
test("Weekday by Friday", "Submit deck by Friday", "2026-12-11", "by");
test("Next Friday", "Review next Friday", "2026-12-18", null);
test("In N days", "Follow up in 3 days", "2026-12-10", null);
test("In N weeks", "Audit in 2 weeks", "2026-12-21", null);
test("EOM", "Close books before EOM", "2026-12-31", "before");
test("Month name DMY", "Launch on 15 Dec", "2026-12-15", "on");
test("Slash DMY", "Deadline 15/12/2026", "2026-12-15", null, false, cfgDMY);
test("Slash MDY", "Deadline 12/15/2026", "2026-12-15", null, false, cfgMDY);
test("Invalid date 31 Feb", "Deliver by 31 Feb", null, "by", true);

console.log("All dateResolver tests completed!");