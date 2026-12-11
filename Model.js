// Pure date and format math for the clock widget and its calendar panel.
// Everything here is locale- and Qt-free so it can be unit tested under node
// (tests/test_model.js); date and time strings the UI shows are rendered by
// formatRu() below, against Russian names, because Qt.formatDate cannot take
// both a custom pattern and a locale.

var MS_PER_DAY = 86400000

// Weekday indices match both JS Date.getDay() and QML's Locale.Sunday…
// Locale.Saturday, so a locale's firstDayOfWeek can be passed straight in.
var WEEKDAY_NAMES = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]

// ---- Bar label formats. Right-clicking the clock walks these in order and
//      writes the result back to shell.json, so the label the bar shows and
//      the format the config stores are always the same thing.
//
// The locale-shaped time presets are each followed by their 12-hour twin, so
// the walk from a 24-hour label to the same label in AM/PM is a single right
// click rather than a lap of the ring. The ISO preset is deliberately left
// without one: ISO 8601 writes time on a 24-hour clock, so an AM/PM variant
// would contradict the only thing that format is for.
var CLOCK_FORMATS = [
  "dddd HH:mm",
  "dddd h:mm AP",
  "dddd HH:mm:ss",
  "dddd h:mm:ss AP",
  "HH:mm",
  "h:mm AP",
  "ddd d MMM HH:mm",
  "ddd d MMM h:mm AP",
  "d MMMM 'W'ww yyyy",
  "yyyy-MM-dd HH:mm"
]

// Vertical bars have room for a few stacked lines and nothing else, so the
// ring stays short. AM/PM costs a fourth line, which is why only the plain
// time carries it here.
var VERTICAL_CLOCK_FORMATS = [
  "HH\n—\nmm",
  "h\n—\nmm\nAP",
  "dd\nMMM\n'W'ww\n''yy",
  "HH\nmm"
]

// Whether a format prints seconds, so the widget can tick once a second only
// for the formats that show them. Quoted literals go first: the s in a 'Sat'
// is text rather than a token, and an opening quote with no closing one runs
// to the end of the format the way Qt reads it.
function clockNeedsSeconds(format) {
  var text = String(format === undefined || format === null ? "" : format)
  return /s/.test(text.replace(/'[^']*'?/g, ""))
}

function clockFormats(vertical) {
  return vertical ? VERTICAL_CLOCK_FORMATS.slice() : CLOCK_FORMATS.slice()
}

// The presets in a fixed order, plus the configured alternate and current
// format when they are something else. The order must not depend on which
// entry is current: cycling writes the result back to shell.json, and a ring
// that reshuffled itself around the current value would bounce between two
// entries instead of walking.
function clockFormatRing(configured, configuredAlt, presets) {
  var ring = []
  var candidates = (presets || []).concat([configuredAlt, configured])
  for (var i = 0; i < candidates.length; i++) {
    var format = String(candidates[i] === undefined || candidates[i] === null ? "" : candidates[i])
    if (format === "" || ring.indexOf(format) !== -1) continue
    ring.push(format)
  }
  return ring.length > 0 ? ring : ["HH:mm"]
}

// Next entry after `current`. An unknown current format (a hand-written one
// that is not in the ring) starts the walk at the top.
function nextClockFormat(ring, current) {
  if (!ring || ring.length === 0) return ""
  var index = ring.indexOf(String(current === undefined || current === null ? "" : current))
  return ring[(index + 1) % ring.length]
}

// Two-digit ISO week, substituted into a format's 'ww' token before Qt
// formats it -- Qt has no ISO week specifier of its own.
function isoWeekLiteral(year, month, day) {
  return pad2(isoWeek(year, month, day))
}

function pad2(value) {
  var n = Number(value)
  return (n < 10 ? "0" : "") + n
}

// Stable "yyyy-MM-dd" identity for a day, so a grid cell can be compared
// against today without dragging Date objects through bindings.
function dateKey(year, month, day) {
  return year + "-" + pad2(Number(month) + 1) + "-" + pad2(day)
}

function keyForDate(date) {
  return dateKey(date.getFullYear(), date.getMonth(), date.getDate())
}

// Key for an ISO "YYYY-MM-DD" string, so event records from fetch_events.py
// can be bucketed without reconstructing Date objects.
function keyForIso(iso) {
  var text = String(iso || "")
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  if (!m) return text
  return dateKey(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10))
}

// Every ISO date between two inclusive ISO dates, used to mark multi-day
// events across the grid.
function dayRange(startIso, endIso) {
  var out = []
  if (typeof startIso !== "string" || typeof endIso !== "string") return out
  var start = new Date(Date.UTC(
    parseInt(startIso.slice(0, 4), 10),
    parseInt(startIso.slice(5, 7), 10) - 1,
    parseInt(startIso.slice(8, 10), 10)
  ))
  var end = new Date(Date.UTC(
    parseInt(endIso.slice(0, 4), 10),
    parseInt(endIso.slice(5, 7), 10) - 1,
    parseInt(endIso.slice(8, 10), 10)
  ))
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) return [startIso]
  var maxDays = 90
  while (start <= end && out.length < maxDays) {
    out.push(dateKey(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()))
    start.setUTCDate(start.getUTCDate() + 1)
  }
  return out
}

function coerceWeekStart(value) {
  if (value === undefined || value === null) return null
  if (typeof value === "number")
    return isFinite(value) ? ((Math.round(value) % 7) + 7) % 7 : null

  var text = String(value).replace(/^\s+|\s+$/g, "").toLowerCase()
  if (text === "") return null

  for (var i = 0; i < WEEKDAY_NAMES.length; i++)
    if (WEEKDAY_NAMES[i] === text || WEEKDAY_NAMES[i].substr(0, 3) === text) return i

  var parsed = parseInt(text, 10)
  return isFinite(parsed) ? ((parsed % 7) + 7) % 7 : null
}

// Configured week start, falling back to the locale's own first day when
// the setting is missing or nonsense.
function normalizedWeekStart(value, fallback) {
  var configured = coerceWeekStart(value)
  if (configured !== null) return configured
  var fallbackStart = coerceWeekStart(fallback)
  return fallbackStart === null ? 1 : fallbackStart
}

function weekStartSettingName(index) {
  return WEEKDAY_NAMES[normalizedWeekStart(index, 1)]
}

// The toggle flips between the two conventions people actually switch
// between. A calendar configured to any other start (Saturday, say) is
// shown as-is and lands on Monday the first time it is toggled.
function toggledWeekStart(index) {
  return normalizedWeekStart(index, 1) === 1 ? 0 : 1
}

function weekdayOrder(weekStart) {
  var start = normalizedWeekStart(weekStart, 1)
  var out = []
  for (var i = 0; i < 7; i++) out.push((start + i) % 7)
  return out
}

// ISO-8601 week number: the week owning the Thursday of that date's
// Monday-based week. Mirrors the clock widget's 'ww' format token.
function isoWeek(year, month, day) {
  var date = new Date(Date.UTC(year, month, day))
  var weekday = date.getUTCDay() || 7
  date.setUTCDate(date.getUTCDate() + 4 - weekday)
  var yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1))
  return Math.ceil(((date.getTime() - yearStart.getTime()) / MS_PER_DAY + 1) / 7)
}

function dayOfYear(year, month, day) {
  return Math.round((Date.UTC(year, month, day) - Date.UTC(year, 0, 1)) / MS_PER_DAY) + 1
}

function daysInYear(year) {
  return dayOfYear(year, 11, 31)
}

// Share of the year already behind you: whole days completed over days in
// the year, so January 1 reads 0% and December 31 reads 100%.
function yearProgress(year, month, day) {
  var total = daysInYear(year)
  if (total <= 0) return 0
  return Math.max(0, Math.min(1, (dayOfYear(year, month, day) - 1) / total))
}

function yearProgressPercent(year, month, day) {
  return Math.round(yearProgress(year, month, day) * 100)
}

// Memento mori. The default span is a round number rather than anything from
// an actuarial table: the point of the bar is the reminder, not the
// arithmetic, and whoever wants a different number can say so.
var DEFAULT_LIFE_EXPECTANCY = 90

// A birth year rather than an age, so the bar keeps counting on its own
// instead of going stale the moment it is entered. 0 means "not set", which
// is also what a blank, malformed, future, or implausibly distant year means.
function parseBirthYear(value, currentYear) {
  var now = Math.round(Number(currentYear))
  if (!isFinite(now)) return 0
  var text = String(value === undefined || value === null ? "" : value).replace(/^\s+|\s+$/g, "")
  if (!/^\d{4}$/.test(text)) return 0
  var year = parseInt(text, 10)
  if (!isFinite(year) || year > now || year < now - 120) return 0
  return year
}

// Whole years, the way people say their age: born in 1979 makes you 47 for
// all of 2026, whichever side of your birthday today falls.
function ageFromBirthYear(birthYear, currentYear) {
  var born = parseBirthYear(birthYear, currentYear)
  if (born <= 0) return 0
  return Math.round(Number(currentYear)) - born
}

// 0 means "not set", which is also what a blank, negative, fractional, or
// absurd entry means — the life bar simply stays hidden.
function parseAge(value) {
  var text = String(value === undefined || value === null ? "" : value).replace(/^\s+|\s+$/g, "")
  if (!/^\d+$/.test(text)) return 0
  var years = parseInt(text, 10)
  if (!isFinite(years) || years <= 0 || years > 120) return 0
  return years
}

// Unset or nonsense falls back to the default rather than to zero, so the
// bar always has something to measure against.
function parseLifeExpectancy(value) {
  var text = String(value === undefined || value === null ? "" : value).replace(/^\s+|\s+$/g, "")
  if (!/^\d+$/.test(text)) return DEFAULT_LIFE_EXPECTANCY
  var years = parseInt(text, 10)
  if (!isFinite(years) || years <= 0 || years > 150) return DEFAULT_LIFE_EXPECTANCY
  return years
}

function lifeProgress(age, expectancy) {
  var years = parseAge(age)
  var span = parseLifeExpectancy(expectancy)
  if (years <= 0 || span <= 0) return 0
  return Math.max(0, Math.min(1, years / span))
}

function lifeProgressPercent(age, expectancy) {
  return Math.round(lifeProgress(age, expectancy) * 100)
}

// Always six rows of seven days. A fixed grid keeps the popup exactly the
// same height in every month, so stepping through the year never makes the
// panel jump under the pointer.
function monthGrid(year, month, weekStart, todayKey) {
  var start = normalizedWeekStart(weekStart, 1)
  var leading = (new Date(year, month, 1).getDay() - start + 7) % 7
  var cursor = new Date(year, month, 1 - leading)
  var today = String(todayKey || "")
  var weeks = []

  for (var w = 0; w < 6; w++) {
    var days = []
    var thursday = null
    for (var d = 0; d < 7; d++) {
      var cellYear = cursor.getFullYear()
      var cellMonth = cursor.getMonth()
      var cellDay = cursor.getDate()
      var weekday = cursor.getDay()
      var key = dateKey(cellYear, cellMonth, cellDay)
      if (weekday === 4) thursday = { year: cellYear, month: cellMonth, day: cellDay }
      days.push({
        key: key,
        year: cellYear,
        month: cellMonth,
        day: cellDay,
        weekday: weekday,
        inMonth: cellMonth === month && cellYear === year,
        weekend: weekday === 0 || weekday === 6,
        today: key === today
      })
      cursor.setDate(cursor.getDate() + 1)
    }
    // Number every row by the ISO week owning its Thursday. That is the
    // definition itself for Monday-start weeks, and the only answer that
    // stays stable for the other starts, where a row straddles two ISO
    // weeks but shares all of Monday through Thursday with one of them.
    var anchor = thursday || days[0]
    weeks.push({
      week: isoWeek(anchor.year, anchor.month, anchor.day),
      days: days
    })
  }
  return weeks
}

function stepMonth(year, month, delta) {
  var target = new Date(year, Number(month) + Number(delta), 1)
  return { year: target.getFullYear(), month: target.getMonth() }
}

// ---- Calendar state model (provider-independent). These functions read the
//      normalized v1 state document produced by sync/sync.py and answer the
//      questions the QML asks. They never touch gws, Google, or the
//      filesystem — pure functions only, so they are unit-testable under node.

// Index the state's events into { dateKey: [event, ...] }, expanding all-day
// and multi-day events across every day they span. dateKey is already local.
function eventIndex(events) {
  var index = Object.create(null)
  var totalEntries = 0
  var maxEntries = 100000
  var list = events || []
  for (var i = 0; i < list.length; i++) {
    var ev = list[i]
    if (!ev || typeof ev !== "object") continue
    // Timed events span days exactly as all-day ones do; collapsing them to
    // the start day was why a two-day meeting only ever showed on day one.
    var days = dayRange(ev.dateKey, ev.endDateKey || (ev.allDay ? ev.end : ev.dateKey))
    var daysToIndex = days
    if (totalEntries + days.length > maxEntries)
      daysToIndex = days.length > 0 ? [days[0]] : []
    for (var d = 0; d < daysToIndex.length && totalEntries < maxEntries; d++) {
      var key = daysToIndex[d]
      if (!key) continue
      if (!index[key]) index[key] = []
      index[key].push(ev)
      totalEntries++
    }
  }
  return index
}

// Events on a given day, sorted by start time (all-day first).
function eventsForDate(index, dateKey) {
  var list = (index && index[dateKey]) || []
  return list.slice().sort(compareEvents)
}

function compareEvents(a, b) {
  var da = (a.dateKey || "").localeCompare(b.dateKey || "")
  if (da !== 0) return da
  if (a.allDay && !b.allDay) return -1
  if (!a.allDay && b.allDay) return 1
  return (a.start || "").localeCompare(b.start || "")
}

// Task's due date (already normalized to YYYY-MM-DD by the sync engine), or
// "" when the task has no due date.
function taskDueDate(task) {
  var due = (task && task.due) || ""
  if (typeof due !== "string") return ""
  var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(due)
  return m ? due.slice(0, 10) : ""
}

// Incomplete tasks due on a given day.
function tasksForDate(tasks, dateKey) {
  var out = []
  var list = tasks || []
  for (var i = 0; i < list.length; i++) {
    var t = list[i]
    if (t.status === "completed") continue
    if (taskDueDate(t) === dateKey) out.push(t)
  }
  return out
}

var TASK_SORT_OPTIONS = ["dateAsc", "dateDesc", "title"]

function parseTaskSort(value) {
  var s = String(value || "")
  return TASK_SORT_OPTIONS.indexOf(s) !== -1 ? s : "dateAsc"
}

function isTaskOverdue(task, todayKey) {
  if (!task || task.status === "completed" || !todayKey) return false
  var due = taskDueDate(task)
  return due !== "" && due < todayKey
}

function sortTasks(tasks, mode) {
  var sortMode = parseTaskSort(mode)
  return (tasks || []).slice().sort(function(a, b) {
    var ta = String((a && a.title) || "").toLowerCase()
    var tb = String((b && b.title) || "").toLowerCase()
    var da = taskDueDate(a)
    var db = taskDueDate(b)
    if (sortMode === "title") {
      var cmp = ta.localeCompare(tb)
      if (cmp !== 0) return cmp
      return (da || "9999-99-99").localeCompare(db || "9999-99-99")
    }
    if (da === "" && db !== "") return 1
    if (da !== "" && db === "") return -1
    if (da !== db) return sortMode === "dateDesc" ? db.localeCompare(da) : da.localeCompare(db)
    return ta.localeCompare(tb)
  })
}

function visibleTasks(tasks, hiddenTasklists) {
  var hidden = hiddenTasklists || []
  var list = tasks || []
  if (hidden.length === 0) return list.slice()
  return list.filter(function(t) {
    var listId = t && t.listId
    return !listId || hidden.indexOf(listId) === -1
  })
}

function visibleTasklists(tasklists, hiddenTasklists) {
  var hidden = hiddenTasklists || []
  var list = tasklists || []
  if (hidden.length === 0) return list.slice()
  return list.filter(function(tl) {
    return tl && hidden.indexOf(tl.id) === -1
  })
}

function tasklistTitle(tasklists, listId) {
  var list = tasklists || []
  for (var i = 0; i < list.length; i++)
    if (list[i] && list[i].id === listId) return String(list[i].title || "")
  return ""
}

function _normalizeSelectedListIds(selectedListIds) {
  var out = []
  var raw = Array.isArray(selectedListIds) ? selectedListIds : (selectedListIds ? [selectedListIds] : [])
  for (var i = 0; i < raw.length; i++) {
    var s = String(raw[i] || "")
    if (s !== "" && out.indexOf(s) === -1) out.push(s)
  }
  return out
}

function toggleTasklistSelection(selectedListIds, toggledId, visibleLists) {
  var id = String(toggledId || "")
  if (id === "") return []
  var visible = visibleLists || []
  var valid = Object.create(null)
  for (var i = 0; i < visible.length; i++) {
    if (visible[i] && visible[i].id) valid[String(visible[i].id)] = true
  }
  var cur = _normalizeSelectedListIds(selectedListIds).filter(function(item) {
    return visible.length === 0 || !!valid[item]
  })
  var idx = cur.indexOf(id)
  if (idx !== -1) cur.splice(idx, 1)
  else if (visible.length === 0 || valid[id]) cur.push(id)
  if (cur.length === 0 || (visible.length > 0 && cur.length >= visible.length)) return []
  return cur
}

function filterTasksForView(tasks, hiddenTasklists, selectedListIds, showCompleted, sortMode) {
  var visible = visibleTasks(tasks, hiddenTasklists)
  var selected = _normalizeSelectedListIds(selectedListIds)
  var out = []
  for (var i = 0; i < visible.length; i++) {
    var t = visible[i]
    if (!t) continue
    if (selected.length > 0 && selected.indexOf(t.listId) === -1) continue
    if (!showCompleted && t.status === "completed") continue
    out.push(t)
  }
  return sortTasks(out, sortMode)
}

// Count of incomplete tasks matching `mode`, relative to todayKey.
//   "dueToday" — due exactly today (default)
//   "overdue"  — due today or earlier
//   "all"      — every incomplete task, regardless of due date
function badgeCount(tasks, mode, todayKey) {
  var m = mode || "dueToday"
  var count = 0
  var list = tasks || []
  for (var i = 0; i < list.length; i++) {
    var t = list[i]
    if (t.status === "completed") continue
    var due = taskDueDate(t)
    if (m === "all") {
      count++
    } else if (m === "overdue") {
      if (due !== "" && due <= todayKey) count++
    } else { // dueToday
      if (due === todayKey) count++
    }
  }
  return count
}

// Stale if the last successful sync is older than `thresholdMin` minutes —
// or if the latest attempt failed at all, so a stamped auth/error status
// always warns even when the last success was recent.
function isStale(syncStatus, now, thresholdMin) {
  if (!syncStatus || syncStatus.state === "never") return true
  if (syncStatus.state === "auth" || syncStatus.state === "error") return true
  var last = syncStatus.lastOk
  if (!last) return syncStatus.state !== "ok"
  var ref = typeof now === "string" ? Date.parse(now) : now.getTime()
  var t = Date.parse(last)
  if (isNaN(ref) || isNaN(t)) return true
  return (ref - t) / 60000 > thresholdMin
}

// Parse the raw text of state.json into a safe state object. Never throws;
// missing/garbage input yields empty arrays and a "never" sync status.
// Documents past MAX_STATE_CHARS are refused outright rather than parsed:
// the sync writer guarantees state.json stays under this ceiling, so a larger
// file is foreign or corrupt, and materializing it wholesale (what FileView
// hands us) is exactly what the cap exists to prevent. UTF-8 uses at least
// one byte per character, so anything the writer emits under its byte
// ceiling also passes this character ceiling; must stay in sync with
// MAX_STATE_BYTES in sync/sync.py.
var MAX_STATE_CHARS = 4 * 1024 * 1024

function parseState(text) {
  var raw = String(text || "")
  if (raw.length > MAX_STATE_CHARS) raw = ""
  var s = null
  try { s = JSON.parse(raw) } catch (e) { s = null }
  if (!s || typeof s !== "object") s = {}
  var ss = s.syncStatus
  return {
    timezone: s.timezone || "",
    calendars: Array.isArray(s.calendars) ? s.calendars : [],
    events: Array.isArray(s.events) ? s.events : [],
    tasklists: Array.isArray(s.tasklists) ? s.tasklists : [],
    tasks: Array.isArray(s.tasks) ? s.tasks : [],
    syncStatus: (ss && typeof ss === "object")
      ? ss
      : { state: "never", message: "", lastOk: null }
  }
}

// Calendar color hex for a calendarId, or "" when unknown.
function calendarColor(calendars, calendarId) {
  var list = calendars || []
  for (var i = 0; i < list.length; i++)
    if (list[i].id === calendarId) return list[i].color || ""
  return ""
}

// A short, human "synced Nm ago" / "auth needed" / "never synced" label.
function syncStatusLabel(syncStatus, now) {
  if (!syncStatus || syncStatus.state === "never") return "Ещё не синхронизировано"
  if (syncStatus.state === "auth") return "Авторизация истекла — выполните: gws auth login --services calendar,tasks"
  if (syncStatus.state === "error") return syncStatus.message || "Ошибка синхронизации"
  var last = syncStatus.lastOk
  if (!last) return "Синхронизировано"
  var ref = typeof now === "string" ? Date.parse(now) : now.getTime()
  var t = Date.parse(last)
  if (isNaN(ref) || isNaN(t)) return "Синхронизировано"
  var mins = Math.max(0, Math.round((ref - t) / 60000))
  if (mins < 1) return "Синхронизировано только что"
  if (mins < 60) return "Синхронизировано " + mins + " мин назад"
  var hours = Math.round(mins / 60)
  if (hours < 24) return "Синхронизировано " + hours + " ч назад"
  return "Синхронизировано " + Math.round(hours / 24) + " дн назад"
}

// ---- Additional helpers for week/upcoming/task grouping (pill views) ----

function parseDateKey(key) {
  var text = String(key === undefined || key === null ? "" : key)
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  if (!m) return null
  return { year: parseInt(m[1], 10), month: parseInt(m[2], 10) - 1, day: parseInt(m[3], 10) }
}

function dayDistance(aKey, bKey) {
  var a = parseDateKey(aKey)
  var b = parseDateKey(bKey)
  if (!a || !b) return NaN
  var da = Date.UTC(a.year, a.month, a.day)
  var db = Date.UTC(b.year, b.month, b.day)
  return Math.round((da - db) / MS_PER_DAY)
}

function relativeDayLabel(key, todayKey) {
  var d = dayDistance(key, todayKey)
  if (isNaN(d)) return ""
  if (d === 0) return "Сегодня"
  if (d === 1) return "Завтра"
  if (d === -1) return "Вчера"
  return ""
}

function weekKeysFor(key, weekStart) {
  var p = parseDateKey(key)
  if (!p) return []
  var ws = normalizedWeekStart(weekStart, 1)
  var d = new Date(p.year, p.month, p.day)
  var dow = d.getDay()
  var delta = (dow - ws + 7) % 7
  var start = new Date(p.year, p.month, p.day - delta)
  var out = []
  for (var i = 0; i < 7; i++) {
    var cur = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)
    out.push(dateKey(cur.getFullYear(), cur.getMonth(), cur.getDate()))
  }
  return out
}

function upcomingGroups(index, startKey, days) {
  var p = parseDateKey(startKey)
  if (!p) return []
  var n = Number(days)
  if (!isFinite(n) || n <= 0) n = 14
  var out = []
  var base = new Date(p.year, p.month, p.day)
  for (var d = 0; d < n; d++) {
    var dt = new Date(base.getFullYear(), base.getMonth(), base.getDate() + d)
    var k = dateKey(dt.getFullYear(), dt.getMonth(), dt.getDate())
    var evs = eventsForDate(index, k)
    if (evs.length > 0) out.push({ key: k, events: evs })
  }
  return out
}

// ---- View-facing helpers used by the QML (kept here so they are node-testable).
//      Qt.formatDate formatting stays in the QML; everything else — parsing,
//      grouping, time-text extraction — lives here.

// A local-midnight Date for a YYYY-MM-DD key, or null. The QML wraps this in
// Qt.formatDate(); constructing the Date here keeps parsing testable.
function keyToDate(key) {
  var p = parseDateKey(key)
  if (!p) return null
  return new Date(p.year, p.month, p.day)
}

function dayNum(key) {
  var p = parseDateKey(key)
  return p ? p.day : 0
}

function isWeekendKey(key) {
  var p = parseDateKey(key)
  if (!p) return false
  var dow = new Date(p.year, p.month, p.day).getDay()
  return dow === 0 || dow === 6
}

// "HH:MM" for an event's start, "" when it has no parseable time.
function startTimeText(ev) {
  var m = /T(\d{2}:\d{2})/.exec(String((ev && ev.start) || ""))
  return m ? m[1] : ""
}

// "HH:MM–HH:MM" (en dash) for a timed event, "HH:MM" when no end, "" when
// neither parses.
function eventTimeRange(ev) {
  var s = startTimeText(ev)
  if (s === "") return ""
  var e = /T(\d{2}:\d{2})/.exec(String((ev && ev.end) || ""))
  return e ? s + "–" + e[1] : s
}

// True when the event's last day is not its first. Without this, a Wednesday
// 14:30 that ends Friday renders as "14:30–20:30" and reads as one afternoon.
// Kept boolean rather than formatted: month naming is the QML's job, and this
// file stays Qt-free so it can be unit tested under node.
function eventSpansDays(ev) {
  if (!ev || !ev.dateKey) return false
  var endKey = ev.endDateKey || ""
  return endKey !== "" && endKey !== ev.dateKey
}

// The end time alone ("20:30"), for a caller that will prefix its own day.
function eventEndTimeText(ev) {
  var e = /T(\d{2}:\d{2})/.exec(String((ev && ev.end) || ""))
  return e ? e[1] : ""
}

// The key `delta` weeks away from `key`, on the same weekday.
function stepWeek(key, delta) {
  var d = keyToDate(key)
  if (!d) return key
  d.setDate(d.getDate() + delta * 7)
  return dateKey(d.getFullYear(), d.getMonth(), d.getDate())
}

// {week, startKey, endKey} for a 7-key week array (as weekKeysFor returns),
// or null for an empty/short array. The QML formats the keys for the heading.
function weekHeadingParts(weekKeys) {
  if (!weekKeys || weekKeys.length < 7) return null
  var start = keyToDate(weekKeys[0])
  if (!start) return null
  return {
    week: isoWeek(start.getFullYear(), start.getMonth(), start.getDate()),
    startKey: weekKeys[0],
    endKey: weekKeys[6]
  }
}

// The next half-hour boundary after `date` as "HH:MM", with hour rollover.
// (10:15 -> "10:30", 10:45 -> "11:00", 10:00 -> "10:30".)
function nextHalfHourHHMM(date) {
  var h = date.getHours()
  var m = date.getMinutes()
  if (m <= 30) return pad2(h) + ":30"
  return pad2((h + 1) % 24) + ":00"
}

// eventsForDate with calendars hidden via shell.json applied.
function visibleEventsOn(index, dateKey, hiddenCalendars) {
  var hidden = hiddenCalendars || []
  return eventsForDate(index, dateKey).filter(function(ev) {
    return hidden.indexOf(ev.calendarId) === -1
  })
}

// upcomingGroups with hidden calendars applied — the model behind the
// UPCOMING view (only days that have at least one visible event).
function visibleUpcomingGroups(index, startKey, days, hiddenCalendars) {
  var hidden = hiddenCalendars || []
  return upcomingGroups(index, startKey, days).map(function(g) {
    return {
      key: g.key,
      events: g.events.filter(function(ev) { return hidden.indexOf(ev.calendarId) === -1 })
    }
  }).filter(function(g) { return g.events.length > 0 })
}

// Flat list of visible upcoming events (first `limit`), for the summary card.
function upcomingSummary(index, startKey, days, hiddenCalendars, limit) {
  var out = []
  var groups = visibleUpcomingGroups(index, startKey, days, hiddenCalendars)
  for (var i = 0; i < groups.length; i++) {
    var evs = groups[i].events
    for (var j = 0; j < evs.length; j++) out.push(evs[j])
  }
  if (typeof limit === "number" && out.length > limit) return out.slice(0, limit)
  return out
}

// ---- Sync interval helpers (throttle API usage)

var SYNC_INTERVAL_OPTIONS = [5, 15, 30, 60, 120, 240]
var DEFAULT_SYNC_INTERVAL_MIN = 15

function parseSyncInterval(value, fallback) {
  var fb = Number(fallback)
  if (!isFinite(fb) || fb <= 0) fb = DEFAULT_SYNC_INTERVAL_MIN
  var n = Number(value)
  if (!isFinite(n)) return fb
  n = Math.round(n)
  return SYNC_INTERVAL_OPTIONS.indexOf(n) === -1 ? fb : n
}

function syncIntervalLabel(minutes) {
  var n = parseSyncInterval(minutes, DEFAULT_SYNC_INTERVAL_MIN)
  if (n < 60) return "Каждые " + n + " мин"
  if (n === 60) return "Каждый час"
  return "Каждые " + (n / 60) + " ч"
}

// ---- Date and time formatting ---------------------------------------------
//
// Qt.formatDate(date, pattern, locale) does not exist: the only locale
// overload in Qt 6 is formatDate(date, locale, formatType), which takes a
// QLocale::FormatType (Short/Long/Narrow) and no pattern, while the
// two-argument form renders day and month names in the C locale. Passing a
// locale third therefore raises "Passing incompatible arguments to C++
// functions" and the binding yields undefined. So patterns are applied here,
// against Russian names, and the QML only displays the result.
//
// monthForm picks the month's case: "gen" (default) is the form that follows
// a day number — "10 октября" — and "nom" is the standalone one — "Октябрь" —
// used by headings that uppercase the result themselves.

var RU_MONTHS_NOM = ["январь", "февраль", "март", "апрель", "май", "июнь",
                     "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"]
var RU_MONTHS_GEN = ["января", "февраля", "марта", "апреля", "мая", "июня",
                     "июля", "августа", "сентября", "октября", "ноября", "декабря"]
var RU_MONTHS_SHORT_NOM = ["янв", "фев", "мар", "апр", "май", "июн",
                           "июл", "авг", "сен", "окт", "ноя", "дек"]
var RU_MONTHS_SHORT_GEN = ["янв", "фев", "мар", "апр", "мая", "июн",
                           "июл", "авг", "сен", "окт", "ноя", "дек"]
// Indexed by Date.getDay(): Sunday first, like WEEKDAY_NAMES above.
var RU_WEEKDAYS_LONG = ["воскресенье", "понедельник", "вторник", "среда",
                        "четверг", "пятница", "суббота"]
var RU_WEEKDAYS_SHORT = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"]

function formatRu(date, pattern, monthForm) {
  var d = date instanceof Date ? date : new Date(date)
  if (!d || isNaN(d.getTime())) return ""
  var pat = String(pattern === undefined || pattern === null ? "" : pattern)
  var nom = monthForm === "nom"
  var months = nom ? RU_MONTHS_NOM : RU_MONTHS_GEN
  var monthsShort = nom ? RU_MONTHS_SHORT_NOM : RU_MONTHS_SHORT_GEN
  var out = ""
  var i = 0

  function pad(n) { return n < 10 ? "0" + n : String(n) }

  while (i < pat.length) {
    var ch = pat.charAt(i)
    // Qt literal rules: '' is a literal quote, and an opening quote with no
    // closing one runs to the end of the format.
    if (ch === "'") {
      if (pat.charAt(i + 1) === "'") { out += "'"; i += 2; continue }
      var close = pat.indexOf("'", i + 1)
      if (close === -1) { out += pat.slice(i + 1); break }
      out += pat.slice(i + 1, close)
      i = close + 1
      continue
    }

    var rest = pat.slice(i)
    var token = ""
    var value = ""
    var hour = d.getHours()
    if (rest.indexOf("yyyy") === 0) { token = "yyyy"; value = String(d.getFullYear()) }
    else if (rest.indexOf("dddd") === 0) { token = "dddd"; value = RU_WEEKDAYS_LONG[d.getDay()] }
    else if (rest.indexOf("MMMM") === 0) { token = "MMMM"; value = months[d.getMonth()] }
    else if (rest.indexOf("yy") === 0) { token = "yy"; value = pad(d.getFullYear() % 100) }
    else if (rest.indexOf("ddd") === 0) { token = "ddd"; value = RU_WEEKDAYS_SHORT[d.getDay()] }
    else if (rest.indexOf("MMM") === 0) { token = "MMM"; value = monthsShort[d.getMonth()] }
    else if (rest.indexOf("MM") === 0) { token = "MM"; value = pad(d.getMonth() + 1) }
    else if (rest.indexOf("dd") === 0) { token = "dd"; value = pad(d.getDate()) }
    else if (rest.indexOf("HH") === 0) { token = "HH"; value = pad(hour) }
    else if (rest.indexOf("hh") === 0) { token = "hh"; value = pad(hour % 12 || 12) }
    else if (rest.indexOf("mm") === 0) { token = "mm"; value = pad(d.getMinutes()) }
    else if (rest.indexOf("ss") === 0) { token = "ss"; value = pad(d.getSeconds()) }
    else if (rest.indexOf("AP") === 0) { token = "AP"; value = hour < 12 ? "AM" : "PM" }
    else if (rest.indexOf("ap") === 0) { token = "ap"; value = hour < 12 ? "am" : "pm" }
    else if (ch === "M") { token = "M"; value = String(d.getMonth() + 1) }
    else if (ch === "d") { token = "d"; value = String(d.getDate()) }
    else if (ch === "H") { token = "H"; value = String(hour) }
    else if (ch === "h") { token = "h"; value = String(hour % 12 || 12) }
    else if (ch === "m") { token = "m"; value = String(d.getMinutes()) }
    else if (ch === "s") { token = "s"; value = String(d.getSeconds()) }

    if (token === "") { out += ch; i += 1; continue }
    out += value
    i += token.length
  }
  return out
}


if (typeof module !== "undefined") {
  module.exports = {
    dateKey: dateKey,
    keyForDate: keyForDate,
    keyForIso: keyForIso,
    dayRange: dayRange,
    normalizedWeekStart: normalizedWeekStart,
    weekStartSettingName: weekStartSettingName,
    toggledWeekStart: toggledWeekStart,
    weekdayOrder: weekdayOrder,
    isoWeek: isoWeek,
    dayOfYear: dayOfYear,
    daysInYear: daysInYear,
    yearProgress: yearProgress,
    yearProgressPercent: yearProgressPercent,
    parseAge: parseAge,
    parseBirthYear: parseBirthYear,
    ageFromBirthYear: ageFromBirthYear,
    parseLifeExpectancy: parseLifeExpectancy,
    lifeProgress: lifeProgress,
    lifeProgressPercent: lifeProgressPercent,
    monthGrid: monthGrid,
    stepMonth: stepMonth,
    clockFormats: clockFormats,
    clockNeedsSeconds: clockNeedsSeconds,
    clockFormatRing: clockFormatRing,
    nextClockFormat: nextClockFormat,
    isoWeekLiteral: isoWeekLiteral,
    eventIndex: eventIndex,
    eventsForDate: eventsForDate,
    taskDueDate: taskDueDate,
    tasksForDate: tasksForDate,
    TASK_SORT_OPTIONS: TASK_SORT_OPTIONS,
    parseTaskSort: parseTaskSort,
    isTaskOverdue: isTaskOverdue,
    sortTasks: sortTasks,
    visibleTasks: visibleTasks,
    visibleTasklists: visibleTasklists,
    tasklistTitle: tasklistTitle,
    toggleTasklistSelection: toggleTasklistSelection,
    filterTasksForView: filterTasksForView,
    badgeCount: badgeCount,
    isStale: isStale,
    parseState: parseState,
    MAX_STATE_CHARS: MAX_STATE_CHARS,
    calendarColor: calendarColor,
    syncStatusLabel: syncStatusLabel,
    parseDateKey: parseDateKey,
    dayDistance: dayDistance,
    relativeDayLabel: relativeDayLabel,
    weekKeysFor: weekKeysFor,
    upcomingGroups: upcomingGroups,
    keyToDate: keyToDate,
    dayNum: dayNum,
    isWeekendKey: isWeekendKey,
    startTimeText: startTimeText,
    eventTimeRange: eventTimeRange,
    eventSpansDays: eventSpansDays,
    eventEndTimeText: eventEndTimeText,
    stepWeek: stepWeek,
    weekHeadingParts: weekHeadingParts,
    nextHalfHourHHMM: nextHalfHourHHMM,
    visibleEventsOn: visibleEventsOn,
    visibleUpcomingGroups: visibleUpcomingGroups,
    upcomingSummary: upcomingSummary,
    SYNC_INTERVAL_OPTIONS: SYNC_INTERVAL_OPTIONS,
    DEFAULT_SYNC_INTERVAL_MIN: DEFAULT_SYNC_INTERVAL_MIN,
    parseSyncInterval: parseSyncInterval,
    syncIntervalLabel: syncIntervalLabel,
    formatRu: formatRu
  }
}
