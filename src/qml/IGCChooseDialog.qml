import QtQuick
import QtQuick.Controls
import QtQuick.Dialogs
import QtQuick.Layouts
import "functions.js" as F
import "./components"

ApplicationWindow {
    id: igcChooseDialog;
    modality: Qt.ApplicationModal
    width: 900;
    height: 700;

    //% "Choose IGC File"
    title: qsTrId("igc-choose-dialog");
    property variant datamodel; // igcFolderModel
    property variant cm; // contestantsListModel
    property int crow;
    property int lateSelect

    ListModel {
        id: fileContestantPairModel
    }

    signal choosenFilename(string filename, string filePath);

    property string selectedFilename
    property int nextFile: 0

    function folderModelChanged() {

        if (datamodel === undefined) {
            return;
        }

        if (cm === undefined) {
            return;
        }

        // the hidden chooser reads the files when it opens
        if (!visible) {
            return;
        }

        var cmItem = cm.get(crow); // contestant from contestant Table

        selectedFilename = cmItem === undefined ? "" : cmItem.filename; //

        lateSelect = -1;
        fileContestantPairModel.clear();
        nextFile = 0;
        fillTimer.restart();
    }

    onVisibleChanged: {
        if (visible) {
            folderModelChanged();
        } else {
            fillTimer.stop();
        }
    }

    // the files are read a few at a time, so that the windows stay responsive while a long list loads
    Timer {
        id: fillTimer
        interval: 1
        repeat: true
        onTriggered: {
            var start = Date.now();
            while (nextFile < datamodel.count && Date.now() - start < 50) {
                appendFile(nextFile);
                nextFile++;
            }
            if (nextFile >= datamodel.count) {
                stop();
            }
        }
    }

    function appendFile(i) {
        var filename = datamodel.get(i, "fileName");
        var filepath = datamodel.get(i, "filePath");
        var matchCount = 0;
        var contestant = "";
        var fixFirst = "00:00:00"
        var fixLast = "00:00:00"
        var fixCount = 0;
        for (var j = 0; j < cm.count; j++) {
            var item = cm.get(j);
            if (item.filename === filename) {
                contestant = contestant + item.name + " ";
                matchCount++;
            }
        }
        var loaded = igc_helper.load(filepath, "00:00:00", false);
        fixCount = igc_helper.count;
        if (!loaded) {
            //% "Cannot read"
            fixFirst = qsTrId("IGC-Choose-dialog-cannot-read");
            fixLast = "";
        } else if (fixCount === 0) {
            fixFirst = "";
            fixLast = "";
        } else {
            fixFirst = igc_helper.get(0).time
            fixFirst = F.addTimeStrFormat(F.addUtcToTime(F.timeToUnix(fixFirst), applicationWindow.utc_offset_sec));
            fixLast = igc_helper.get(fixCount - 1).time
            fixLast = F.addTimeStrFormat(F.addUtcToTime(F.timeToUnix(fixLast), applicationWindow.utc_offset_sec));
        }

        fileContestantPairModel.append
                ({
                     "filepath" : filepath,
                     "filename" : filename,
                     "contestant" : contestant,
                     "matchCount" : matchCount,
                     "fixFirst": fixFirst,
                     "fixLast": fixLast,
                     "fixCount": fixCount,
                     "date": igc_helper.date.toLocaleDateString(Qt.locale(locale), Locale.ShortFormat),
                     "altimeterSetting": igc_helper.altimeterSetting,
                     "competitionClass": igc_helper.competitionClass,
                     "competitionId": igc_helper.competitionId,
                     "manufacturer": igc_helper.manufacturer,
                     "frType": igc_helper.frType,
                     "gliderId": igc_helper.gliderId,
                     "gps": igc_helper.gps,
                     "pilot": igc_helper.pilot,
                 })

        if (filename === selectedFilename) {
            lateSelect = i;
        }
    }

    Component.onCompleted: {
        datamodel.countChanged.connect(folderModelChanged); // FolderListModel
        crowChanged.connect(folderModelChanged); // index of row in ContestantTable
        selectionTableView.rowCountChanged.connect(doLateSelect);
        selectionTableView.modelChanged.connect(doLateSelect);
        lateSelectChanged.connect(doLateSelect);
    }


    function doLateSelect() {

        if (lateSelect === -1) {
            selectionTableView.selection.clear();
            selectionTableView.currentRow = -1;
            selectionTableView.positionViewAtRow(0, ListView.Contain)
            return;
        }

        if (selectionTableView.rowCount > lateSelect) {

            selectionTableView.selection.clear();
            selectionTableView.selection.select(lateSelect);
            selectionTableView.currentRow = lateSelect;
            selectionTableView.positionViewAtRow(lateSelect, ListView.Contain)

            //console.log("doen for " + lateSelect + "    " + selectionTableView.rowCount + " " + selectionTableView.currentRow)
        }
    }


    DataTable {
        id: selectionTableView;
        anchors.top: parent.top
        anchors.left: parent.left;
        anchors.right: parent.right;
        anchors.bottom: actionButtons.top;
        anchors.margins: 10

        signal selectRow(int row);

        model: fileContestantPairModel;
        TableColumn {
            //% "Filename"
            title: qsTrId("IGC-Choose-dialog-filename")
            role: "filename"
            width: 250
        }
        TableColumn {
            //% "Contestant"
            title: qsTrId("IGC-Choose-dialog-contestant")
            role: "contestant"
            width: 300
        }
        TableColumn {
            //% "Crew count"
            title: qsTrId("IGC-Choose-dialog-match-count")
            role: "matchCount"
            width: 40
        }
        TableColumn {
            //% "First fix"
            title: qsTrId("IGC-Choose-dialog-fix-first")
            role: "fixFirst"
            width: 80
        }
        TableColumn {
            //% "Last fix"
            title: qsTrId("IGC-Choose-dialog-fix-last")
            role: "fixLast"
            width: 80
        }
        TableColumn {
            //% "Count of fixes"
            title: qsTrId("IGC-Choose-dialog-fix-count")
            role: "fixCount"
            width: 80
        }

        TableColumn {
            //% "Date"
            title: qsTrId("IGC-Choose-dialog-date")
            role: "date"
            width: 80
        }

        TableColumn {
            //% "Pilot"
            title: qsTrId("IGC-Choose-dialog-pilot")
            role: "pilot"
            width: 80
        }
        TableColumn {
            //% "Altimeter Setting"
            title: qsTrId("IGC-Choose-dialog-altimeterSetting")
            role: "altimeterSetting"
            width: 80
        }

        TableColumn {
            //% "competitionClass"
            title: qsTrId("IGC-Choose-dialog-competitionClass")
            role: "competitionClass"
            width: 80
        }

        TableColumn {
            //% "competitionId"
            title: qsTrId("IGC-Choose-dialog-competitionId")
            role: "competitionId"
            width: 80
        }
        TableColumn {
            //% "manufacturer"
            title: qsTrId("IGC-Choose-dialog-manufacturer")
            role: "manufacturer"
            width: 80
        }

        TableColumn {
            //% "frType"
            title: qsTrId("IGC-Choose-dialog-frType")
            role: "frType"
            width: 80
        }
        TableColumn {
            //% "gliderId"
            title: qsTrId("IGC-Choose-dialog-gliderId")
            role: "gliderId"
            width: 80
        }
        TableColumn {
            //% "gps"
            title: qsTrId("IGC-Choose-dialog-gps")
            role: "gps"
            width: 80
        }


        onDoubleClicked: {

            var found = false;

            selectionTableView.selection.forEach(function(rowIndex) {
                var filename = datamodel.get(rowIndex, "fileName");
                var filePath = datamodel.get(rowIndex, "filePath");
                choosenFilename(filename, filePath)
                found = true;
                return;

            });

            if (!found) {
                choosenFilename("","");
            }

            folderModelChanged();
        }
    }
    /// Action Buttons
    Row {
        id: actionButtons;
        anchors.bottom: parent.bottom
        anchors.right: parent.right
        anchors.margins: 10
        spacing: 10;

        Button {
            //% "Ok"
            text: qsTrId("IGC-Choose-Dialog-ok")
            focus: true;
            highlighted: true;
            onClicked: {
                if (datamodel === undefined) {
                    return;
                }

                var found = false;

                selectionTableView.selection.forEach(function(rowIndex) {
                    var filename = datamodel.get(rowIndex, "fileName");
                    var filePath = datamodel.get(rowIndex, "filePath");
                    choosenFilename(filename, filePath)
                    found = true;
                    return;

                });

                if (!found) {
                    choosenFilename("","");
                }

                igcChooseDialog.close();
                folderModelChanged();
            }
        }

        Button {
            //% "None"
            text: qsTrId("IGC-Choose-Dialog-deselect")
            onClicked: {
                choosenFilename("", "");
                igcChooseDialog.close();

                folderModelChanged();
            }
        }

        Button {
            //% "Close"
            text: qsTrId("IGC-Choose-Dialog-cancel")
            onClicked: {
                igcChooseDialog.close();
            }
        }
    }
}
