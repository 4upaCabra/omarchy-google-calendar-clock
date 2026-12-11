import QtQuick
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "Model.js" as Model

// The bottom card under the pills. Two variants keyed on viewMode:
// month/week show the selected day's events (with locations), upcoming shows a
// flat 14-day summary (first 8). Hidden on the tasks view.
Rectangle {
  id: card

  required property string viewMode
  required property string selectedKey
  required property string todayKey
  required property var eventIndex
  required property var hiddenCalendars
  required property var tasks                  // pre-filtered by the container
  required property color foreground
  required property string fontFamily
  required property var dotColor               // function(ev) -> color

  signal openEvent(var ev)
  signal openEventDetail(var ev)

  readonly property var dayEvents: viewMode === "month" || viewMode === "week"
    ? Model.visibleEventsOn(eventIndex, selectedKey, hiddenCalendars)
    : []
  // Tasks never enter the event index, so the day card needs them separately
  // (same source the TASKS pill uses, already open/closed-filtered).
  readonly property var dayTasks: (viewMode === "month" || viewMode === "week")
    ? Model.tasksForDate(tasks, selectedKey)
    : []
  readonly property var summary: Model.upcomingSummary(eventIndex, todayKey, 14, hiddenCalendars, 8)

  width: parent.width
  radius: Style.cornerRadius + 4
  color: Qt.rgba(card.foreground.r, card.foreground.g, card.foreground.b, 0.03)
  border.width: Style.spacing.hairline
  border.color: Qt.rgba(card.foreground.r, card.foreground.g, card.foreground.b, 0.12)
  height: inner.implicitHeight + Style.space(16)
  clip: true

  Column {
    id: inner
    width: parent.width - Style.space(16)
    x: Style.space(8)
    y: Style.space(8)
    spacing: Style.space(8)

    // Month/Week: selected-day events
    Column {
      visible: card.viewMode === "month" || card.viewMode === "week"
      width: parent.width
      spacing: Style.space(6)
      Text { width: parent.width; text: Model.formatRu(Model.keyToDate(card.selectedKey), "dddd, d MMMM").toUpperCase(); color: Qt.darker(card.foreground, 1.3); font.family: card.fontFamily; font.pixelSize: Style.font.caption; font.letterSpacing: 1; font.bold: true }
      Repeater {
        model: card.dayEvents
        ClockEventRow {
          required property var modelData
          ev: modelData
          showLocation: true
          foreground: card.foreground
          fontFamily: card.fontFamily
          dotColor: card.dotColor
          onOpenRequested: function(ev) { card.openEvent(ev) }
          onDetailRequested: function(ev) { card.openEventDetail(ev) }
        }
      }
      Text {
        visible: card.dayEvents.length === 0 && card.dayTasks.length === 0
        width: parent.width; text: "Нет событий в этот день."
        color: Qt.darker(card.foreground, 1.8); font.family: card.fontFamily; font.pixelSize: Style.font.bodySmall; font.italic: true
      }
      // Due tasks on the selected day. Single-Text rows (no in-Row anchors)
      // so the Row-layout warning the event rows just shed does not return.
      Repeater {
        model: card.dayTasks
        Text {
          required property var modelData
          width: parent.width; elide: Text.ElideRight
          text: "󰄳 " + modelData.title
          textFormat: Text.PlainText
          color: card.foreground; font.family: card.fontFamily; font.pixelSize: Style.font.bodySmall
        }
      }
    }

    // Upcoming: flat summary
    Column {
      visible: card.viewMode === "upcoming"
      width: parent.width
      spacing: Style.space(4)
      Text { width: parent.width; text: "СЛЕДУЮЩИЕ 14 ДНЕЙ — ИТОГ"; color: Qt.darker(card.foreground, 1.4); font.family: card.fontFamily; font.pixelSize: Style.font.caption; font.letterSpacing: 1; font.bold: true }
      Repeater {
        model: card.summary
        ClockEventRow {
          required property var modelData
          ev: modelData
          dateSuffix: Model.formatRu(Model.keyToDate(modelData.dateKey), "d MMM")
          foreground: card.foreground
          fontFamily: card.fontFamily
          dotColor: card.dotColor
          onOpenRequested: function(ev) { card.openEvent(ev) }
          onDetailRequested: function(ev) { card.openEventDetail(ev) }
        }
      }
    }
  }
}
