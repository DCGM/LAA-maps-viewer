.pragma library
.import "geom.js" as G
.import "functions.js" as F

// Events of a flight that help the referee: take-off, landing, gates crossed in the wrong direction, flight against
// the track, missing GPS fixes. Information only, no points depend on it.

var TAKEOFF_SPEED = 15; // m/s
var TAKEOFF_SECONDS = 10;
var LANDING_SPEED = 5; // m/s
var LANDING_SECONDS = 30;
var GAP_SECONDS = 10;
var CORRIDOR = 500; // meters on each side of the track
var AGAINST_SECONDS = 5;

// Indexes of the fixes that come GAP_SECONDS or more after the previous fix: no GPS data in between (an outage, poor
// signal). The whole log, on the ground too. fixes: [{time "hh:mm:ss.zzz"}], count: the number of fixes.
function gapIndexes(fixes, count) {
    var gaps = [];
    for (var i = 1; i < count; i++) {
        if (F.fixSeconds(fixes[i - 1].time, fixes[i].time) >= GAP_SECONDS) {
            gaps.push(i);
        }
    }
    return gaps;
}

// Meters from the first point of the track, precise enough for a track of 100 km.
function toLocal(origin, lat, lon) {
    return { "x": (lon - origin.lon) * 111320 * Math.cos(origin.lat * Math.PI / 180), "y": (lat - origin.lat) * 110574 };
}

// Straight parts of the track legs in local meters.
function trackSegments(origin, legs) {
    var segments = [];
    for (var i = 0; i < legs.length; i++) {
        for (var j = 1; j < legs[i].length; j++) {
            var a = toLocal(origin, legs[i][j - 1].lat, legs[i][j - 1].lon);
            var b = toLocal(origin, legs[i][j].lat, legs[i][j].lon);
            var dx = b.x - a.x;
            var dy = b.y - a.y;
            var length = Math.sqrt(dx * dx + dy * dy);
            if (length > 0) {
                segments.push({ "a": a, "dx": dx / length, "dy": dy / length, "length": length });
            }
        }
    }
    return segments;
}

// True if the corridor of a leg is here and the flight direction is more than 90 degrees from every such leg.
function isAgainstTrack(segments, position, vx, vy) {
    var inCorridor = false;
    for (var i = 0; i < segments.length; i++) {
        var s = segments[i];
        var px = position.x - s.a.x;
        var py = position.y - s.a.y;
        var along = px * s.dx + py * s.dy;
        var beside = Math.abs(px * s.dy - py * s.dx);
        if (beside > CORRIDOR || along < 0 || along > s.length) {
            continue;
        }
        if (vx * s.dx + vy * s.dy >= 0) {
            return false;
        }
        inCorridor = true;
    }
    return inCorridor;
}

function isNearTurnPoint(tpinfos, turnPoints, position) {
    for (var i = 0; i < turnPoints.length; i++) {
        var dx = turnPoints[i].x - position.x;
        var dy = turnPoints[i].y - position.y;
        if (tpinfos[i].tp_enabled && Math.sqrt(dx * dx + dy * dy) <= Math.max(tpinfos[i].radius, CORRIDOR)) {
            return true;
        }
    }
    return false;
}

// track: the result of Scoring.buildTpInfos; fixes: [{time "hh:mm:ss.zzz", lat, lon}], numbers.
// Returns [{type, time, seconds, name}] in the order of time; time is in seconds, seconds is the duration or 0.
// Types: takeoff, landing, nextFlight, wrongDirection, againstTrack, gap.
function flightEvents(track, fixes) {
    var events = [];
    var gates = track.tpinfos;
    if (gates.length === 0) {
        return events;
    }
    var origin = gates[0];
    var segments = trackSegments(origin, track.legs);
    var turnPoints = [];
    var i;
    var j;
    for (i = 0; i < gates.length; i++) {
        turnPoints.push(toLocal(origin, gates[i].lat, gates[i].lon));
    }

    var flying = false;
    var landed = false;
    var changeStart = -1; // since when the speed is over the take-off speed, or under the landing speed
    var firstGate = -1; // times of the first and the last crossing of any gate: the crew is on the track between them
    var lastGate = -1;
    var against = [];
    var current = null;
    for (i = 1; i < fixes.length; i++) {
        var a = fixes[i - 1];
        var b = fixes[i];
        var time = F.timeToUnix(a.time);
        var nextTime = F.timeToUnix(b.time);
        var seconds = nextTime - time;
        if (seconds <= 0) {
            continue;
        }
        if (flying && seconds >= GAP_SECONDS) {
            events.push({ "type": "gap", "time": time, "seconds": seconds, "name": "" });
        }
        var p = toLocal(origin, a.lat, a.lon);
        var q = toLocal(origin, b.lat, b.lon);
        var vx = q.x - p.x;
        var vy = q.y - p.y;
        var speed = Math.sqrt(vx * vx + vy * vy) / seconds;

        if (flying ? (speed < LANDING_SPEED) : (speed > TAKEOFF_SPEED)) {
            if (changeStart < 0) {
                changeStart = time;
            }
            if (nextTime - changeStart >= (flying ? LANDING_SECONDS : TAKEOFF_SECONDS)) {
                events.push({ "type": flying ? "landing" : (landed ? "nextFlight" : "takeoff"),
                              "time": changeStart, "seconds": 0, "name": "" });
                landed = landed || flying;
                flying = !flying;
                changeStart = -1;
            }
        } else {
            changeStart = -1;
        }

        for (j = 0; j < gates.length; j++) {
            var gate = gates[j];
            if (Math.abs(turnPoints[j].x - q.x) > gate.radius + 500 || Math.abs(turnPoints[j].y - q.y) > gate.radius + 500
                    || G.lineIntersection(a.lat, a.lon, b.lat, b.lon,
                                          gate.gateALat, gate.gateALon, gate.gateBLat, gate.gateBLon) === false) {
                continue;
            }
            if (firstGate < 0) {
                firstGate = time;
            }
            lastGate = time;
            // gate.angle is the direction of the gate line, the crew crosses it at gate.angle - 90
            var flown = (G.getBearingTo(a.lat, a.lon, b.lat, b.lon) - gate.angle + 720) % 360;
            if (flown <= 180) {
                events.push({ "type": "wrongDirection", "time": time, "seconds": 0, "name": gate.name });
            }
        }

        if (flying && speed > LANDING_SPEED && isAgainstTrack(segments, p, vx, vy) && !isNearTurnPoint(gates, turnPoints, p)) {
            if (current === null) {
                current = { "type": "againstTrack", "time": time, "seconds": 0, "name": "" };
                against.push(current);
            }
            current.seconds = nextTime - current.time;
        } else {
            current = null;
        }
    }

    for (i = 0; i < against.length; i++) {
        if (against[i].seconds > AGAINST_SECONDS && against[i].time >= firstGate && against[i].time <= lastGate) {
            events.push(against[i]);
        }
    }
    events.sort(function(x, y) { return x.time - y.time; });
    return events;
}
