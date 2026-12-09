import QtQuick
import QtQuick.Controls

// The parts of the Controls 1 TabView the viewer uses: Tab children with a title, currentIndex, count
// and getTab(). The current tab is the visible one; code may also show a tab by its visible property.
Item {
    id: tabView

    default property alias tabs: pages.data
    property int currentIndex: 0
    readonly property int count: pages.children.length

    function getTab(index) {
        return pages.children[index];
    }

    function showCurrent() {
        for (var i = 0; i < pages.children.length; i++) {
            pages.children[i].visible = (i === currentIndex);
        }
    }

    onCurrentIndexChanged: showCurrent()
    Component.onCompleted: showCurrent()

    TabBar {
        id: tabBar

        anchors.left: parent.left
        anchors.right: parent.right
        anchors.top: parent.top
        currentIndex: tabView.currentIndex

        Repeater {
            model: pages.children

            TabButton {
                required property var modelData
                required property int index

                text: modelData.title
                enabled: modelData.enabled
                onClicked: tabView.currentIndex = index
            }
        }
    }

    Rectangle {
        anchors.left: parent.left
        anchors.right: parent.right
        anchors.top: tabBar.bottom
        anchors.bottom: parent.bottom
        color: "transparent"
        border.color: "#bbb"

        Item {
            id: pages

            anchors.fill: parent
            anchors.margins: 1
        }
    }
}
