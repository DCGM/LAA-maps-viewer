import QtQuick
import "../functions.js" as F
import "../scoring.js" as Scoring
import "../flightevents.js" as FlightEvents

Canvas {

    id: canvas;
    property variant gpsModel;
    property variant trackModel;
    property int categoryIndex: -1
    property int currentPositionIndex: 0
    signal xClicked(int pos);

    // what the scoring finds in this log, computed once per log and category:
    // gateMarks [{index, name, wrongDirection, min, max}], sectionMarks [{start, end, min, max}]; indexes of fixes,
    // altitudes in meters, -1: no limit
    property var gateMarks: []
    property var sectionMarks: []
    property var marksOf: null
    property int marksCategory: -1

    function updateMarks() {
        var gates = [];
        var sections = [];
        var fixes = gpsModel.fixes;
        marksOf = fixes;
        marksCategory = categoryIndex;
        if (trackModel === undefined || trackModel.tracks === undefined || categoryIndex < 0
                || categoryIndex >= trackModel.tracks.length || gpsModel.count < 2) {
            gateMarks = gates;
            sectionMarks = sections;
            return;
        }

        var numbers = [];
        var seconds = [];
        var i;
        for (i = 0; i < gpsModel.count; i++) {
            var fix = fixes[i];
            numbers.push({ "time": fix.time, "lat": parseFloat(fix.lat), "lon": parseFloat(fix.lon),
                           "alt": parseFloat(fix.alt) });
            seconds.push(F.timeToUnix(fix.time));
        }
        var track = Scoring.buildTpInfos(trackModel, categoryIndex);
        var flight = Scoring.evaluateFlight(track.tpinfos, track.sectorCache, numbers);

        // a crossing time is the time of the fix before the crossing
        var crossings = {}; // tid: fix index of the crossing in the right direction
        for (i = 0; i < flight.tpiData.length; i++) {
            var ti = flight.tpiData[i];
            var wrongDirection = (F.timeToUnix(ti.time) <= 0);
            var time = wrongDirection ? ti.wrong_direction_time : ti.time;
            if (time === undefined || F.timeToUnix(time) <= 0) {
                continue;
            }
            var index = seconds.indexOf(F.timeToUnix(time));
            if (!wrongDirection) {
                crossings[ti.tid] = index;
            }
            // the altitude at a gate counts with the flags "alt min" (3) and "alt max" (4)
            gates.push({ "index": index, "name": ti.name, "wrongDirection": wrongDirection,
                         "min": F.getFlagsByIndex(3, ti.flags) ? Number(ti.alt_min) : -1,
                         "max": F.getFlagsByIndex(4, ti.flags) ? Number(ti.alt_max) : -1 });
        }

        // an altitude section is measured from the crossing of its first gate to any crossing of its last gate
        for (i = 0; i < flight.sectionAlt.length; i++) {
            var s = flight.sectionAlt[i];
            if (crossings[s.start] === undefined) {
                continue;
            }
            var end = gpsModel.count - 1;
            for (var j = 0; j < flight.events.length; j++) {
                var e = flight.events[j];
                var eventIndex = seconds.indexOf(F.timeToUnix(e.time));
                if (e.tid === s.end && eventIndex > crossings[s.start]) {
                    end = eventIndex;
                    break;
                }
            }
            sections.push({ "start": crossings[s.start], "end": end, "min": s.threshold_min, "max": s.threshold_max });
        }
        gateMarks = gates;
        sectionMarks = sections;
    }
    // fixes after a gap in the GPS log (FlightEvents.gapIndexes), computed once per log
    property var gapIndexes: []
    property var gapIndexesOf: null

    onCurrentPositionIndexChanged: {
        requestPaint();
    }

    function igcUpdate() {
        marksOf = null;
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

        if (marksOf !== fixes || marksCategory !== categoryIndex) {
            updateMarks();
        }
        // the limits near the flown altitudes; the others are far from any fix (e.g. the category default 0 - 8000 m)
        // x1, x2 in pixels; a gate limit is a short line at the crossing, a section limit has a label
        var limits = [];
        var mark;
        var x1;
        var x2;
        for (i = 0; i < gateMarks.length; i++) {
            mark = gateMarks[i];
            x1 = width * mark.index / dataWidth - 10;
            x2 = width * mark.index / dataWidth + 10;
            limits.push({ "x1": x1, "x2": x2, "alt": mark.min, "min": true, "label": false });
            limits.push({ "x1": x1, "x2": x2, "alt": mark.max, "min": false, "label": false });
        }
        for (i = 0; i < sectionMarks.length; i++) {
            mark = sectionMarks[i];
            x1 = width * mark.start / dataWidth;
            x2 = width * mark.end / dataWidth;
            limits.push({ "x1": x1, "x2": x2, "alt": mark.min, "min": true, "label": true });
            limits.push({ "x1": x1, "x2": x2, "alt": mark.max, "min": false, "label": true });
        }
        var flownMin = minAlt;
        var flownMax = maxAlt;
        var shownLimits = [];
        for (i = 0; i < limits.length; i++) {
            var limit = limits[i];
            if (limit.alt >= 0 && limit.alt > flownMin - 200 && limit.alt < flownMax + 200) {
                shownLimits.push(limit);
                minAlt = Math.min(minAlt, limit.alt);
                maxAlt = Math.max(maxAlt, limit.alt);
            }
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

        // altitude limits: minimum blue, maximum orange, dashed
        ctx.lineWidth = 1;
        ctx.font = "11px sans-serif";
        ctx.setLineDash([4, 3]);
        for (i = 0; i < shownLimits.length; i++) {
            limit = shownLimits[i];
            ctx.strokeStyle = limit.min ? "#0055cc" : "#dd7700";
            ctx.fillStyle = ctx.strokeStyle;
            yCoord = height - (height * (limit.alt - minAlt) / dataHeight);
            ctx.beginPath();
            ctx.moveTo(limit.x1, yCoord);
            ctx.lineTo(limit.x2, yCoord);
            ctx.stroke();
            if (limit.label) {
                ctx.fillText(Math.round(limit.alt) + " m", limit.x1 + 14, yCoord - 3);
            }
        }
        ctx.setLineDash([]);

        // gate crossings: a vertical line with the gate name; gray, red when crossed only in the opposite direction
        for (i = 0; i < gateMarks.length; i++) {
            mark = gateMarks[i];
            xCoord = width * mark.index / dataWidth;
            ctx.strokeStyle = mark.wrongDirection ? "#cc0000" : "#888888";
            ctx.fillStyle = mark.wrongDirection ? "#cc0000" : "#444444";
            ctx.beginPath();
            ctx.moveTo(xCoord, 0);
            ctx.lineTo(xCoord, height);
            ctx.stroke();
            // the name along the line, from the top down: names of near gates do not overlap
            ctx.save();
            ctx.translate(xCoord + 2, 2);
            ctx.rotate(Math.PI / 2);
            ctx.fillText(mark.name, 0, 0);
            ctx.restore();
        }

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
