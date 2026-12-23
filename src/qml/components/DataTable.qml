import QtQuick
import QtQuick.Controls

// A table of a ListModel with the parts of the Qt Quick Controls 1 TableView the viewer uses:
// TableColumn children, single row selection (selection, currentRow), itemDelegate and rowDelegate.
// A delegate reads the cell or row from its styleData property: row, column, role, value,
// selected, alternate, textColor and elideMode.
FocusScope {
    id: table

    property alias model: listView.model
    property Component itemDelegate: defaultItemDelegate
    property Component rowDelegate: null
    property int defaultRowHeight: 22
    property int headerHeight: 22
    property int currentRow: -1
    readonly property int rowCount: listView.count
    property var columns: []
    property var columnWidths: []
    property alias selection: selectionData

    signal clicked(int row)
    signal doubleClicked(int row)
    signal activated(int row)

    function positionViewAtRow(row, mode) {
        listView.positionViewAtIndex(row, mode);
    }

    function selectOnly(row) {
        selection.clear();
        selection.select(row);
        currentRow = row;
    }

    // the same functions as the selection of the old TableView
    QtObject {
        id: selectionData

        property var items: []
        property int count: items.length

        signal selectionChanged()

        function clear() {
            if (items.length > 0) {
                items = [];
            }
        }
        function select(row) {
            if (row < 0 || items.indexOf(row) !== -1) {
                return;
            }
            var newItems = items.slice();
            newItems.push(row);
            items = newItems;
        }
        function deselect(first, last) {
            var newItems = [];
            for (var i = 0; i < items.length; i++) {
                if (items[i] < first || items[i] > last) {
                    newItems.push(items[i]);
                }
            }
            items = newItems;
        }
        function forEach(callback) {
            items.slice().sort(function(a, b) { return a - b; }).forEach(callback);
        }
        function contains(row) {
            return items.indexOf(row) !== -1;
        }

        onItemsChanged: selectionChanged()
    }

    // all TableColumn children, also the hidden ones
    property var allColumns: []

    function updateColumns() {
        var found = [];
        var widths = [];
        for (var i = 0; i < allColumns.length; i++) {
            if (allColumns[i].visible) {
                found.push(allColumns[i]);
                widths.push(allColumns[i].width);
            }
        }
        columns = found;
        columnWidths = widths;
    }

    Component.onCompleted: {
        var found = [];
        for (var i = 0; i < resources.length; i++) {
            var object = resources[i];
            if (object.isTableColumn === true) {
                found.push(object);
                // several columns change together (e.g. the manual values): rebuild the rows once
                object.visibleChanged.connect(function() { Qt.callLater(updateColumns); });
            }
        }
        allColumns = found;
        updateColumns();
    }

    Component {
        id: defaultItemDelegate

        Item {
            property var styleData: ({})

            Text {
                anchors.left: parent.left
                anchors.right: parent.right
                anchors.margins: 4
                anchors.verticalCenter: parent.verticalCenter
                text: (styleData.value === undefined || styleData.value === null) ? "" : styleData.value
                color: styleData.textColor
                elide: styleData.elideMode
            }
        }
    }

    Rectangle {
        anchors.fill: parent
        color: "#fff"
        border.color: "#bbb"
    }

    ListView {
        id: listView

        anchors.fill: parent
        anchors.margins: 1
        clip: true
        focus: true
        boundsBehavior: Flickable.StopAtBounds
        flickableDirection: Flickable.AutoFlickDirection
        headerPositioning: ListView.OverlayHeader
        contentWidth: {
            var sum = 0;
            for (var i = 0; i < table.columnWidths.length; i++) {
                sum += table.columnWidths[i];
            }
            return Math.max(width, sum);
        }
        // room for the horizontal scroll bar under the last row
        bottomMargin: horizontalBar.policy === ScrollBar.AlwaysOn ? horizontalBar.height : 0
        ScrollBar.horizontal: ScrollBar {
            id: horizontalBar
            policy: listView.contentWidth > listView.width ? ScrollBar.AlwaysOn : ScrollBar.AlwaysOff
        }
        ScrollBar.vertical: ScrollBar {}

        Keys.onUpPressed: {
            if (table.currentRow > 0) {
                table.selectOnly(table.currentRow - 1);
                listView.positionViewAtIndex(table.currentRow, ListView.Contain);
            }
        }
        Keys.onDownPressed: {
            if (table.currentRow < listView.count - 1) {
                table.selectOnly(table.currentRow + 1);
                listView.positionViewAtIndex(table.currentRow, ListView.Contain);
            }
        }
        Keys.onReturnPressed: {
            if (table.currentRow >= 0) {
                table.activated(table.currentRow);
            }
        }

        header: Rectangle {
            z: 2
            width: listView.contentWidth
            height: table.headerHeight
            color: "#eee"

            Row {
                height: parent.height

                Repeater {
                    model: table.columns

                    Item {
                        id: headerCell

                        required property var modelData
                        required property int index

                        width: table.columnWidths[index]
                        height: parent.height

                        Text {
                            anchors.left: parent.left
                            anchors.right: parent.right
                            anchors.margins: 4
                            anchors.verticalCenter: parent.verticalCenter
                            text: headerCell.modelData.title
                            elide: Text.ElideRight
                        }

                        Rectangle {
                            anchors.right: parent.right
                            width: 1
                            height: parent.height
                            color: "#ccc"
                        }

                        // drag the right edge to change the width of the column
                        MouseArea {
                            anchors.right: parent.right
                            width: 6
                            height: parent.height
                            cursorShape: Qt.SplitHCursor
                            property real pressX: 0
                            property int pressWidth: 0
                            onPressed: (mouse) => {
                                pressX = mapToItem(table, mouse.x, 0).x;
                                pressWidth = headerCell.width;
                            }
                            onPositionChanged: (mouse) => {
                                var widths = table.columnWidths.slice();
                                widths[headerCell.index] = Math.max(20, pressWidth + mapToItem(table, mouse.x, 0).x - pressX);
                                table.columnWidths = widths;
                            }
                        }
                    }
                }
            }
        }

        delegate: Item {
            id: rowItem

            required property int index
            required property var model
            property bool selected: table.selection.contains(index)

            width: listView.contentWidth
            height: (rowHolder.item && rowHolder.item.height > 0) ? rowHolder.item.height : table.defaultRowHeight

            Rectangle {
                anchors.fill: parent
                visible: table.rowDelegate === null
                color: rowItem.selected ? "#0077cc" : (rowItem.index % 2 === 1 ? "#f5f5f5" : "#fff")
            }

            MouseArea {
                anchors.fill: parent
                onClicked: {
                    listView.forceActiveFocus();
                    table.selectOnly(rowItem.index);
                    table.clicked(rowItem.index);
                }
                onDoubleClicked: {
                    table.doubleClicked(rowItem.index);
                    table.activated(rowItem.index);
                }
            }

            // the delegates get their styleData before their bindings are evaluated
            Item {
                id: rowHolder

                property Item item: null

                width: parent.width
                Component.onCompleted: {
                    if (table.rowDelegate === null) {
                        return;
                    }
                    var data = function() {
                        return {
                            "row": rowItem.index,
                            "selected": rowItem.selected,
                            "alternate": rowItem.index % 2 === 1
                        };
                    };
                    item = table.rowDelegate.createObject(rowHolder, { "styleData": data() });
                    item.styleData = Qt.binding(data);
                    item.width = Qt.binding(function() { return rowHolder.width; });
                }
            }

            Row {
                height: parent.height

                Repeater {
                    model: table.columns

                    Item {
                        id: cell

                        required property var modelData
                        required property int index

                        width: table.columnWidths[index]
                        height: parent.height
                        Component.onCompleted: {
                            var data = function() {
                                return {
                                    "row": rowItem.index,
                                    "column": cell.index,
                                    "role": cell.modelData.role,
                                    "value": rowItem.model[cell.modelData.role],
                                    "selected": rowItem.selected,
                                    "alternate": rowItem.index % 2 === 1,
                                    "textColor": rowItem.selected ? "#fff" : "#000",
                                    "elideMode": Text.ElideRight
                                };
                            };
                            var item = table.itemDelegate.createObject(cell, { "styleData": data() });
                            item.styleData = Qt.binding(data);
                            item.width = Qt.binding(function() { return cell.width; });
                            item.height = Qt.binding(function() { return cell.height; });
                        }
                    }
                }
            }
        }
    }
}
