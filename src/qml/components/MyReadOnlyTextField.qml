import QtQuick
import QtQuick.Controls

TextField {
    property int mwidth
    property int mheight

    readOnly: true
    color: "black"

    background: Rectangle {
        implicitWidth: mwidth
        implicitHeight: mheight
        radius: 2
        border.color: "gray"
        border.width: 1
        color: "#DCDCDC"
    }

}
