import QtQuick
import QtQuick.Controls
import QtQuick.Dialogs
import QtQuick.Layouts
import "functions.js" as F
import cz.mlich
Item {

    id: resultsUploader
    property string trackFileName: "track.json";
    property var csvFilesToExport: ["results.csv", "tucek.csv", "tucek-settings.csv", "posadky.csv", "tucek.json"];

    property variant filesToUpload: [];
    property int filesToUploadIterator: 0;

    property string api_key_value: config.get("api_key", "");

    property int destinationCompetitionId;

    property string fileUploadURL: pathConfiguration.base_url + "/competitionFilesAjax.php"

    Component.onCompleted: {
        api_key_value = config.get("api_key", "");
    }

    MessageDialog {

         id: errMessageDialog
         buttons: MessageDialog.Cancel

         signal showDialog();

         onShowDialog: {

             if(uploaderDialog.visible)
                open();
         }

         onButtonClicked: (button, role) => {

            filesToUpload = [];
            visible = false;
            resultsUploader.visible = false;
         }
     }

    // create list of files to upload
    function getFilesToUploadList() {

        filesToUpload = [];
        filesToUploadIterator = 0;
        var i = 0;

        // track file
        var trackFileUrlArray = pathConfiguration.trackFile.split("/");

        // rename track file name to defined name: resultsUploaderComponent.trackFileName
        if(trackFileUrlArray[trackFileUrlArray.length - 1] !== resultsUploaderComponent.trackFileName) {

            trackFileUrlArray[trackFileUrlArray.length - 1] = resultsUploaderComponent.trackFileName;
            file_reader.copy_file(Qt.resolvedUrl(pathConfiguration.trackFile), Qt.resolvedUrl(trackFileUrlArray.join("/")));
        }
        filesToUpload.push({"fileUrl": trackFileUrlArray.join("/"), "fileName": resultsUploaderComponent.trackFileName});

        // csv files: csvFilesToExport
        for (i = 0; i < csvFilesToExport.length; i++) {

            if (file_reader.file_exists(Qt.resolvedUrl(pathConfiguration.resultsFolder + "/" + csvFilesToExport[i]))) {
                filesToUpload.push({"fileUrl": pathConfiguration.resultsFolder + "/" + csvFilesToExport[i], "fileName": csvFilesToExport[i]});
            }
        }

        // igc files
        for (i = 0; i < igcFolderModel.count; i++) {

            filesToUpload.push({"fileUrl": Qt.resolvedUrl(igcFolderModel.get(i, "fileUrl")), "fileName": igcFolderModel.get(i, "fileName")});
        }

        // html files
        for (i = 0; i < contestantsListModel.count; i++) {

            var contestant = contestantsListModel.get(i);
            var fileName = F.getContestantResultFileName(contestant.name, contestant.category);

            if (contestant.scorePoints !== -1 && file_reader.file_exists(pathConfiguration.resultsFolder + "/"+ fileName + ".html")) {
                filesToUpload.push({"fileUrl": pathConfiguration.resultsFolder + "/" + fileName + ".html", "fileName": fileName + ".html"});
            }
        }

        return filesToUpload;
    }

    function uploadResults(id) {

        api_key_value = config.get("api_key", "");
        // remove all files and inti upload
        initCompetitionFileStorage(pathConfiguration.base_url + "/competitionFilesInit.php", id, api_key_value)
    }

    // init uploading procedure
    function uploadResultsFiles(id) {

        // get list of files to upload
        filesToUpload = getFilesToUploadList();

        destinationCompetitionId = id;

        if(filesToUpload.length > 0) {

            uploaderDialog.filesCount = filesToUpload.length;
            uploaderDialog.processedFiles = 0;
            uploaderDialog.filesListModelAlias.clear();

            uploaderDialog.show();

            var fileData = file_reader.read(filesToUpload[0].fileUrl);
            var api_key_value = config.get("api_key", "");

            // start uploading in another thread           
            uploader.sendFile(fileUploadURL, file_reader.toLocal(filesToUpload[0].fileUrl), destinationCompetitionId, api_key_value);
        }
    }

    function initCompetitionFileStorage(url, compId, api_key) {

        var http = new XMLHttpRequest();

        http.open("POST", url + "?id=" + compId + "&api_key=" + api_key, true);
        console.log("http request: " + url + "?id=" + compId)

        // set timeout
        var timer = Qt.createQmlObject("import QtQuick; Timer {interval: 5000; repeat: false; running: true;}", resultsUploader, "MyTimer");
        timer.triggered.connect(function(){
            console.log("initCompetitionFileStorage http.abort();")
            http.abort();
        });

        http.onreadystatechange = function() {

            var status;

            timer.running = false;

            console.log("initCompetitionFileStorage: readyState " + http.readyState + " status: "+ http.status + " " +http.statusText)

            if (http.readyState === XMLHttpRequest.DONE) {

                if (http.status === 200) {

                    try{

                        var response = JSON.parse(http.responseText);
                        if (response.status !== undefined) {
                            status = parseInt(response.status, 10);

                            // ok - init upload of files
                            if (status === 0) {
                                uploadResultsFiles(compId);
                            }
                            // competition read only
                            else if (status === 5) {

                                // Set and show error dialog
                                //% "Results upload error dialog title"
                                errMessageDialog.title = qsTrId("results-upload-readonly-error-dialog-title")
                                //% "Selected competition was already published and is currently in readonly mode. Please check the settings and try it again."
                                errMessageDialog.text = qsTrId("results-upload-readonly-error-dialog-text")
                                errMessageDialog.buttons = MessageDialog.Close
                                //errMessageDialog.showDialog();
                                errMessageDialog.open();
                            }
                            // err
                            else {

                                console.error("initCompetitionFileStorage: " + http.responseText)

                                // Set and show error dialog
                                //% "Results upload error dialog title"
                                errMessageDialog.title = qsTrId("results-upload-start-error-dialog-title")
                                //% "Unable to start the upload of the files. Please check the api key, destination competition and try it again."
                                errMessageDialog.text = qsTrId("results-upload-start-error-dialog-text")
                                errMessageDialog.buttons = MessageDialog.Close
                                //errMessageDialog.showDialog();
                                errMessageDialog.open();
                            }
                        }
                        // unknown err
                        else {

                            console.error("initCompetitionFileStorage: " + http.responseText)

                            // Set and show error dialog
                            //% "Results upload error dialog title"
                            errMessageDialog.title = qsTrId("results-upload-start-error-dialog-title")
                            //% "Unable to start the upload of the files. Please check the api key, destination competition and try it again."
                            errMessageDialog.text = qsTrId("results-upload-start-error-dialog-text")
                            errMessageDialog.buttons = MessageDialog.Close
                            //errMessageDialog.showDialog();
                            errMessageDialog.open();
                        }
                    } catch (e) {

                        console.error("initCompetitionFileStorage: parse failed" + e)
                    }
                }
                // Connection error
                else {

                    console.error("initCompetitionFileStorage http status: " + http.status + " " + http.statusText)

                    // Set and show error dialog
                    //% "Connection error dialog title"
                    errMessageDialog.title = qsTrId("results-upload-connection-error-dialog-title")
                    //% "Unable to connect to the server. Please check the network connection and try it again. %1"
                    errMessageDialog.text = qsTrId("results-upload-connection-error-dialog-text").arg(http.status + " " + http.statusText)
                    errMessageDialog.buttons = MessageDialog.Close
                    //errMessageDialog.showDialog();
                    errMessageDialog.open();
                }
            }
        }

        http.send()
    }


    function callUploadFinish(url, compId, api_key) {

        var http = new XMLHttpRequest();

        http.open("GET", url + "?id=" + compId + "&api_key=" + api_key, true);

        console.log("callUploadFinish: " + url + "?id=" + compId)

        // set timeout
        var timer = Qt.createQmlObject("import QtQuick; Timer {interval: 60000; repeat: false; running: true;}", resultsUploader, "MyTimer");
        timer.triggered.connect(function(){
            console.log("callUploadFinish: http.abort() called")
            http.abort();
        });

        http.onreadystatechange = function() {

            console.log("callUploadFinish: readyState " + http.readyState + " status: "+ http.status + " " +http.statusText)

            var status;

            if (http.readyState === XMLHttpRequest.DONE) {

                timer.running = false;

                if (http.status === 200) {


                    try{

                        var response = JSON.parse(http.responseText);
                        if (response.status !== undefined) {
                            status = parseInt(response.status, 10);

                            // ok - init upload of files
                            if (status === 0) {
                                console.log("callUploadFinish OK " + http.responseText)
                                uploaderDialog.finishRunning  = false;
                            } else {

                                console.log("ERR callUploadFinish: " + http.responseText)

                                // Set and show error dialog
                                //% "Results upload error"
                                errMessageDialog.title = qsTrId("results-upload-finishing-error-dialog-title")
                                //% "Unable to complete the results upload. Please check the api key, destination competition, uploaded files and try it again."
                                errMessageDialog.text = qsTrId("results-upload-finishing-error-dialog-text-unable") + "\n" + response.message + "\n" + JSON.stringify(response.data)
                                errMessageDialog.buttons = MessageDialog.Close
                                errMessageDialog.showDialog();
                                uploaderDialog.finishRunning  = false;
                            }
                        }
                    } catch (e) {


                        // Set and show error dialog
                        //% "Results upload error"
                        errMessageDialog.title = qsTrId("results-upload-finishing-error-dialog-title")
                        //% "Failed to parse response"
                        errMessageDialog.text = qsTrId("results-upload-finishing-error-dialog-text")
                        errMessageDialog.buttons = MessageDialog.Close
                        errMessageDialog.showDialog();
                        uploaderDialog.finishRunning  = false;

                        console.error("ERR callUploadFinish: parse failed" + e + " " + http.responseText)
                        uploaderDialog.finishRunning  = false;
                    }
                }
                // Connection error
                else {

                    console.error("ERR callUploadFinish http status: " + http.status + " " + http.statusText + " " + http.responseText)

                    // Set and show error dialog
                    //% "Connection error dialog title"
                    errMessageDialog.title = qsTrId("results-upload-connection-error-dialog-title")
                    //% "Unable to connect to the server. Please check the network connection and try it again. %1"
                    errMessageDialog.text = qsTrId("results-upload-connection-error-dialog-text").arg(http.status + " " + http.statusText)
                    errMessageDialog.buttons = MessageDialog.Close
                    errMessageDialog.showDialog();
                    uploaderDialog.finishRunning  = false;
                }
            }
        }

        uploaderDialog.finishRunning = true;
        http.send()
    }


    Uploader {
        id: uploader;

        onUploadFinished: {
            var status = uploader.errorCode
            var message = "undefined"

            console.log("Uploader (" + status + ") response: " + uploader.response )

            try{
                var response = JSON.parse(uploader.response);
                if (response.status !== undefined) {
                    status = parseInt(response.status, 10);
                    message = response.message;
                    //console.log( "response.status = " + status )
                }  else {
                    status = -1;
                }

            } catch (e) {
                status = -2;
            }


            // add current file into list od processed files
            uploaderDialog.filesListModelAlias.append({"fileName" : filesToUpload[filesToUploadIterator].fileName, "uploadState" : status});

            // stop: the server must not evaluate a part of the files
            if (status !== 0) {
                if (uploader.errorCode !== 0) {
                    message = uploader.errorMessage;
                }
                //% "Connection error dialog title"
                errMessageDialog.title = qsTrId("results-upload-connection-error-dialog-title")
                errMessageDialog.text = message;
                errMessageDialog.buttons = MessageDialog.Close
                errMessageDialog.showDialog();
                uploaderDialog.finishRunning  = false;
                return;
            }

            // upload next file
            filesToUploadIterator++;
            uploaderDialog.processedFiles = filesToUploadIterator;

            if (filesToUploadIterator < filesToUpload.length) {
                // the dialog closed by the user stops the upload
                if (uploaderDialog.visible && !errMessageDialog.visible) {
                    uploader.sendFile(fileUploadURL, file_reader.toLocal(filesToUpload[filesToUploadIterator].fileUrl), destinationCompetitionId, api_key_value);
                }
            }
            // closed by the user during the upload: stop without finish, the server would publish a part of the files
            else if (uploaderDialog.visible) {

                // init evaluation of the uploaded files on the server
                callUploadFinish(pathConfiguration.base_url + "/competitionFilesFinish.php", destinationCompetitionId, api_key_value);
            }

        }
    }

}
