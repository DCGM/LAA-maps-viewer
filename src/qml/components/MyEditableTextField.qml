import QtQuick
import QtQuick.Controls

TextField {
    id: textField

    property int mwidth
    property int mheight

    readOnly: false
    color: "black"

    background: Rectangle {
        implicitWidth: mwidth
        implicitHeight: mheight
        radius: 2
        border.color: textField.activeFocus ? "#0077cc" : "gray"
        border.width: 1
    }

}
