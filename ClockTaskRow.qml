import QtQuick
import QtQuick.Layouts
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "Model.js" as Model

// One task line in the TASKS view: checkbox, [x]/[ ] marker, title, due date,
// delete. The container decides whether a click completes or re-opens.
Rectangle {
  id: row

  required property var task
  required property color foreground
  required property string fontFamily
  property string todayKey: ""
  property string listLabel: ""

  readonly property bool done: task.status === "completed"
  readonly property bool overdue: Model.isTaskOverdue(row.task, row.todayKey)
  property bool confirmingDelete: false

  signal toggled(var task)
  signal edited(var task)
  signal deleted(var task)

  width: parent.width
  height: Style.space(32)
  radius: Style.cornerRadius
  color: row.done ? Qt.rgba(row.foreground.r, row.foreground.g, row.foreground.b, 0.04) : "transparent"
  border.width: Style.spacing.hairline
  border.color: Qt.rgba(row.foreground.r, row.foreground.g, row.foreground.b, 0.08)

  RowLayout {
    anchors.fill: parent
    anchors.margins: Style.space(6)
    spacing: Style.space(8)

    PanelActionButton {
      Layout.alignment: Qt.AlignVCenter
      iconText: row.done ? "󰄳" : "󰄰"
      tooltipText: row.done ? "Снять отметку" : "Отметить выполненной"
      foreground: row.done ? Qt.darker(row.foreground, 1.4) : Style.selectedStateColor(row.foreground, Commons.Color.accent)
      fontFamily: row.fontFamily
      onClicked: row.toggled(row.task)
    }

    Text { Layout.alignment: Qt.AlignVCenter; Layout.fillWidth: true; Layout.minimumWidth: 0; text: row.task.title; textFormat: Text.PlainText; color: row.done ? Qt.darker(row.foreground, 1.6) : row.foreground; font.family: row.fontFamily; font.pixelSize: Style.font.bodySmall; elide: Text.ElideRight; font.strikeout: row.done }

    Rectangle {
      visible: row.listLabel !== ""
      Layout.alignment: Qt.AlignVCenter
      Layout.maximumWidth: Style.space(96)
      implicitWidth: Math.min(listTagText.implicitWidth + Style.space(10), Style.space(96))
      implicitHeight: listTagText.implicitHeight + Style.space(4)
      radius: Style.cornerRadius
      color: Qt.rgba(row.foreground.r, row.foreground.g, row.foreground.b, 0.06)
      Text {
        id: listTagText
        anchors.centerIn: parent
        width: Math.min(implicitWidth, parent.width - Style.space(10))
        text: row.listLabel
        textFormat: Text.PlainText
        color: Qt.darker(row.foreground, 1.5)
        font.family: row.fontFamily
        font.pixelSize: Style.font.caption - 1
        elide: Text.ElideRight
      }
    }

    Text { Layout.alignment: Qt.AlignVCenter; text: Model.taskDueDate(row.task) || "без срока"; color: row.overdue ? Commons.Color.urgent : Qt.darker(row.foreground, 1.5); font.family: row.fontFamily; font.pixelSize: Style.font.caption; font.bold: row.overdue }

    PanelActionButton {
      Layout.alignment: Qt.AlignVCenter
      iconText: "󰏫"
      tooltipText: "Изменить задачу"
      foreground: row.foreground
      fontFamily: row.fontFamily
      onClicked: row.edited(row.task)
    }

    PanelActionButton {
      Layout.alignment: Qt.AlignVCenter
      iconText: row.confirmingDelete ? "?" : "󰆴"
      tooltipText: row.confirmingDelete ? "Нажмите ещё раз, чтобы удалить безвозвратно" : "Удалить задачу"
      hoverColor: Commons.Color.urgent
      foreground: row.foreground
      fontFamily: row.fontFamily
      onClicked: {
        if (row.confirmingDelete) {
          row.confirmingDelete = false
          row.deleted(row.task)
        } else {
          row.confirmingDelete = true
          confirmTimer.restart()
        }
      }
    }
  }

  Timer { id: confirmTimer; interval: 3000; repeat: false; onTriggered: row.confirmingDelete = false }
}
