import QtQuick
import "functions.js" as F
import QtQuick.Controls
import "./components"

Item {
    id: delegate
    property variant comboModel
    property var styleData: ({})

    anchors.fill: parent;

    signal changeModel(int row, string role, variant value);
    signal selectRow(int row);
    signal showContestnatEditForm();

    NativeText {
        width: parent.width
        anchors.margins: 4
        anchors.left: parent.left
        anchors.top: parent.top
        anchors.bottom: parent.bottom
        elide: styleData.elideMode
        text: (styleData.value !== undefined) ? styleData.value : ""
        color: styleData.textColor
        font.bold: styleData.role === "classOrder" && ( text === "1" )

        verticalAlignment: Text.AlignVCenter
        horizontalAlignment: styleData.role === "scorePoints1000" ? Text.AlignHCenter : Text.AlignLeft;

        visible: (styleData.role === "name" ||
                  styleData.role === "category" ||
                  styleData.role === "classify" ||
                  styleData.role === "aircraftRegistration" ||
                  styleData.role === "scorePoints" ||
                  styleData.role === "tgScoreSum" ||
                  (styleData.role === "scorePoints1000" && styleData.value !== -1) ||
                  (styleData.role === "classOrder" && styleData.value !== -1))

        MouseArea {
            id: mMouseArea
            anchors.fill: parent
            visible: parent.visible;
            acceptedButtons: Qt.LeftButton | Qt.RightButton

            Timer{
                id:timer
                interval: 200
                onTriggered: {
                    console.log("mMouseArea.timer.triggered()")
                    mMouseArea.singleClick()
                }
            }

            onClicked: (mouse) => {
                if(mouse.button === Qt.LeftButton) {
                    if(timer.running) {
                        dblClick();
                        timer.stop();
                    }
                    else {
                        timer.restart();
                    }
                }
                else {

                    // update contestant dialog
                    updateContestantMenu.row = styleData.row;
                    updateContestantMenu.showMenu();

                    selectRow(styleData.row);
                }
            }

            function singleClick(){

                selectRow(styleData.row);
            }
            function dblClick(){

                updateContestantMenu.row = styleData.row;
                showContestnatEditForm();
            }
        }
    }


    Loader { // Initialize text editor lazily to improve performance
        id: loaderCombobox
        //            anchors.fill: parent
        anchors.left: parent.left
        anchors.verticalCenter: parent.verticalCenter

        anchors.margins: 4
        Connections {
            target: loaderCombobox.item

            function onCategorySelected(newVal) {
                changeModel(styleData.row, styleData.role, newVal)
            }

            function onClassifyChanged(index) {
                changeModel(styleData.row, styleData.role, index)
            }

            function onComboBoxSelected() {
                selectRow(styleData.row);
            }
        }

        sourceComponent: (styleData.role === "classify" ? contestantClassifyComboComponent :
                         (styleData.role === "category" ? contestantCattegoryComboComponent : null))

        Component {
            id: contestantClassifyComboComponent
            ComboBox {
                id: crewClassifyCombo
                width: loaderCombobox.parent.width - 10;

                signal categorySelected(string newVal);
                signal classifyChanged(int index);
                signal comboBoxSelected();

                model: scoreListClassifyListModel
                textRole: "classify"
                // the list of the popup is made when it opens, not for every row of the table
                popup.contentItem: ListView {
                    clip: true
                    implicitHeight: contentHeight
                    model: crewClassifyCombo.popup.visible ? crewClassifyCombo.delegateModel : null
                    currentIndex: crewClassifyCombo.highlightedIndex
                    highlightRangeMode: ListView.ApplyRange
                    highlightMoveDuration: 0
                    ScrollBar.vertical: ScrollBar {}
                }
                currentIndex: styleData.value === -1 ? 0 : styleData.value

                // only a choice of the user: a new or reused row must not write its value
                onActivated: (index) => {
                    classifyChanged(index);
                }
            }
        }

        Component {
            id: contestantCattegoryComboComponent
            ComboBox {
                id: crewCategoryCombo
                width: loaderCombobox.parent.width - 10;

                signal categorySelected(string newVal);
                signal classifyChanged(int index);
                signal comboBoxSelected();

                enabled: currentText !== "-"
                model: competitionClassModel
                textRole: "text"
                currentIndex: getClassIndex(styleData.value);
                // the list of the popup is made when it opens, not for every row of the table
                popup.contentItem: ListView {
                    clip: true
                    implicitHeight: contentHeight
                    model: crewCategoryCombo.popup.visible ? crewCategoryCombo.delegateModel : null
                    currentIndex: crewCategoryCombo.highlightedIndex
                    highlightRangeMode: ListView.ApplyRange
                    highlightMoveDuration: 0
                    ScrollBar.vertical: ScrollBar {}
                }

                property int prevIndex: -1

                onActivated: {

                    prevIndex = currentIndex;
                    comboBoxSelected();
                }

                onCurrentTextChanged: {

                    if (currentIndex === 0 && prevIndex !== -1) {
                        currentIndex = prevIndex;
                    }

                    if (currentIndex > 0) {
                        categorySelected(currentText);
                    }
                }

            }

        }
    }

    Loader {
        id: loaderFilenameButton
        anchors.left: parent.left
        anchors.verticalCenter: parent.verticalCenter

        anchors.margins: 4
        sourceComponent: styleData.role === "filename" ? filenameButton : null;


        Component {
            id: filenameButton
            Button {
                width: delegate.width - 10;
                height: delegate.height - 4;
                text: (styleData.value !== undefined) ? styleData.value : ""
//                enabled: styleData.value >= 0
                onClicked: {
                    igcChooseDialog.crow = styleData.row;
                    igcChooseDialog.show();
                }
            }
        }

    }


    //editbox

    Loader { // Initialize text editor lazily to improve performance
        id: loaderTextEdit
        anchors.left: parent.left
        anchors.right: parent.right
        anchors.verticalCenter: parent.verticalCenter

        anchors.margins: 4
        Connections {
            target: loaderTextEdit.item
            function onNewValue(value) {

                switch (styleData.role) {

                    case "startTime":
                        changeModel(styleData.row, styleData.role, value)
                        break;

                    case "speed":
                        changeModel(styleData.row, styleData.role, parseInt(value))
                        break;

                    case "markersOk":
                    case "markersNok":
                    case "markersFalse":
                    case "photosOk":
                    case "photosNok":
                    case "photosFalse":
                    case "landingScore":
                        changeModel(styleData.row, styleData.role, parseInt(value, 10))
                        break;

                    default:
                        changeModel(styleData.row, styleData.role, value)
                        break;
                }

            }
        }


        sourceComponent:
            (
                styleData.role !== "name" &&
                styleData.role !== "filename" &&
                styleData.role !== "category" &&
                styleData.role !== "classify" &&
                styleData.role !== "tgScoreSum" &&
                styleData.role !== "scorePoints" &&
                styleData.role !== "scorePoints1000" &&
                styleData.role !== "contestant" &&
                styleData.role !== "aircraftRegistration" &&
                styleData.role !== "classOrder"
             ) //&& (styleData.selected)
            ? (styleData.role === "speed" ? igcListSpeed :
               (F.manualValueRoles.indexOf(styleData.role) !== -1 ? manualValueInput : igcListStartTime)) : null

        // markers, photos and landing points from the sheets of the other referees; the typed value replaces the old one
        Component {
            id: manualValueInput

            NativeTextInput {
                id: textinput
                validator: IntValidator{bottom: 0; top: 9999;}
                signal newValue(string value);

                color: styleData.textColor
                text: getTextForRole(styleData.row, styleData.role, styleData.value);

                onActiveFocusChanged: {
                    if (activeFocus) {
                        selectAll();
                    }
                }

                onAccepted: {
                    newValue(text);
                }

                MouseArea {
                    anchors.fill: parent
                    onClicked: {
                        textinput.forceActiveFocus()
                    }
                }
            }
        }

        Component {
            id: igcListSpeed

            NativeTextInput {
                id: textinput
                validator: IntValidator{bottom: 1; top: 999;}
                signal newValue(string value);

                color: styleData.textColor
                text: getTextForRole(styleData.row, styleData.role, styleData.value);

                onAccepted: {
                    newValue(text);
                }

                MouseArea {
                    id: mouseArea
                    anchors.fill: parent
                    hoverEnabled: true
                    onClicked: {
                        textinput.forceActiveFocus()
                    }
                }
            }
        }

        Component {
            id: igcListStartTime

            NativeTextInput {
                id: textinput
                signal newValue(string value);

                property string prevVal: "";

                color: styleData.textColor
                text: getTextForRole(styleData.row, styleData.role, styleData.value);

                onAccepted: {

                    var sec = F.timeToUnix(text);
                    if (sec <= 0) {
                        text = prevVal;
                    } else {
                        newValue(F.addTimeStrFormat(F.subUtcFromTime(sec, applicationWindow.utc_offset_sec)));
                    }
                }

                onActiveFocusChanged: {

                    if (focus) {
                        prevVal = text;
                    }
                }

                MouseArea {
                    id: mouseArea
                    anchors.fill: parent
                    hoverEnabled: true
                    onClicked: {
                        textinput.forceActiveFocus()
                    }
                }
            }
        }
    }

    function getTextForRole(row, role, value) {

        if (row < 0) {
            return "";
        }

        var show = value;

        switch(role) {

            case "speed":

                if (value < 0)
                    show = "";
                break;
            case "startTime":               
                show = F.addTimeStrFormat(F.addUtcToTime(F.timeToUnix(value), applicationWindow.utc_offset_sec));
                break;
            default:
                break;

        }

        return show;
    }
}
