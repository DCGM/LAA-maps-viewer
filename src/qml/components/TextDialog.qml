import QtQuick
import QtQuick.Controls

Dialog {
    id: dialog

    property alias question: questionText.text
    property alias text: textField.text

    standardButtons: Dialog.Ok
    width: 500
    modal: true
    anchors.centerIn: Overlay.overlay

    Column {
        width: parent.width
        spacing: 10

        NativeText {
            id: questionText

            width: parent.width
        }

        TextField {
            id: textField

            width: parent.width
            onAccepted: {
                dialog.accept();
            }
        }

    }

}
