import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
ApplicationWindow {

    id: dateDialog
    width: 320
    height: 320
    visible: false
    //"Choose date window"
    title: qsTr("calendar")
    modality: Qt.ApplicationModal

    signal accepted(string date);


    Rectangle {

        id: calendarRow
        anchors.margins: 10
        anchors.left: parent.left;
        anchors.right: parent.right
        anchors.top: parent.top
        anchors.bottom: actionButtons.top

        // Qt 6 has no Calendar: a month grid with the previous and next month buttons
        Item {

            id: calendar
            anchors.fill: parent

            property date selectedDate: new Date()

            signal doubleClicked()

            onDoubleClicked: {

                dateDialog.accepted(calendar.selectedDate.toLocaleDateString(Qt.locale(),"yyyy-MM-dd"));
                dateDialog.close();
            }

            RowLayout {
                id: monthRow
                anchors.left: parent.left
                anchors.right: parent.right

                Button {
                    text: "<"
                    onClicked: {
                        grid.month = (grid.month + 11) % 12;
                        if (grid.month === 11) {
                            grid.year--;
                        }
                    }
                }
                Label {
                    Layout.fillWidth: true
                    horizontalAlignment: Text.AlignHCenter
                    text: grid.title
                }
                Button {
                    text: ">"
                    onClicked: {
                        grid.month = (grid.month + 1) % 12;
                        if (grid.month === 0) {
                            grid.year++;
                        }
                    }
                }
            }

            DayOfWeekRow {
                id: dayNames
                anchors.top: monthRow.bottom
                anchors.left: parent.left
                anchors.right: parent.right
                locale: grid.locale
            }

            MonthGrid {
                id: grid
                anchors.top: dayNames.bottom
                anchors.left: parent.left
                anchors.right: parent.right
                anchors.bottom: parent.bottom
                month: calendar.selectedDate.getMonth()
                year: calendar.selectedDate.getFullYear()

                delegate: Rectangle {
                    required property var model

                    color: (model.year === calendar.selectedDate.getFullYear() && model.month === calendar.selectedDate.getMonth() && model.day === calendar.selectedDate.getDate()) ? "#0077cc" : "transparent"
                    radius: 2

                    Text {
                        anchors.centerIn: parent
                        text: model.day
                        opacity: model.month === grid.month ? 1 : 0.4
                        color: parent.color == "#0077cc" ? "#fff" : "#000"
                    }

                    MouseArea {
                        anchors.fill: parent
                        onClicked: calendar.selectedDate = model.date
                        onDoubleClicked: {
                            calendar.selectedDate = model.date;
                            calendar.doubleClicked();
                        }
                    }
                }
            }
        }
    }

    Row {
        id: actionButtons;
        anchors.bottom: parent.bottom
        anchors.right: parent.right
        anchors.margins: 10
        spacing: 10;

        Button {
            //% "Ok"
            text: qsTrId("path-configuration-ok-button")
            focus: true;
            highlighted: true;
            onClicked: {

                dateDialog.accepted(calendar.selectedDate.toLocaleDateString(Qt.locale(),"yyyy-MM-dd"));
                dateDialog.close();
            }
        }

        Button {
            //% "Cancel"
            text: qsTrId("path-configuration-ok-cancel")
            onClicked: {

                dateDialog.close();
            }
        }
    }
}
