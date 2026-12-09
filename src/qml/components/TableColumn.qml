import QtQuick

// A column of DataTable: the model role it shows, its header title and width.
QtObject {
    property bool isTableColumn: true
    property string role: ""
    property string title: ""
    property int width: 160
}
