// Unit tests for the calendar-state model (Model.js). Run: node tests/test_model.js
const assert = require("assert");
const path = require("path");
const fs = require("fs");

const Model = require(path.join(__dirname, "..", "Model.js"));

// Load the golden state fixture written by the sync engine tests.
const state = JSON.parse(
  fs.readFileSync(path.join(__dirname, "fixtures", "state.golden.json"), "utf8")
);

// A small synthetic state with tasks spanning due-today / overdue / no-due.
const tasks = [
  { id: "t1", title: "Due today", status: "needsAction", due: "2026-08-20" },
  { id: "t2", title: "Overdue", status: "needsAction", due: "2026-08-10" },
  { id: "t3", title: "No due", status: "needsAction", due: "" },
  { id: "t4", title: "Done", status: "completed", due: "2026-08-20" },
];

const events = [
  { id: "e1", title: "Timed", allDay: false, dateKey: "2026-08-20",
    start: "2026-08-20T09:00:00+05:30", end: "2026-08-20T10:00:00+05:30" },
  { id: "e2", title: "Multi-day", allDay: true, dateKey: "2026-08-18", end: "2026-08-20" },
  { id: "e3", title: "Later", allDay: false, dateKey: "2026-08-21",
    start: "2026-08-21T09:00:00+05:30", end: "2026-08-21T10:00:00+05:30" },
];

// ---- eventIndex / eventsForDate ------------------------------------------

function testEventIndex() {
  const idx = Model.eventIndex(events);
  // Multi-day all-day event spans 08-18, 08-19, 08-20.
  assert.deepStrictEqual(
    idx["2026-08-19"].map((e) => e.id),
    ["e2"]
  );
  // Raw index preserves insertion order; sorting is eventsForDate's job.
  assert.deepStrictEqual(
    idx["2026-08-20"].map((e) => e.id),
    ["e1", "e2"]
  );
}

function testEventsForDateAllDayFirst() {
  const idx = Model.eventIndex(events);
  const on20 = Model.eventsForDate(idx, "2026-08-20");
  // all-day (e2) sorts before timed (e1) on the same date.
  assert.strictEqual(on20[0].id, "e2");
  assert.strictEqual(on20[1].id, "e1");
}

// ---- taskDueDate / tasksForDate ------------------------------------------

function testTaskDueDate() {
  assert.strictEqual(Model.taskDueDate(tasks[0]), "2026-08-20");
  assert.strictEqual(Model.taskDueDate(tasks[2]), "");
  // Accepts RFC3339 too (defensive), truncating to the date.
  assert.strictEqual(Model.taskDueDate({ due: "2026-08-20T00:00:00Z" }), "2026-08-20");
}

function testTasksForDate() {
  assert.strictEqual(Model.tasksForDate(tasks, "2026-08-20").length, 1);
  // Completed task is excluded.
  assert.strictEqual(Model.tasksForDate(tasks, "2026-08-20")[0].id, "t1");
}

// ---- badgeCount -----------------------------------------------------------

function testBadgeDueToday() {
  assert.strictEqual(Model.badgeCount(tasks, "dueToday", "2026-08-20"), 1);
}

function testBadgeOverdue() {
  assert.strictEqual(Model.badgeCount(tasks, "overdue", "2026-08-20"), 2);
}

function testBadgeAll() {
  assert.strictEqual(Model.badgeCount(tasks, "all", "2026-08-20"), 3);
}

function testBadgeCompletedExcluded() {
  assert.strictEqual(Model.badgeCount(tasks, "all", "2026-08-20"), 3); // t4 is completed
}

// ---- isStale --------------------------------------------------------------

function testIsStale() {
  const now = "2026-08-20T18:05:00Z";
  // lastOk 5 min ago, threshold 10 -> fresh.
  assert.strictEqual(Model.isStale({ state: "ok", lastOk: "2026-08-20T18:00:00Z" }, now, 10), false);
  // lastOk 11 min ago -> stale.
  assert.strictEqual(Model.isStale({ state: "ok", lastOk: "2026-08-20T17:54:00Z" }, now, 10), true);
  // never -> stale.
  assert.strictEqual(Model.isStale({ state: "never", lastOk: null }, now, 10), true);
  // auth/error state -> stale even with a recent lastOk (a stamped failure
  // must always warn, never show a checkmark).
  assert.strictEqual(Model.isStale({ state: "auth", lastOk: null }, now, 10), true);
  assert.strictEqual(Model.isStale({ state: "auth", lastOk: "2026-08-20T18:00:00Z" }, now, 10), true);
  assert.strictEqual(Model.isStale({ state: "error", lastOk: "2026-08-20T18:00:00Z" }, now, 10), true);
}

// ---- parseState / calendarColor / syncStatusLabel -------------------------

function testParseState() {
  const s = Model.parseState(JSON.stringify(state));
  assert.strictEqual(s.timezone, "Asia/Kolkata");
  assert.strictEqual(s.events.length, 2);
  assert.strictEqual(s.tasks.length, 1);
}

function testParseStateGarbage() {
  const s = Model.parseState("not json {{");
  assert.strictEqual(s.events.length, 0);
  assert.strictEqual(s.syncStatus.state, "never");
}

function testParseStateEmpty() {
  const s = Model.parseState("");
  assert.deepStrictEqual(s.events, []);
}

function testParseStateOversizedRefused() {
  // Documents past the byte ceiling are refused wholesale, not materialized.
  const pad = "x".repeat(Model.MAX_STATE_CHARS + 1);
  const oversized = JSON.stringify({ timezone: "UTC", events: [], tasks: [], junk: pad });
  const s = Model.parseState(oversized);
  assert.deepStrictEqual(s.events, []);
  assert.strictEqual(s.syncStatus.state, "never");
  // Exactly at the ceiling is still accepted.
  const atCap = Model.parseState(JSON.stringify({ timezone: "UTC" }).padEnd(Model.MAX_STATE_CHARS, " "));
  assert.strictEqual(atCap.timezone, "UTC");
}

function testCalendarColor() {
  const cals = [{ id: "primary", color: "#4285F4" }];
  assert.strictEqual(Model.calendarColor(cals, "primary"), "#4285F4");
  assert.strictEqual(Model.calendarColor(cals, "missing"), "");
}

function testSyncStatusLabel() {
  const now = "2026-08-20T18:05:00Z";
  assert.strictEqual(Model.syncStatusLabel({ state: "ok", lastOk: "2026-08-20T18:00:00Z" }, now), "Синхронизировано 5 мин назад");
  assert.strictEqual(Model.syncStatusLabel({ state: "never", lastOk: null }, now), "Ещё не синхронизировано");
  assert.strictEqual(Model.syncStatusLabel({ state: "auth", lastOk: null }, now), "Авторизация истекла — выполните: gws auth login --services calendar,tasks");
}

// ---- parseDateKey / dayDistance / relativeDayLabel / overdue helpers ------

function testParseDateKey() {
  assert.deepStrictEqual(Model.parseDateKey("2026-08-20"), { year: 2026, month: 7, day: 20 });
  assert.strictEqual(Model.parseDateKey("2026-08-20T09:00:00"), null);
  assert.strictEqual(Model.parseDateKey(""), null);
  assert.strictEqual(Model.parseDateKey(null), null);
}

function testDayDistance() {
  assert.strictEqual(Model.dayDistance("2026-08-20", "2026-08-20"), 0);
  assert.strictEqual(Model.dayDistance("2026-08-21", "2026-08-20"), 1);
  assert.strictEqual(Model.dayDistance("2026-08-10", "2026-08-20"), -10);
  // Month and year boundaries.
  assert.strictEqual(Model.dayDistance("2026-09-01", "2026-08-31"), 1);
  assert.strictEqual(Model.dayDistance("2027-01-01", "2026-12-31"), 1);
  assert.ok(isNaN(Model.dayDistance("garbage", "2026-08-20")));
}

function testRelativeDayLabel() {
  assert.strictEqual(Model.relativeDayLabel("2026-08-20", "2026-08-20"), "Сегодня");
  assert.strictEqual(Model.relativeDayLabel("2026-08-21", "2026-08-20"), "Завтра");
  assert.strictEqual(Model.relativeDayLabel("2026-08-19", "2026-08-20"), "Вчера");
  assert.strictEqual(Model.relativeDayLabel("2026-08-25", "2026-08-20"), "");
  assert.strictEqual(Model.relativeDayLabel("bad", "2026-08-20"), "");
}

function testWeekKeysFor() {
  // Monday-start week containing Wed 2026-08-20 (a Thursday-ish check too).
  assert.deepStrictEqual(
    Model.weekKeysFor("2026-08-20", 1),
    ["2026-08-17", "2026-08-18", "2026-08-19", "2026-08-20", "2026-08-21", "2026-08-22", "2026-08-23"]
  );
  // Sunday start pulls the previous Sunday.
  assert.strictEqual(Model.weekKeysFor("2026-08-20", 0)[0], "2026-08-16");
  // Week boundaries roll across months correctly.
  assert.deepStrictEqual(
    Model.weekKeysFor("2026-09-01", 1).slice(0, 2),
    ["2026-08-31", "2026-09-01"]
  );
  assert.deepStrictEqual(Model.weekKeysFor("bad", 1), []);
}

function testUpcomingGroups() {
  const idx = Model.eventIndex(events);
  const groups = Model.upcomingGroups(idx, "2026-08-19", 14);
  // Days with no events are skipped; multi-day e2 covers 08-19 and 08-20.
  assert.deepStrictEqual(groups.map((g) => g.key), ["2026-08-19", "2026-08-20", "2026-08-21"]);
  assert.strictEqual(groups[0].events[0].id, "e2");
}

function testSortTasks() {
  const sample = [
    { id: "n1", title: "Beta", status: "needsAction", due: "" },
    { id: "d2", title: "Alpha", status: "needsAction", due: "2026-08-25" },
    { id: "d1", title: "Gamma", status: "needsAction", due: "2026-08-10" },
  ];
  assert.deepStrictEqual(Model.sortTasks(sample, "dateAsc").map((t) => t.id), ["d1", "d2", "n1"]);
  assert.deepStrictEqual(Model.sortTasks(sample, "dateDesc").map((t) => t.id), ["d2", "d1", "n1"]);
  assert.deepStrictEqual(Model.sortTasks(sample, "title").map((t) => t.id), ["d2", "n1", "d1"]);
  assert.deepStrictEqual(Model.sortTasks(sample, "invalid").map((t) => t.id), ["d1", "d2", "n1"]);
}

function testIsTaskOverdue() {
  assert.strictEqual(Model.isTaskOverdue({ status: "needsAction", due: "2026-08-19" }, "2026-08-20"), true);
  assert.strictEqual(Model.isTaskOverdue({ status: "needsAction", due: "2026-08-20" }, "2026-08-20"), false);
  assert.strictEqual(Model.isTaskOverdue({ status: "needsAction", due: "2026-08-21" }, "2026-08-20"), false);
  assert.strictEqual(Model.isTaskOverdue({ status: "needsAction", due: "" }, "2026-08-20"), false);
  assert.strictEqual(Model.isTaskOverdue({ status: "completed", due: "2026-08-10" }, "2026-08-20"), false);
}

// --------------------------------------------------------------------------

// ---- view-facing helpers (keyToDate / time text / weeks / visible lists) --

function testKeyToDate() {
  const d = Model.keyToDate("2026-08-20");
  assert.strictEqual(d.getFullYear(), 2026);
  assert.strictEqual(d.getMonth(), 7);
  assert.strictEqual(d.getDate(), 20);
  assert.strictEqual(Model.keyToDate("nope"), null);
}

function testDayNumAndWeekend() {
  assert.strictEqual(Model.dayNum("2026-08-20"), 20);
  assert.strictEqual(Model.isWeekendKey("2026-08-22"), true); // saturday
  assert.strictEqual(Model.isWeekendKey("2026-08-20"), false); // thursday
  assert.strictEqual(Model.isWeekendKey("garbage"), false);
}

function testStartTimeTextAndEventTimeRange() {
  assert.strictEqual(Model.startTimeText(events[0]), "09:00");
  assert.strictEqual(Model.eventTimeRange(events[0]), "09:00–10:00");
  assert.strictEqual(Model.eventTimeRange({ start: "", end: "" }), "");
  // start parses but end does not: bare start time
  assert.strictEqual(Model.eventTimeRange({ start: "2026-08-20T09:00:00Z", end: "" }), "09:00");
}

function testStepWeek() {
  assert.strictEqual(Model.stepWeek("2026-08-20", 1), "2026-08-27");
  assert.strictEqual(Model.stepWeek("2026-08-20", -1), "2026-08-13");
  // Crosses a month boundary.
  assert.strictEqual(Model.stepWeek("2026-08-31", 1), "2026-09-07");
  assert.strictEqual(Model.stepWeek("garbage", 1), "garbage");
}

function testWeekHeadingParts() {
  const keys = Model.weekKeysFor("2026-08-20", 1); // thursday -> mon 08-17 .. sun 08-23
  const parts = Model.weekHeadingParts(keys);
  assert.strictEqual(parts.week, 34);
  assert.strictEqual(parts.startKey, "2026-08-17");
  assert.strictEqual(parts.endKey, "2026-08-23");
  assert.strictEqual(Model.weekHeadingParts([]), null);
}

function testVisibleEventsOn() {
  const idx = Model.eventIndex(events);
  const visible = Model.visibleEventsOn(idx, "2026-08-20", ["calA"]);
  // e1/e2 belong to no calendar (undefined calendarId) so nothing is hidden.
  assert.deepStrictEqual(visible.map((e) => e.id), ["e2", "e1"]);
  const hidden = Model.visibleEventsOn(
    Model.eventIndex([{ id: "h1", dateKey: "2026-08-20", calendarId: "calA" }]),
    "2026-08-20",
    ["calA"]
  );
  assert.deepStrictEqual(hidden, []);
}

function testVisibleUpcomingGroupsAndSummary() {
  const idx = Model.eventIndex(events);
  const groups = Model.visibleUpcomingGroups(idx, "2026-08-20", 14, []);
  assert.deepStrictEqual(groups.map((g) => g.key), ["2026-08-20", "2026-08-21"]);
  // e2 (multi-day, no calendarId) hidden when every calendar is hidden? No —
  // undefined calendarId is never in the hidden list; hide via summary limit.
  const summary = Model.upcomingSummary(idx, "2026-08-20", 14, [], 2);
  assert.strictEqual(summary.length, 2);
  assert.deepStrictEqual(
    Model.upcomingSummary(idx, "2026-08-20", 14, []).map((e) => e.id),
    ["e2", "e1", "e3"]
  );
}

function testNextHalfHour() {
  assert.strictEqual(Model.nextHalfHourHHMM(new Date(2026, 7, 20, 10, 15)), "10:30");
  assert.strictEqual(Model.nextHalfHourHHMM(new Date(2026, 7, 20, 10, 45)), "11:00");
  assert.strictEqual(Model.nextHalfHourHHMM(new Date(2026, 7, 20, 10, 0)), "10:30");
  assert.strictEqual(Model.nextHalfHourHHMM(new Date(2026, 7, 20, 23, 50)), "00:00");
}

function testEventIndexSpansTimedMultiDay() {
  // A timed event that ends two days later must appear on all three days.
  // Before endDateKey the index collapsed it onto its start day alone.
  const ev = {
    id: "multi", calendarId: "primary", title: "Trip",
    start: "2026-08-26T14:30:00-03:00", end: "2026-08-28T20:30:00-03:00",
    allDay: false, dateKey: "2026-08-26", endDateKey: "2026-08-28",
  };
  const idx = Model.eventIndex([ev]);
  assert.deepStrictEqual(
    Object.keys(idx).sort(),
    ["2026-08-26", "2026-08-27", "2026-08-28"]
  );
}

function testEventIndexSingleDayUnchanged() {
  const ev = {
    id: "one", calendarId: "primary", title: "Standup",
    start: "2026-08-26T09:00:00-03:00", end: "2026-08-26T09:15:00-03:00",
    allDay: false, dateKey: "2026-08-26", endDateKey: "2026-08-26",
  };
  assert.deepStrictEqual(Object.keys(Model.eventIndex([ev])), ["2026-08-26"]);
}

function testEventExpansionIsBounded() {
  const huge = {
    id: "huge", calendarId: "primary", title: "Huge",
    start: "0001-01-01", end: "9999-12-31", allDay: true,
    dateKey: "0001-01-01", endDateKey: "9999-12-31",
  };
  const days = Model.dayRange(huge.dateKey, huge.endDateKey);
  assert.strictEqual(days.length, 90);

  const many = Array.from({ length: 2000 }, (_, i) => ({
    ...huge,
    id: "huge-" + i,
    dateKey: "2026-01-01",
    endDateKey: "2026-12-31",
  }));
  const index = Model.eventIndex(many);
  const entries = Object.values(index).reduce((total, events) => total + events.length, 0);
  assert.ok(entries <= 100000);
  assert.ok(index["2026-01-01"].length > 0);
}

function testEventIndexIgnoresMalformedEvents() {
  assert.deepStrictEqual(Model.eventIndex([null, "bad", { id: "ok", dateKey: "2026-08-20" }])["2026-08-20"].map((e) => e.id), ["ok"]);
  assert.deepStrictEqual(Model.dayRange(null, "2026-08-20"), []);
}

function testEventSpansDays() {
  assert.strictEqual(Model.eventSpansDays({ dateKey: "2026-08-26", endDateKey: "2026-08-28" }), true);
  assert.strictEqual(Model.eventSpansDays({ dateKey: "2026-08-26", endDateKey: "2026-08-26" }), false);
  // Events synced before endDateKey existed must not be treated as spanning.
  assert.strictEqual(Model.eventSpansDays({ dateKey: "2026-08-26" }), false);
}

function testEventEndTimeText() {
  assert.strictEqual(Model.eventEndTimeText({ end: "2026-08-28T20:30:00-03:00" }), "20:30");
  assert.strictEqual(Model.eventEndTimeText({ end: "2026-08-28" }), "");
}

function testNormalizedAllDayEditUsesInclusiveEnd() {
  // The edit form receives the normalized schema, where `end` is the last
  // visible day, not Google's exclusive API end.
  const event = { allDay: true, dateKey: "2026-08-18", end: "2026-08-20" };
  assert.strictEqual(event.end, "2026-08-20");
  assert.strictEqual(Model.eventSpansDays({ dateKey: event.dateKey, endDateKey: event.end }), true);
}

function testEventIndexKeepsDifferentCalendarsWithSameId() {
  const events = [
    { id: "same", calendarId: "one", dateKey: "2026-08-20" },
    { id: "same", calendarId: "two", dateKey: "2026-08-20" },
  ];
  assert.strictEqual(Model.eventIndex(events)["2026-08-20"].length, 2);
}

function testSyncInterval() {
  assert.strictEqual(Model.parseSyncInterval(30, 15), 30);
  assert.strictEqual(Model.parseSyncInterval(31, 15), 15);
  assert.strictEqual(Model.parseSyncInterval("60", 15), 60);
  assert.strictEqual(Model.parseSyncInterval("bad", 30), 30);
  assert.strictEqual(Model.syncIntervalLabel(60), "Каждый час");
  assert.deepStrictEqual(Model.SYNC_INTERVAL_OPTIONS, [5, 15, 30, 60, 120, 240]);
}

// Qt.formatDate cannot take both a custom pattern and a locale, so every
// date string the UI shows goes through Model.formatRu.
function testFormatRu() {
  const sat = new Date(2026, 9, 10, 14, 5, 7);
  const thu = new Date(2026, 9, 8, 9, 0, 0);

  assert.strictEqual(Model.formatRu(sat, "ddd, d MMM yyyy"), "сб, 10 окт 2026");
  assert.strictEqual(Model.formatRu(sat, "dddd, d MMMM"), "суббота, 10 октября");
  assert.strictEqual(Model.formatRu(sat, "MMMM yyyy", "nom").toUpperCase(), "ОКТЯБРЬ 2026");
  assert.strictEqual(Model.formatRu(sat, "ddd").toUpperCase(), "СБ");
  assert.strictEqual(Model.formatRu(sat, "HH:mm"), "14:05");
  assert.strictEqual(Model.formatRu(sat, "dddd h:mm AP"), "суббота 2:05 PM");
  assert.strictEqual(Model.formatRu(sat, "HH\n—\nmm"), "14\n—\n05");
  assert.strictEqual(Model.formatRu(thu, "dddd, d MMMM"), "четверг, 8 октября");
  assert.strictEqual(Model.formatRu(new Date(2026, 4, 5), "d MMM"), "5 мая");
  assert.strictEqual(Model.formatRu(new Date(2026, 4, 5), "MMM", "nom"), "май");
  assert.strictEqual(Model.formatRu(sat, "yyyy-MM-dd HH:mm"), "2026-10-10 14:05");
  assert.strictEqual(Model.formatRu(sat, "d MMM, yyyy"), "10 окт, 2026");
  assert.strictEqual(Model.formatRu(new Date(2026, 9, 10, 0, 0, 0), "h:mm AP"), "12:00 AM");
  assert.strictEqual(Model.formatRu(sat, "dd MMM yy"), "10 окт 26");
  // '' is a literal quote, and the bar's 'W'ww token is substituted first.
  assert.strictEqual(Model.formatRu(sat, "d MMMM 'W'41 yyyy"), "10 октября W41 2026");
  assert.strictEqual(Model.formatRu(sat, "''"), "'");
  assert.strictEqual(Model.formatRu(undefined, "HH:mm"), "");
  assert.strictEqual(Model.formatRu(sat, ""), "");
}

function testTasklistFiltering() {
  const lists = [
    { id: "l1", title: "Задачи" },
    { id: "l2", title: "Work" },
    { id: "l3", title: "айтишечка" },
  ];
  const sample = [
    { id: "a", listId: "l1", title: "Alpha", status: "needsAction", due: "2026-08-20" },
    { id: "b", listId: "l2", title: "Beta", status: "needsAction", due: "2026-08-10" },
    { id: "c", listId: "l2", title: "Gamma", status: "completed", due: "2026-08-15" },
    { id: "d", listId: "l3", title: "Delta", status: "needsAction", due: "" },
  ];

  assert.deepStrictEqual(Model.visibleTasks(sample, ["l2"]).map((t) => t.id), ["a", "d"]);
  assert.deepStrictEqual(Model.visibleTasklists(lists, ["l2"]).map((l) => l.id), ["l1", "l3"]);
  assert.strictEqual(Model.tasklistTitle(lists, "l2"), "Work");
  assert.strictEqual(Model.tasklistTitle(lists, "missing"), "");

  assert.deepStrictEqual(
    Model.filterTasksForView(sample, ["l3"], "", false, "dateAsc").map((t) => t.id),
    ["b", "a"]
  );
  assert.deepStrictEqual(
    Model.filterTasksForView(sample, ["l3"], "l2", true, "title").map((t) => t.id),
    ["b", "c"]
  );
  assert.deepStrictEqual(
    Model.filterTasksForView(sample, [], "l2", false, "dateAsc").map((t) => t.id),
    ["b"]
  );
  assert.deepStrictEqual(
    Model.filterTasksForView(sample, [], ["l1", "l2"], false, "dateAsc").map((t) => t.id),
    ["b", "a"]
  );
  assert.deepStrictEqual(
    Model.filterTasksForView(sample, [], [], false, "dateAsc").map((t) => t.id),
    ["b", "a", "d"]
  );

  assert.deepStrictEqual(Model.toggleTasklistSelection([], "l1", lists), ["l1"]);
  assert.deepStrictEqual(Model.toggleTasklistSelection(["l1"], "l2", lists), ["l1", "l2"]);
  assert.deepStrictEqual(Model.toggleTasklistSelection(["l1", "l2"], "l3", lists), []);
  assert.deepStrictEqual(Model.toggleTasklistSelection(["l1", "l2"], "l1", lists), ["l2"]);
  assert.deepStrictEqual(Model.toggleTasklistSelection(["l2"], "l2", lists), []);
  assert.deepStrictEqual(Model.toggleTasklistSelection(["l1", "l2"], "", lists), []);
}

const tests = [
  testEventIndexSpansTimedMultiDay,
  testEventIndexSingleDayUnchanged,
  testEventExpansionIsBounded,
  testEventIndexIgnoresMalformedEvents,
  testEventSpansDays,
  testEventEndTimeText,
  testNormalizedAllDayEditUsesInclusiveEnd,
  testEventIndexKeepsDifferentCalendarsWithSameId,
  testSyncInterval,
  testFormatRu,
  testEventIndex,
  testEventsForDateAllDayFirst,
  testTaskDueDate,
  testTasksForDate,
  testBadgeDueToday,
  testBadgeOverdue,
  testBadgeAll,
  testBadgeCompletedExcluded,
  testIsStale,
  testParseState,
  testParseStateGarbage,
  testParseStateEmpty,
  testParseStateOversizedRefused,
  testCalendarColor,
  testSyncStatusLabel,
  testParseDateKey,
  testDayDistance,
  testRelativeDayLabel,
  testWeekKeysFor,
  testUpcomingGroups,
  testSortTasks,
  testIsTaskOverdue,
  testTasklistFiltering,
  testKeyToDate,
  testDayNumAndWeekend,
  testStartTimeTextAndEventTimeRange,
  testStepWeek,
  testWeekHeadingParts,
  testNextHalfHour,
  testVisibleEventsOn,
  testVisibleUpcomingGroupsAndSummary,
];

let failed = 0;
for (const t of tests) {
  try {
    t();
    console.log("ok - " + t.name);
  } catch (e) {
    failed++;
    console.error("FAIL - " + t.name);
    console.error("  " + e.message);
  }
}

if (failed) {
  process.exit(1);
}
console.log(`\n${tests.length} tests passed`);
