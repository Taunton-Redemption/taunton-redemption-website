// Run with: node status.test.js
const assert = require("assert");
const { computeStatus, upcomingClosures } = require("./status.js");

const base = {
  timeZone: "America/New_York",
  closures: [],
  hours: {
    mon: [["09:00", "17:00"]], tue: [["09:00", "17:00"]], wed: [["09:00", "17:00"]],
    thu: [["09:00", "17:00"]], fri: [["09:00", "17:00"]], sat: [["09:00", "17:00"]], sun: []
  }
};
const at = (iso) => new Date(iso);
const withClosures = (list, extra) => Object.assign({}, base, { closures: list }, extra);
let passed = 0;
function test(name, fn) { fn(); passed++; console.log("ok - " + name); }

// 2026-11-23 is a Monday; New York is UTC-5 in November, UTC-4 in July.
test("open during hours", () => {
  const s = computeStatus(base, at("2026-11-23T15:00:00Z")); // 10:00 AM
  assert.strictEqual(s.state, "open");
  assert.strictEqual(s.note, "Open until 5:00 PM today");
});
test("closed after hours, opens tomorrow", () => {
  const s = computeStatus(base, at("2026-11-23T23:00:00Z")); // 6:00 PM
  assert.strictEqual(s.state, "closed");
  assert.strictEqual(s.note, "Opens tomorrow at 9:00 AM");
});
test("closed before opening, opens today", () => {
  const s = computeStatus(base, at("2026-11-23T12:00:00Z")); // 7:00 AM
  assert.strictEqual(s.note, "Opens today at 9:00 AM");
});
test("closing time itself counts as closed", () => {
  const s = computeStatus(base, at("2026-11-23T22:00:00Z")); // 5:00 PM
  assert.strictEqual(s.state, "closed");
});
test("closed Sunday, opens tomorrow", () => {
  const s = computeStatus(base, at("2026-11-22T17:00:00Z"));
  assert.strictEqual(s.state, "closed");
  assert.strictEqual(s.note, "Opens tomorrow at 9:00 AM");
});
test("Saturday evening opens Monday", () => {
  const s = computeStatus(base, at("2026-11-28T22:30:00Z")); // Sat 5:30 PM
  assert.strictEqual(s.note, "Opens Monday at 9:00 AM");
});
test("summer daylight time handled", () => {
  const s = computeStatus(base, at("2026-07-01T14:00:00Z")); // Wed 10:00 AM EDT
  assert.strictEqual(s.state, "open");
});

// Closures and the banner
test("closure today closes the shop and shows the message", () => {
  const d = withClosures([{ message: "Closed today: power outage", start: "2026-11-23", end: "2026-11-23" }]);
  const s = computeStatus(d, at("2026-11-23T15:00:00Z"));
  assert.strictEqual(s.state, "closed");
  assert.strictEqual(s.closure, true);
  assert.strictEqual(s.message, "Closed today: power outage");
  assert.strictEqual(s.note, "Opens tomorrow at 9:00 AM");
});
test("closure with no end stays on until removed", () => {
  const s = computeStatus(withClosures([{ message: "Closed" }]), at("2026-12-15T15:00:00Z"));
  assert.strictEqual(s.state, "closed");
});
test("closure that starts later does not close the shop yet", () => {
  const s = computeStatus(withClosures([{ message: "Holiday", start: "2026-11-26", end: "2026-11-26" }]), at("2026-11-23T15:00:00Z"));
  assert.strictEqual(s.state, "open");
});
test("closure that already ended is ignored", () => {
  const s = computeStatus(withClosures([{ message: "Old", start: "2026-11-20", end: "2026-11-22" }]), at("2026-11-23T15:00:00Z"));
  assert.strictEqual(s.state, "open");
});
test("next opening skips days covered by a closure", () => {
  const s = computeStatus(withClosures([{ message: "Closed Tuesday", start: "2026-11-24", end: "2026-11-24" }]), at("2026-11-23T23:00:00Z"));
  assert.strictEqual(s.note, "Opens Wednesday at 9:00 AM");
});
test("Thanksgiving Thursday: closed all day, reopens Friday", () => {
  const d = withClosures([{ message: "Closed for Thanksgiving", start: "2026-11-26", end: "2026-11-26" }]);
  const s = computeStatus(d, at("2026-11-26T15:00:00Z")); // Thu 10:00 AM
  assert.strictEqual(s.state, "closed");
  assert.strictEqual(s.message, "Closed for Thanksgiving");
  assert.strictEqual(s.note, "Opens tomorrow at 9:00 AM");
});
test("two closures: the one covering today wins", () => {
  const d = withClosures([
    { message: "Thanksgiving", start: "2026-11-26", end: "2026-11-26" },
    { message: "Inventory", start: "2026-11-23", end: "2026-11-23" }
  ]);
  assert.strictEqual(computeStatus(d, at("2026-11-23T15:00:00Z")).message, "Inventory");
});
test("the older single override field still works", () => {
  const d = Object.assign({}, base, { override: { message: "Closed", start: "2026-11-23", end: "2026-11-23" } });
  delete d.closures;
  assert.strictEqual(computeStatus(d, at("2026-11-23T15:00:00Z")).state, "closed");
});

// The upcoming-closures notice
const tg = { message: "Closed for Thanksgiving", start: "2026-11-26", end: "2026-11-26" };
test("notice shows a closure later this week with day and reason", () => {
  const u = upcomingClosures(withClosures([tg]), at("2026-11-23T15:00:00Z"));
  assert.deepStrictEqual(u, [{ label: "Thursday, November 26", message: "Closed for Thanksgiving" }]);
});
test("notice still shows the closure on the day itself", () => {
  assert.strictEqual(upcomingClosures(withClosures([tg]), at("2026-11-26T15:00:00Z")).length, 1);
});
test("notice drops the closure once its last day is over", () => {
  assert.strictEqual(upcomingClosures(withClosures([tg]), at("2026-11-27T15:00:00Z")).length, 0);
});
test("notice appears 14 days ahead, not before", () => {
  const far = [{ message: "Inventory", start: "2026-12-07", end: "2026-12-07" }];
  assert.strictEqual(upcomingClosures(withClosures(far), at("2026-11-22T15:00:00Z")).length, 0); // 15 days out
  assert.strictEqual(upcomingClosures(withClosures(far), at("2026-11-23T15:00:00Z")).length, 1); // 14 days out
});
test("a closure entered on Saturday for next week shows right away", () => {
  const next = [{ message: "Closed for inventory", start: "2026-11-30", end: "2026-11-30" }];
  assert.strictEqual(upcomingClosures(withClosures(next), at("2026-11-28T15:00:00Z")).length, 1);
});
test("notice sorts by start date and formats ranges", () => {
  const list = [
    { message: "Inventory", start: "2026-12-01", end: "2026-12-02" },
    tg
  ];
  const u = upcomingClosures(withClosures(list), at("2026-11-24T15:00:00Z"));
  assert.strictEqual(u[0].label, "Thursday, November 26");
  assert.strictEqual(u[1].label, "Tuesday, December 1 to Wednesday, December 2");
});
test("notice uses plain \"Closed\" when no reason is given", () => {
  const u = upcomingClosures(withClosures([{ start: "2026-11-26", end: "2026-11-26" }]), at("2026-11-24T15:00:00Z"));
  assert.strictEqual(u[0].message, "Closed");
});
test("notice label: no start and no end", () => {
  const u = upcomingClosures(withClosures([{ message: "Closed for repairs" }]), at("2026-11-24T15:00:00Z"));
  assert.strictEqual(u[0].label, "Today, until further notice");
});
test("notice label: start date only", () => {
  const u = upcomingClosures(withClosures([{ start: "2026-11-26", message: "Closed for repairs" }]), at("2026-11-24T15:00:00Z"));
  assert.strictEqual(u[0].label, "Starting Thursday, November 26, until further notice");
});
test("notice label: end date only", () => {
  const u = upcomingClosures(withClosures([{ end: "2026-11-26", message: "Closed for repairs" }]), at("2026-11-24T15:00:00Z"));
  assert.strictEqual(u[0].label, "Today through Thursday, November 26");
});
test("closureNoticeDays changes the window", () => {
  const far = [{ message: "Inventory", start: "2026-12-07", end: "2026-12-07" }];
  assert.strictEqual(upcomingClosures(withClosures(far, { closureNoticeDays: 30 }), at("2026-11-22T15:00:00Z")).length, 1);
});
// Early close ("openUntil"): 2026-11-25 is a Wednesday; hours are 9:00 AM to 5:00 PM.
const half = { message: "Half day before Thanksgiving", start: "2026-11-25", end: "2026-11-25", openUntil: "12:30" };
test("early close: still open before the cutoff, with the reason", () => {
  const s = computeStatus(withClosures([half]), at("2026-11-25T15:00:00Z")); // 10:00 AM
  assert.strictEqual(s.state, "open");
  assert.strictEqual(s.message, "Half day before Thanksgiving");
  assert.strictEqual(s.note, "Open until 12:30 PM today");
});
test("early close: closed after the cutoff, next opening skips Thanksgiving", () => {
  const d = withClosures([half, { message: "Closed for Thanksgiving", start: "2026-11-26", end: "2026-11-26" }]);
  const s = computeStatus(d, at("2026-11-25T17:45:00Z")); // 12:45 PM
  assert.strictEqual(s.state, "closed");
  assert.strictEqual(s.message, "Half day before Thanksgiving");
  assert.strictEqual(s.note, "Opens Friday at 9:00 AM");
});
test("early close: the cutoff minute itself counts as closed", () => {
  const s = computeStatus(withClosures([half]), at("2026-11-25T17:30:00Z")); // 12:30 PM
  assert.strictEqual(s.state, "closed");
});
test("early close: before opening, opens today", () => {
  const s = computeStatus(withClosures([half]), at("2026-11-25T12:00:00Z")); // 7:00 AM
  assert.strictEqual(s.state, "closed");
  assert.strictEqual(s.note, "Opens today at 9:00 AM");
});
test("early close cannot extend normal hours", () => {
  const late = Object.assign({}, half, { openUntil: "18:00" });
  const s = computeStatus(withClosures([late]), at("2026-11-25T22:30:00Z")); // 5:30 PM
  assert.strictEqual(s.state, "closed");
});
test("early close before opening time closes the whole day", () => {
  const early = Object.assign({}, half, { openUntil: "08:00" });
  const s = computeStatus(withClosures([early]), at("2026-11-25T15:00:00Z"));
  assert.strictEqual(s.state, "closed");
  assert.strictEqual(s.note, "Opens tomorrow at 9:00 AM");
});
test("next opening counts an early-close day as a day the shop opens", () => {
  const s = computeStatus(withClosures([half]), at("2026-11-24T23:00:00Z")); // Tue 6:00 PM
  assert.strictEqual(s.note, "Opens tomorrow at 9:00 AM");
});
test("early close in a range applies to every day", () => {
  const range = { message: "Short days", start: "2026-11-25", end: "2026-11-26", openUntil: "12:30" };
  const s = computeStatus(withClosures([range]), at("2026-11-26T15:00:00Z")); // Thu 10:00 AM
  assert.strictEqual(s.state, "open");
  assert.strictEqual(s.note, "Open until 12:30 PM today");
});
test("notice words an early close, with and without a reason", () => {
  const u = upcomingClosures(withClosures([half]), at("2026-11-25T15:00:00Z"));
  assert.deepStrictEqual(u, [{ label: "Wednesday, November 25", message: "Closing early at 12:30 PM. Half day before Thanksgiving" }]);
  const bare = upcomingClosures(withClosures([{ start: "2026-11-25", end: "2026-11-25", openUntil: "12:30" }]), at("2026-11-25T15:00:00Z"));
  assert.strictEqual(bare[0].message, "Closing early at 12:30 PM");
});
// Closing soon: the last 15 minutes before the closing time (hours here are 9:00 AM to 5:00 PM).
test("closing soon: starts 15 minutes before closing", () => {
  const s = computeStatus(base, at("2026-11-23T21:45:00Z")); // 4:45 PM
  assert.strictEqual(s.state, "closing-soon");
  assert.strictEqual(s.note, "Open until 5:00 PM today");
});
test("closing soon: not yet at 16 minutes before closing", () => {
  assert.strictEqual(computeStatus(base, at("2026-11-23T21:44:00Z")).state, "open"); // 4:44 PM
});
test("closing soon: still shown in the last minute, then closed", () => {
  assert.strictEqual(computeStatus(base, at("2026-11-23T21:59:00Z")).state, "closing-soon"); // 4:59 PM
  assert.strictEqual(computeStatus(base, at("2026-11-23T22:00:00Z")).state, "closed"); // 5:00 PM
});
test("closing soon: uses the early close time when it is earlier", () => {
  const s = computeStatus(withClosures([half]), at("2026-11-25T17:15:00Z")); // 12:15 PM, close 12:30
  assert.strictEqual(s.state, "closing-soon");
  assert.strictEqual(s.message, "Half day before Thanksgiving");
  assert.strictEqual(s.note, "Open until 12:30 PM today");
  assert.strictEqual(computeStatus(withClosures([half]), at("2026-11-25T17:14:00Z")).state, "open"); // 12:14 PM
});
test("closing soon: an early close later than normal hours uses the normal closing time", () => {
  const late = Object.assign({}, half, { openUntil: "18:00" });
  assert.strictEqual(computeStatus(withClosures([late]), at("2026-11-25T21:50:00Z")).state, "closing-soon"); // 4:50 PM
});
test("closing soon: also before a break in a two-shift day", () => {
  const split = withClosures([], { hours: Object.assign({}, base.hours, { mon: [["09:00", "12:00"], ["13:00", "17:00"]] }) });
  assert.strictEqual(computeStatus(split, at("2026-11-23T16:50:00Z")).state, "closing-soon"); // 11:50 AM
});
test("closingSoonMinutes changes the window, and 0 turns it off", () => {
  assert.strictEqual(computeStatus(Object.assign({}, base, { closingSoonMinutes: 30 }), at("2026-11-23T21:30:00Z")).state, "closing-soon"); // 4:30 PM
  assert.strictEqual(computeStatus(Object.assign({}, base, { closingSoonMinutes: 0 }), at("2026-11-23T21:55:00Z")).state, "open"); // 4:55 PM
});
// The closures form file (closures.json): entries are turned into closures, bad ones are counted.
const { fromFormEntries } = require("./status.js");
test("form: empty end date means just the first day", () => {
  const r = fromFormEntries([{ start: "2026-12-25", end: "", untilFurtherNotice: false, openUntil: "closed", message: "Closed for Christmas" }]);
  assert.deepStrictEqual(r, { closures: [{ start: "2026-12-25", end: "2026-12-25", message: "Closed for Christmas" }], skipped: 0 });
});
test("form: date range and early close time are kept", () => {
  const r = fromFormEntries([{ start: "2026-12-24", end: "2026-12-24", openUntil: "12:30", message: "Half day" }, { start: "2026-12-29", end: "2026-12-31", message: "Inventory" }]);
  assert.strictEqual(r.closures[0].openUntil, "12:30");
  assert.strictEqual(r.closures[1].end, "2026-12-31");
});
test("form: \"closed\" or empty hours means closed all day", () => {
  const r = fromFormEntries([{ start: "2026-12-25", openUntil: "closed" }, { start: "2026-12-26", openUntil: "" }]);
  assert.strictEqual(r.closures[0].openUntil, undefined);
  assert.strictEqual(r.closures[1].openUntil, undefined);
});
test("form: until further notice has no end date and ignores the early close time", () => {
  const r = fromFormEntries([{ start: "2026-12-30", end: "2026-12-31", untilFurtherNotice: true, openUntil: "12:30", message: "Closed for repairs" }]);
  assert.deepStrictEqual(r.closures, [{ start: "2026-12-30", message: "Closed for repairs" }]);
});
test("form: bad entries are skipped and counted", () => {
  const r = fromFormEntries([
    { start: "2026-12-4", message: "bad date" },
    { start: "2026-12-10", end: "2026-12-09", message: "ends before it starts" },
    { end: "2026-12-10", message: "no start" },
    { start: "2026-02-30", message: "not a real date" },
    { start: "2026-12-25", message: "fine" }
  ]);
  assert.strictEqual(r.closures.length, 1);
  assert.strictEqual(r.skipped, 4);
});
test("form: a file that is not a list counts as a problem", () => {
  assert.deepStrictEqual(fromFormEntries({ closures: [] }), { closures: [], skipped: 1 });
});
test("form: entries drive the banner and the notice end to end", () => {
  const file = [
    { start: "2026-12-24", end: "", untilFurtherNotice: false, openUntil: "12:30", message: "Half day for Christmas Eve" },
    { start: "2026-12-25", end: "", untilFurtherNotice: false, openUntil: "closed", message: "Closed for Christmas" }
  ];
  const d = withClosures(fromFormEntries(file).closures);
  assert.strictEqual(computeStatus(d, at("2026-12-24T15:00:00Z")).state, "open"); // Thu 10:00 AM
  assert.strictEqual(computeStatus(d, at("2026-12-24T18:30:00Z")).state, "closed"); // 1:30 PM
  assert.strictEqual(computeStatus(d, at("2026-12-25T15:00:00Z")).state, "closed");
  const u = upcomingClosures(d, at("2026-12-12T15:00:00Z"));
  assert.deepStrictEqual(u.map((x) => x.label), ["Thursday, December 24", "Friday, December 25"]);
  assert.strictEqual(u[0].message, "Closing early at 12:30 PM. Half day for Christmas Eve");
});
console.log(passed + " tests passed");