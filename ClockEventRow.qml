import QtQuick
import QtQuick.Layouts
import qs.Commons
import qs.Ui
import "Model.js" as Model

// One event line inside a list/card: colour bar, time, title (+ location or
// date suffix), and an open-in-Calendar button. Pure function of `ev` plus
// theme — the container decides visibility, calendars, and what opening does.
RowLayout {
  id: row

  required property var ev
  required property color foreground
  required property string fontFamily
  required property var dotColor            // function(ev) -> color
  property bool showLocation: false         // two-line variant (day card)
  property string dateSuffix: ""            // appended to the title (summary)
  property int timeWidth: Style.space(72)

  signal openRequested(var ev)
  signal detailRequested(var ev)

  width: parent.width
  spacing: Style.space(8)

  TapHandler { onTapped: row.detailRequested(row.ev) }

  Rectangle { Layout.alignment: Qt.AlignVCenter; width: Style.space(3); height: Style.space(14); radius: 1; color: row.dotColor(row.ev) }

  Text {
    Layout.alignment: Qt.AlignVCenter
    Layout.preferredWidth: row.timeWidth
    // The row now repeats on every day the event covers, so the range alone
    // would read as a same-day meeting. "+2 дн" fits the narrow time column and
    // needs no month name.
    text: {
      var base = row.ev.allDay ? "весь день" : Model.eventTimeRange(row.ev)
      if (!Model.eventSpansDays(row.ev)) return base
      var a = Model.keyToDate(row.ev.dateKey), b = Model.keyToDate(row.ev.endDateKey)
      var days = (a && b) ? Math.round((b - a) / 86400000) : 0
      return days > 0 ? base + " +" + days + " дн" : base
    }
    color: Qt.darker(row.foreground, 1.4)
    font.family: row.fontFamily
    font.pixelSize: Style.font.bodySmall
    elide: Text.ElideRight
  }

  Column {
    visible: row.showLocation
    Layout.alignment: Qt.AlignVCenter
    Layout.fillWidth: true
    Layout.minimumWidth: 0
    spacing: 1
    // Google-controlled strings render as plain text — AutoText would let an
    // event title carry rich-text markup.
    Text { width: parent.width; text: row.ev.title; textFormat: Text.PlainText; color: row.foreground; font.family: row.fontFamily; font.pixelSize: Style.font.bodySmall; elide: Text.ElideRight; font.bold: true }
    Text { visible: (row.ev.location || "") !== ""; width: parent.width; text: row.ev.location; textFormat: Text.PlainText; color: Qt.darker(row.foreground, 1.5); font.family: row.fontFamily; font.pixelSize: Style.font.caption; elide: Text.ElideRight }
  }

  Text {
    visible: !row.showLocation
    Layout.alignment: Qt.AlignVCenter
    Layout.fillWidth: true
    Layout.minimumWidth: 0
    text: row.dateSuffix !== "" ? row.ev.title + " · " + row.dateSuffix : row.ev.title
    textFormat: Text.PlainText
    color: row.foreground
    font.family: row.fontFamily
    font.pixelSize: Style.font.bodySmall
    elide: Text.ElideRight
  }

  PanelActionButton {
    Layout.alignment: Qt.AlignVCenter
    iconText: "󰅂"
    tooltipText: "Открыть в Календаре"
    foreground: row.foreground
    fontFamily: row.fontFamily
    onClicked: row.openRequested(row.ev)
  }
}
