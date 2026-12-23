import QtQuick

// A column of DataTable: the model role it shows, its header title, width and visibility.
QtObject {
    property bool isTableColumn: true
    property string role: ""
    property string title: ""
    property int width: 160
    property bool visible: true
}
