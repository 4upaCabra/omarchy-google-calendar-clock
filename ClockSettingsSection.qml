import QtQuick
import qs.Commons
import qs.Ui

// Settings block: badge toggle + badge-count dropdown + show-completed toggle
// + per-calendar visibility toggles. Emits {key: value} patches; the container
// merges them into shell.json via persistSettings.
Column {
  id: section

  required property bool showTaskBadge
  required property string badgeMode
  required property bool showCompletedTasks
  required property int syncIntervalMin
  required property var calendars
  required property var hiddenCalendars
  required property var tasklists
  required property var hiddenTasklists
  required property color foreground
  required property string fontFamily

  signal changed(var values)

  width: parent.width
  spacing: Style.space(6)

  function isHidden(calId) { return hiddenCalendars.indexOf(calId) !== -1 }

  function safeCalendarLabel(calendar) {
    return String(calendar.name || calendar.id || "").replace(/[<>]/g, "")
  }

  function toggleCalendar(calId) {
    var arr = hiddenCalendars.slice()
    var i = arr.indexOf(calId)
    if (i === -1) arr.push(calId); else arr.splice(i, 1)
    changed({ hiddenCalendars: arr })
  }

  function isTasklistHidden(listId) { return hiddenTasklists.indexOf(listId) !== -1 }

  function safeTasklistLabel(tl) {
    return String((tl && (tl.title || tl.id)) || "").replace(/[<>]/g, "")
  }

  function toggleTasklist(listId) {
    var arr = hiddenTasklists.slice()
    var i = arr.indexOf(listId)
    if (i === -1) arr.push(listId); else arr.splice(i, 1)
    changed({ hiddenTasklists: arr })
  }

  PanelSeparator { width: parent.width; foreground: section.foreground }

  Toggle { width: parent.width; label: "Счётчик задач"; description: "Показывать счётчик 󰄳 N на часах"; checked: section.showTaskBadge; foreground: section.foreground; fontFamily: section.fontFamily; onClicked: section.changed({ showTaskBadge: !section.showTaskBadge }) }

  Dropdown {
    label: "Что считать"
    value: section.badgeMode
    foreground: section.foreground
    fontFamily: section.fontFamily
    options: [
      { value: "dueToday", label: "На сегодня" },
      { value: "overdue", label: "Просроченные + сегодня" },
      { value: "all", label: "Все невыполненные" }
    ]
    onChanged: function(v) { section.changed({ badgeCount: v }) }
  }

  Dropdown {
    label: "Интервал синхронизации"
    value: String(section.syncIntervalMin)
    foreground: section.foreground
    fontFamily: section.fontFamily
    options: [
      { value: "5", label: "Каждые 5 мин" },
      { value: "15", label: "Каждые 15 мин" },
      { value: "30", label: "Каждые 30 мин" },
      { value: "60", label: "Каждый час" },
      { value: "120", label: "Каждые 2 ч" },
      { value: "240", label: "Каждые 4 ч" }
    ]
    onChanged: function(v) { section.changed({ syncIntervalMin: parseInt(v, 10) }) }
  }

  Toggle {
    width: parent.width
    label: "Показывать выполненные задачи"
    description: "Показывать закрытые задачи"
    checked: section.showCompletedTasks
    foreground: section.foreground
    fontFamily: section.fontFamily
    onClicked: section.changed({ showCompletedTasks: !section.showCompletedTasks })
  }

  Text {
    visible: section.calendars.length > 0
    width: parent.width
    text: "КАЛЕНДАРИ"
    color: Qt.darker(section.foreground, 1.5)
    font.family: section.fontFamily
    font.pixelSize: Style.font.caption
    font.letterSpacing: 1
    font.bold: true
  }

  Repeater {
    model: section.calendars
    Toggle {
      required property var modelData
      width: parent.width
      label: section.safeCalendarLabel(modelData)
      checked: !section.isHidden(modelData.id)
      foreground: section.foreground
      fontFamily: section.fontFamily
      onClicked: section.toggleCalendar(modelData.id)
    }
  }

  Text {
    visible: section.tasklists.length > 0
    width: parent.width
    text: "СПИСКИ ЗАДАЧ"
    color: Qt.darker(section.foreground, 1.5)
    font.family: section.fontFamily
    font.pixelSize: Style.font.caption
    font.letterSpacing: 1
    font.bold: true
  }

  Repeater {
    model: section.tasklists
    Toggle {
      required property var modelData
      width: parent.width
      label: section.safeTasklistLabel(modelData)
      checked: !section.isTasklistHidden(modelData.id)
      foreground: section.foreground
      fontFamily: section.fontFamily
      onClicked: section.toggleTasklist(modelData.id)
    }
  }
}
