import QtQuick

// A page of TabView: loads its content when it is shown for the first time, as the Controls 1 Tab.
Loader {
    id: tab

    property string title
    default property alias component: tab.sourceComponent

    anchors.fill: parent
    active: false
    visible: false
    onVisibleChanged: {
        if (visible) {
            active = true;
        }
    }
}
