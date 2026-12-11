import QtQuick
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "Model.js" as Model

// NEW / EDIT TASK form card. Owns its fields; emits submitted(title, due, listId)
// and lets the container perform the write and close the form on success.
Column {
  id: form

  required property color foreground
  required property string fontFamily
  property string errorText: ""
  property bool busy: false
  property string localError: ""
  property var editingTask: null
  readonly property bool editing: !!form.editingTask
  property string todayKey: ""
  property int weekStart: 0
  property var tasklists: []
  property string defaultTasklistId: ""
  property string selectedListId: ""

  signal submitted(string title, string due, string listId)
  signal cancelled()

  width: parent.width
  spacing: Style.space(8)

  function open(listId) {
    form.editingTask = null
    form.localError = ""
    titleField.text = ""
    dueDate.clear()
    form.selectedListId = listId || form.defaultTasklistId || (form.tasklists.length > 0 ? form.tasklists[0].id : "")
    Qt.callLater(function() { titleField.forceActiveFocus() })
  }

  function openForEdit(task) {
    form.editingTask = task
    form.localError = ""
    titleField.text = (task && task.title) || ""
    dueDate.setValue(Model.taskDueDate(task))
    form.selectedListId = (task && task.listId) || form.defaultTasklistId || ""
    Qt.callLater(function() { titleField.forceActiveFocus() })
  }

  function commit() {
    if (form.busy) return
    var title = String(titleField.text).trim()
    if (!title) { form.localError = "Введите название задачи"; return }
    form.localError = ""
    form.submitted(title, dueDate.value, form.selectedListId)
  }

  PanelSeparator { width: parent.width; foreground: form.foreground }
  Text { width: parent.width; text: form.editing ? "РЕДАКТИРОВАТЬ ЗАДАЧУ" : "НОВАЯ ЗАДАЧА"; color: Qt.darker(form.foreground, 1.4); font.family: form.fontFamily; font.pixelSize: Style.font.caption; font.letterSpacing: 1; font.bold: true }
  Rectangle {
    width: parent.width
    radius: Style.cornerRadius + 4
    color: Qt.rgba(form.foreground.r, form.foreground.g, form.foreground.b, 0.04)
    border.width: Style.spacing.hairline; border.color: Qt.rgba(form.foreground.r, form.foreground.g, form.foreground.b, 0.10)
    height: cardCol.implicitHeight + Style.space(16)
    Column {
      id: cardCol
      width: parent.width - Style.space(16)
      x: Style.space(8); y: Style.space(8)
      spacing: Style.space(8)
      TextField {
        id: titleField
        width: parent.width
        placeholderText: "Что нужно сделать?"
        foreground: form.foreground
        font.family: form.fontFamily
        onTextChanged: form.localError = ""
        Keys.onPressed: function(event) { if (event.key === Qt.Key_Return || event.key === Qt.Key_Enter) form.commit(); else if (event.key === Qt.Key_Escape) form.cancelled() }
      }
      Dropdown {
        visible: form.tasklists.length > 1 && !form.editing
        width: parent.width
        label: "Список"
        value: form.selectedListId
        foreground: form.foreground
        fontFamily: form.fontFamily
        options: {
          var out = []
          var lists = form.tasklists || []
          for (var i = 0; i < lists.length; i++) out.push({ value: lists[i].id, label: lists[i].title || lists[i].id })
          return out
        }
        onChanged: function(v) { form.selectedListId = v }
      }
      Row {
        width: parent.width
        spacing: Style.space(8)
        ClockDateField {
          id: dueDate
          foreground: form.foreground
          fontFamily: form.fontFamily
          todayKey: form.todayKey
          weekStart: form.weekStart
          placeholder: "Без срока"
        }
        PanelActionButton {
          visible: dueDate.value !== ""
          anchors.top: parent.top
          anchors.topMargin: Math.max(0, Math.round((Style.spacing.controlHeight - size) / 2))
          iconText: "󰅖"
          tooltipText: "Убрать срок"
          foreground: form.foreground
          fontFamily: form.fontFamily
          onClicked: dueDate.clear()
        }
      }
      Row {
        width: parent.width
        spacing: Style.space(6)
        Button { text: "Отмена"; enabled: !form.busy; foreground: form.foreground; fontFamily: form.fontFamily; onClicked: form.cancelled() }
        Button { id: addButton; text: form.busy ? "Сохранение…" : (form.editing ? "Сохранить" : "Добавить"); enabled: !form.busy; foreground: form.foreground; fontFamily: form.fontFamily; onClicked: form.commit() }
      }
      Text { visible: (form.localError || form.errorText) !== ""; width: parent.width; text: form.localError || form.errorText; textFormat: Text.PlainText; color: Commons.Color.urgent; font.family: form.fontFamily; font.pixelSize: Style.font.caption; wrapMode: Text.WordWrap; elide: Text.ElideRight }
    }
  }
}
