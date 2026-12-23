import QtQuick
import "../functions.js" as F
import "../flightevents.js" as FlightEvents

Canvas {

    id: canvas;
    property variant gpsModel;
    property int currentPositionIndex: 0
    signal xClicked(int pos);

    // fixes after a gap in the GPS log (FlightEvents.gapIndexes), computed once per log
    property var gapIndexes: []
    property var gapIndexesOf: null

    onCurrentPositionIndexChanged: {
        requestPaint();
    }

    function igcUpdate() {
        if (!visible) {
            return;
        }


        requestPaint();
    }

    onVisibleChanged: {
        igcUpdate();
    }

    onPaint: {
        if (!visible) {
            return;
        }

        var dataWidth = gpsModel.count;
        var i;
        var ctx;

        if (dataWidth <= 0) {
            ctx = canvas.getContext("2d");
            ctx.lineCap = "butt"
            ctx.lineJoin = "bevel"
            ctx.lineWidth = 2;
            ctx.clearRect(0, 0, canvas.width, canvas.height)
            return;
        }

        var fixes = gpsModel.fixes;
        var item = fixes[0];
        var minAlt = item.alt;
        var maxAlt = item.alt;

        for (i = 1; i < gpsModel.count; i++) {
            item = fixes[i];
            minAlt = Math.min(minAlt, item.alt);
            maxAlt = Math.max(maxAlt, item.alt);
        }

        ctx = canvas.getContext("2d");
        ctx.lineCap = "butt"
        ctx.lineJoin = "bevel"
        ctx.lineWidth = 1;
        ctx.clearRect(0, 0, canvas.width, canvas.height)

        var dataHeight = maxAlt - minAlt;

        var step = 50;
        var stepRoundedMin = Math.round(minAlt/step)*step
        var xCoord = 0;
        var yCoord = 0;
        for (i = stepRoundedMin; i < maxAlt; i += step) {

            yCoord = height-(height*(i-minAlt)/dataHeight);

            ctx.strokeStyle="#66cccccc";
            ctx.beginPath();
            ctx.moveTo(0, yCoord);
            ctx.lineTo(width, yCoord);
            ctx.stroke();

        }

        if (gapIndexesOf !== fixes) {
            gapIndexes = FlightEvents.gapIndexes(fixes, gpsModel.count);
            gapIndexesOf = fixes;
        }
        var gaps = gapIndexes;
        var gap;

        // no GPS data: a gray band at the gap
        ctx.fillStyle = "#33000000";
        for (gap = 0; gap < gaps.length; gap++) {
            ctx.fillRect(width * gaps[gap] / dataWidth - 3, 0, 6, height);
        }

        item = fixes[0];
        xCoord = 0;
        yCoord = height-(height*(item.alt-minAlt)/dataHeight);

        ctx.lineWidth = 2;
        ctx.strokeStyle="#ff0000";
        ctx.beginPath();
        ctx.moveTo(xCoord, yCoord);

        gap = 0;
        for (i = 1; i < gpsModel.count; i++) {
            item = fixes[i];

            xCoord = width*i/dataWidth;
            yCoord = height-(height*(item.alt-minAlt)/dataHeight);
            if (gap < gaps.length && gaps[gap] === i) {
                ctx.moveTo(xCoord, yCoord);
                gap++;
            } else {
                ctx.lineTo(xCoord, yCoord);
            }

        }
        ctx.stroke();

        // the altitude over the gap is not known: a gray dashed line
        ctx.strokeStyle = "#555555";
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        for (gap = 0; gap < gaps.length; gap++) {
            item = fixes[gaps[gap] - 1];
            ctx.moveTo(width * (gaps[gap] - 1) / dataWidth, height - (height * (item.alt - minAlt) / dataHeight));
            item = fixes[gaps[gap]];
            ctx.lineTo(width * gaps[gap] / dataWidth, height - (height * (item.alt - minAlt) / dataHeight));
        }
        ctx.stroke();
        ctx.setLineDash([]);

        // the length of the gap, on a white outline over the altitude line; gaps closer than a label: one label with
        // their sum
        ctx.font = "11px sans-serif";
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#ffffff";
        ctx.fillStyle = "#333333";
        gap = 0;
        while (gap < gaps.length) {
            var labelX = width * gaps[gap] / dataWidth;
            var gapSeconds = 0;
            while (gap < gaps.length && width * gaps[gap] / dataWidth - labelX < 14) {
                gapSeconds += F.fixSeconds(fixes[gaps[gap] - 1].time, fixes[gaps[gap]].time);
                gap++;
            }
            //% "No GPS %1 s"
            var gapText = qsTrId("alt-chart-gps-gap").arg(gapSeconds);
            ctx.save();
            ctx.translate(labelX + 5, height - 2);
            ctx.rotate(-Math.PI / 2);
            ctx.strokeText(gapText, 0, 0);
            ctx.fillText(gapText, 0, 0);
            ctx.restore();
        }
        ctx.lineWidth = 2;

        xCoord = width*currentPositionIndex/dataWidth;
        ctx.strokeStyle="#660000ff";
        ctx.beginPath();
        ctx.moveTo(xCoord, 0);
        ctx.lineTo(xCoord, height);
        ctx.stroke();
    }

    onHeightChanged: {
        requestPaint();
    }

    onWidthChanged: {
        requestPaint();
    }


    MouseArea {
        id: mouse
        anchors.fill: parent;
        onClicked: (mouse) => {
            if (canvas.gpsModel === undefined) {
                return;
            }

            var xCoord = canvas.gpsModel.count*mouse.x/width;
            canvas.xClicked(xCoord);
        }
    }
}
