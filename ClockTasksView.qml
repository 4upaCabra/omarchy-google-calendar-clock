import QtQuick
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "Model.js" as Model

// TASKS view: header with the open/closed legend and the show-completed
// switch, then one row per (already filtered) task. Completion and deletion
// are emitted; the container owns gws writes and re-sync.
Column {
  id: view

  required property var tasks              // pre-filtered by the container
  required property var tasklists
  required property var selectedTasklists
  required property string todayKey
  required property string taskSort
  required property bool showCompleted
  required property color foreground
  required property string fontFamily

  readonly property real minHeight: Style.space(360)

  signal showCompletedToggled()
  signal taskSortChosen(string mode)
  signal tasklistToggled(string listId)
  signal taskToggled(var task)
  signal taskEdited(var task)
  signal taskDeleted(var task)

  function sortLabel(mode) {
    if (mode === "dateDesc") return "Дата ↓"
    if (mode === "title") return "А–Я"
    return "Дата ↑"
  }
  function nextSort(mode) {
    if (mode === "dateAsc") return "dateDesc"
    if (mode === "dateDesc") return "title"
    return "dateAsc"
  }

  width: parent.width
  spacing: Style.space(6)

  Item {
    width: parent.width
    height: Style.space(22)
    Row {
      id: tasksHeaderLeft
      anchors.left: parent.left
      anchors.verticalCenter: parent.verticalCenter
      spacing: Style.space(10)
      Text { text: "ЗАДАЧИ"; color: Qt.darker(view.foreground, 1.4); font.family: view.fontFamily; font.pixelSize: Style.font.caption; font.letterSpacing: 1; font.bold: true }
    }
    Row {
      anchors.right: parent.right
      anchors.verticalCenter: parent.verticalCenter
      spacing: Style.space(10)
      Rectangle {
        id: sortPill
        anchors.verticalCenter: parent.verticalCenter
        width: sortRow.implicitWidth + Style.space(14)
        height: Style.space(20)
        radius: Style.cornerRadius
        color: sortMouse.containsMouse
          ? Qt.rgba(view.foreground.r, view.foreground.g, view.foreground.b, 0.10)
          : Qt.rgba(view.foreground.r, view.foreground.g, view.foreground.b, 0.05)
        border.width: Style.spacing.hairline
        border.color: Qt.rgba(view.foreground.r, view.foreground.g, view.foreground.b, 0.14)
        Row {
          id: sortRow
          anchors.centerIn: parent
          spacing: Style.space(4)
          Text { anchors.verticalCenter: parent.verticalCenter; text: "󰒺"; color: Qt.darker(view.foreground, 1.4); font.family: view.fontFamily; font.pixelSize: Style.font.caption }
          Text { anchors.verticalCenter: parent.verticalCenter; text: view.sortLabel(view.taskSort); color: Qt.darker(view.foreground, 1.3); font.family: view.fontFamily; font.pixelSize: Style.font.caption }
        }
        MouseArea {
          id: sortMouse
          anchors.fill: parent
          hoverEnabled: true
          cursorShape: Qt.PointingHandCursor
          onClicked: view.taskSortChosen(view.nextSort(view.taskSort))
        }
        PanelToolTip { visible: sortMouse.containsMouse; text: "Сортировка задач"; fontFamily: view.fontFamily }
      }
      Row {
        anchors.verticalCenter: parent.verticalCenter
        spacing: Style.space(7)
        Text {
          anchors.verticalCenter: parent.verticalCenter
          text: "закрытые"
          color: view.showCompleted ? view.foreground : Qt.darker(view.foreground, 1.6)
          font.family: view.fontFamily
          font.pixelSize: Style.font.caption
          font.letterSpacing: 0.6
        }
        ToggleSwitch {
          anchors.verticalCenter: parent.verticalCenter
          checked: view.showCompleted
          foreground: view.foreground
          trackHeight: Style.space(16)
          trackWidth: Math.round(Style.space(16) * 1.85)
          onToggled: view.showCompletedToggled()
        }
      }
    }
  }

  Flow {
    visible: view.tasklists.length > 1
    width: parent.width
    spacing: Style.space(6)
    Repeater {
      model: [{ id: "", title: "Все" }].concat(view.tasklists || [])
      Rectangle {
        id: listPill
        required property var modelData
        readonly property bool active: modelData.id === ""
          ? (view.selectedTasklists.length === 0)
          : (view.selectedTasklists.indexOf(modelData.id) !== -1)
        width: pillLabel.implicitWidth + Style.space(16)
        height: pillLabel.implicitHeight + Style.space(8)
        radius: Style.cornerRadius
        color: active
          ? Style.selectedFillFor(view.foreground, Commons.Color.accent)
          : (pillMouse.containsMouse
            ? Style.hoverFillFor(view.foreground, Commons.Color.accent)
            : Qt.rgba(view.foreground.r, view.foreground.g, view.foreground.b, 0.04))
        border.width: Style.spacing.hairline
        border.color: active
          ? Style.selectedBorderFor(view.foreground, Commons.Color.accent)
          : Qt.rgba(view.foreground.r, view.foreground.g, view.foreground.b, 0.12)
        Text {
          id: pillLabel
          anchors.centerIn: parent
          text: listPill.modelData.title || listPill.modelData.id
          textFormat: Text.PlainText
          color: listPill.active
            ? Style.selectedStateColor(view.foreground, Commons.Color.accent)
            : Qt.darker(view.foreground, 1.4)
          font.family: view.fontFamily
          font.pixelSize: Style.font.caption
          font.bold: listPill.active
        }
        MouseArea {
          id: pillMouse
          anchors.fill: parent
          hoverEnabled: true
          cursorShape: Qt.PointingHandCursor
          onClicked: view.tasklistToggled(listPill.modelData.id)
        }
      }
    }
  }

  Repeater {
    model: view.tasks
    ClockTaskRow {
      required property var modelData
      task: modelData
      todayKey: view.todayKey
      listLabel: (view.tasklists.length > 1 && view.selectedTasklists.length !== 1) ? Model.tasklistTitle(view.tasklists, modelData.listId) : ""
      foreground: view.foreground
      fontFamily: view.fontFamily
      onToggled: function(task) { view.taskToggled(task) }
      onEdited: function(task) { view.taskEdited(task) }
      onDeleted: function(task) { view.taskDeleted(task) }
    }
  }

  Text {
    visible: view.tasks.length === 0
    width: parent.width
    text: "Нет задач."
    color: Qt.darker(view.foreground, 1.8)
    font.family: view.fontFamily
    font.pixelSize: Style.font.bodySmall
    font.italic: true
  }
}
