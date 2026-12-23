.pragma library
.import "geom.js" as G
.import "functions.js" as F

// Scoring of one crew without the user interface: gate geometry from the track, the flight evaluation
// over the IGC fixes, and the points. It runs in the QML engine and in node (tests/scoring/run.js).
// It gives the same points as the viewer, bugs included. The viewer uses buildTpInfos for its scoring; the parts
// come from:
// - buildTpInfos: the gate list part of PinchMap.qml Canvas.onPaint (filterCupData 2)
// - evaluateFlight: the automatic part of main.qml computeScore (fix loop, sections)
// - scoreCrew: the rest of computeScore, recalculateContestnatManualScoreValues and getTotalScore
// - getTGScore ... calcPointScore: copies of the main.qml helpers; tests check that the copies are the same

function getPtByPid(pid, points) {
    for (var i = 0; i < points.length; i++) {
        if (points[i].pid === pid) {
            return points[i];
        }
    }
    return points[0];
}

function getPolyByCid(cid, poly) {
    for (var i = 0; i < poly.length; i++) {
        if (poly[i].cid === cid) {
            return poly[i];
        }
    }
    return undefined;
}

function getFlags(current, defaults, index) {
    var mask = 1 << index;
    return (((current < 0) ? defaults : current) & mask) === mask;
}

// Arc points from G.insertMidArc ordered from the previous point toward the item, as onPaint draws them.
function arcPointsFromPrevious(arc, item) {
    var first = arc[0];
    var last = arc[arc.length - 1];
    var firstDistance = G.getDistanceTo(first[0], first[1], item.lat, item.lon);
    var lastDistance = G.getDistanceTo(last[0], last[1], item.lat, item.lon);
    return (firstDistance > lastDistance) ? arc : arc.slice().reverse();
}

// Gates and turn points of one category (tpinfos), the polygons of its space sections (sectorCache) and the shape of
// each leg (legs).
function buildTpInfos(trackModel, categoryIndex) {
    var tracks = trackModel.tracks[categoryIndex];
    var points = trackModel.points;
    var poly = (trackModel.poly !== undefined) ? trackModel.poly : [];
    var conns = (tracks.conn !== undefined) ? tracks.conn : [];
    var trackAngles = []; // gate angle of each conn computed from the track shape
    var sectorCache = [];
    var tpinfos = [];
    var legs = [];
    var i;
    var c;
    var item;
    var angle;
    var arc;
    if (conns.length === 0) {
        return { "tpinfos": tpinfos, "sectorCache": sectorCache, "polys": [], "legs": [] };
    }

    var polygonCachePoints = [];
    var sectorCachePolygons = [];
    var spaceEnabled = false;
    var spaceStartTid = -1;
    c = conns[0];
    var prevItem = getPtByPid(c.pid, points);
    polygonCachePoints.push({ "lat": prevItem.lat, "lon": prevItem.lon });
    if (getFlags(c.flags, tracks.default_flags, 11)) {
        spaceEnabled = true;
        spaceStartTid = c.tid;
    }

    // the first gate is perpendicular to the first leg
    if (conns.length >= 2) {
        var c1 = conns[1];
        item = getPtByPid(c1.pid, points);
        angle = -1;
        if (c1.type === "none" || c1.type === "line") {
            angle = (G.getBearingTo(prevItem.lat, prevItem.lon, item.lat, item.lon) + 90) % 360;
        } else if (c1.type === "polyline") {
            var firstPoly = getPolyByCid(c1.ptr, poly);
            var target = (firstPoly === undefined) ? item : firstPoly.points[0];
            angle = (G.getBearingTo(prevItem.lat, prevItem.lon, target.lat, target.lon) + 90) % 360;
        } else if (c1.type === "arc1" || c1.type === "arc2") {
            var firstCenter = getPtByPid(c1.ptr, points);
            arc = G.insertMidArc(firstCenter.lat, firstCenter.lon, item.lat, item.lon, prevItem.lat, prevItem.lon,
                                 c1.type === "arc1");
            if (arc.length > 2) {
                var firstArcPoint = arcPointsFromPrevious(arc, item)[0];
                angle = (G.getBearingTo(prevItem.lat, prevItem.lon, firstArcPoint[0], firstArcPoint[1]) + 90) % 360;
            }
        }
        trackAngles[0] = angle;
    }

    // other gates are perpendicular to the end of the leg that arrives at them
    for (i = 1; i < conns.length; i++) {
        c = conns[i];
        item = getPtByPid(c.pid, points);
        angle = (G.getBearingTo(prevItem.lat, prevItem.lon, item.lat, item.lon) + 90) % 360;
        polygonCachePoints.push({ "lat": prevItem.lat, "lon": prevItem.lon });
        if (c.type === "polyline") {
            var legPoly = getPolyByCid(c.ptr, poly);
            if (legPoly !== undefined) {
                var p = prevItem;
                for (var k = 0; k < legPoly.points.length; k++) {
                    p = legPoly.points[k];
                    polygonCachePoints.push({ "lat": p.lat, "lon": p.lon });
                }
                angle = (G.getBearingTo(p.lat, p.lon, item.lat, item.lon) + 90) % 360;
            }
            polygonCachePoints.push({ "lat": item.lat, "lon": item.lon });
        } else if (c.type === "arc1" || c.type === "arc2") {
            var center = getPtByPid(c.ptr, points);
            if (center !== undefined) {
                arc = G.insertMidArc(center.lat, center.lon, item.lat, item.lon, prevItem.lat, prevItem.lon,
                                     c.type === "arc1");
                if (arc.length > 2) {
                    var ordered = arcPointsFromPrevious(arc, item);
                    var prevArc = [prevItem.lat, prevItem.lon];
                    for (var a = 0; a < ordered.length; a++) {
                        prevArc = ordered[a];
                        polygonCachePoints.push({ "lat": prevArc[0], "lon": prevArc[1] });
                    }
                    angle = (G.getBearingTo(prevArc[0], prevArc[1], item.lat, item.lon) + 90) % 360;
                }
            }
            polygonCachePoints.push({ "lat": item.lat, "lon": item.lon });
        } else if (c.type === "none" || c.type === "line") {
            polygonCachePoints.push({ "lat": item.lat, "lon": item.lon });
        }
        trackAngles[i] = angle;
        if (spaceEnabled) {
            sectorCachePolygons.push(polygonCachePoints);
        }
        if (getFlags(c.flags, tracks.default_flags, 12)) {
            spaceEnabled = false;
            sectorCache.push({ "start": spaceStartTid, "end": c.tid, "polygons": sectorCachePolygons });
            sectorCachePolygons = [];
        }
        if (getFlags(c.flags, tracks.default_flags, 11)) {
            spaceEnabled = true;
            spaceStartTid = c.tid;
        }
        legs.push(polygonCachePoints);
        polygonCachePoints = [];
        prevItem = item;
    }

    for (i = 0; i < conns.length; i++) {
        c = conns[i];
        item = getPtByPid(c.pid, points);
        var radius = Number((c.radius < 0) ? tracks.default_radius : c.radius); // text in some files
        var showGate = (c.flags < 0) ? (tracks.default_flags > 1) : (c.flags > 1);
        var info = {
            "tid": c.tid,
            "flags": (c.flags >= 0) ? c.flags : tracks.default_flags,
            "name": item.name,
            "tp_enabled": getFlags(c.flags, tracks.default_flags, 0),
            "lat": item.lat,
            "lon": item.lon,
            "radius": radius,
            "gateALat": item.lat,
            "gateALon": item.lon,
            "gateBLat": item.lat,
            "gateBLon": item.lon,
            "time": "",
            "hit": false,
            "sg_hit": false,
            "alt": "",
            // onPaint has "angle" twice in this object; the second one (from the file) wins
            "angle": (c.angle < 0) ? c.computed_angle : c.angle,
            "distance": (c.distance < 0) ? c.computed_distance : c.distance,
            "alt_min": (c.alt_min < 0) ? tracks.default_alt_min : c.alt_min,
            "alt_max": (c.alt_max < 0) ? tracks.default_alt_max : c.alt_max
        };
        if (showGate && (i > 0 || conns.length >= 2)) {
            var gateAngle = c.angle;
            if (gateAngle < 0) {
                gateAngle = (trackAngles[i] !== undefined) ? trackAngles[i] : c.angle;
            }
            info.drawnAngle = gateAngle;
            var gateA = G.getCoordByDistanceBearing(item.lat, item.lon, gateAngle % 360, radius);
            var gateB = G.getCoordByDistanceBearing(item.lat, item.lon, (180 + gateAngle) % 360, radius);
            info.gateALat = gateA.lat;
            info.gateALon = gateA.lon;
            info.gateBLat = gateB.lat;
            info.gateBLon = gateB.lon;
        }
        tpinfos.push(info);
    }

    var polys = [];
    var categoryPoly = (tracks.poly !== undefined) ? tracks.poly : [];
    for (i = 0; i < categoryPoly.length; i++) {
        var found = getPolyByCid(categoryPoly[i].cid, poly);
        if (found !== undefined) {
            polys.push(found);
        }
    }
    return { "tpinfos": tpinfos, "sectorCache": sectorCache, "polys": polys, "legs": legs };
}

// Sections of the category: speed (flags 7, 8), altitude (9, 10) and space (11, 12).
function buildSections(tpiData) {
    var sectionSpeed = [];
    var sectionAlt = [];
    var sectionSpace = [];
    var speedStart = -1;
    var altStart = -1;
    var spaceStart = -1;
    var startName = "";
    var distanceCumul = 0;
    var altMaxThreshold = -1;
    var altMinThreshold = -1;
    var spaceThreshold = -1;
    var spaceAltMax = -1;
    var spaceAltMin = -1;
    for (var i = 0; i < tpiData.length; i++) {
        var ti = tpiData[i];
        var f = ti.flags;
        distanceCumul += ti.distance;
        if (F.getFlagsByIndex(8, f) && speedStart >= 0) {
            sectionSpeed.push({ "start": speedStart, "end": ti.tid, "distance": distanceCumul, "time_start": 0,
                                "time_end": 0, "time_diff": 0, "speed": 0, "startName": startName,
                                "endName": ti.name });
            speedStart = -1;
        }
        if (F.getFlagsByIndex(10, f) && altStart >= 0) {
            sectionAlt.push({ "start": altStart, "end": ti.tid, "measure": false, "threshold_max": altMaxThreshold,
                              "threshold_min": altMinThreshold, "entries_below": 0, "entries_above": 0,
                              "time_spent_below": 0, "time_spent_above": 0, "alt_is_above": false,
                              "alt_is_below": false, "startName": startName, "endName": ti.name });
            altStart = -1;
        }
        if (F.getFlagsByIndex(12, f) && spaceStart >= 0) {
            sectionSpace.push({ "start": spaceStart, "end": ti.tid, "measure": false, "distance": 0,
                                "entries_out": 0, "time_spent_out": 0, "is_out": false, "threshold": spaceThreshold,
                                "alt_max_threshold": spaceAltMax, "alt_min_threshold": spaceAltMin,
                                "startName": startName, "endName": ti.name });
            spaceStart = -1;
        }
        if (F.getFlagsByIndex(7, f)) {
            speedStart = ti.tid;
            distanceCumul = 0;
            startName = ti.name;
        }
        if (F.getFlagsByIndex(9, f)) {
            altStart = ti.tid;
            altMaxThreshold = Number(ti.alt_max); // text in some files
            altMinThreshold = Number(ti.alt_min);
            startName = ti.name;
        }
        if (F.getFlagsByIndex(11, f)) {
            spaceStart = ti.tid;
            spaceThreshold = ti.radius;
            spaceAltMax = Number(ti.alt_max);
            spaceAltMin = Number(ti.alt_min);
            startName = ti.name;
        }
    }
    return { "speed": sectionSpeed, "alt": sectionAlt, "space": sectionSpace };
}

// Goes through the fixes ({time "hh:mm:ss.zzz", lat, lon, alt}) and fills in tpiData: crossing time, TP hit,
// SG hit and altitude; and measures the sections. Changes tpiData in place.
// options.useDrawnAngle: check the crossing direction with the drawn gate angle instead of the stored one.
function evaluateFlight(tpiData, sectorCache, fixes, options) {
    var angleKey = (options !== undefined && options.useDrawnAngle) ? "drawnAngle" : "angle";
    var sections = buildSections(tpiData);
    var events = [];
    var j;
    var s;
    var ti;
    var d;
    if (fixes.length > 0) {
        var next = fixes[0];
        for (var i = 1; i < fixes.length; i++) {
            var cur = next;
            next = fixes[i];
            var fixSeconds = F.fixSeconds(cur.time, next.time);
            for (j = 0; j < tpiData.length; j++) {
                ti = tpiData[j];
                d = G.getDistanceTo(ti.lat, ti.lon, next.lat, next.lon);
                if (d > ti.radius + 500) {
                    continue;
                }
                if (!ti.hit && (d <= ti.radius || G.isLineNearPoint(cur.lat, cur.lon, next.lat, next.lon,
                                                                    ti.lat, ti.lon, ti.radius))) {
                    ti.hit = true;
                }
                var crossing = G.lineIntersection(cur.lat, cur.lon, next.lat, next.lon,
                                                  ti.gateALat, ti.gateALon, ti.gateBLat, ti.gateBLon);
                if (crossing === false) {
                    continue;
                }
                var low = ti[angleKey] + 180;
                var high = low + 180;
                var flightAngle = G.getBearingTo(cur.lat, cur.lon, next.lat, next.lon);
                var flightAngle2 = flightAngle + 360;
                var ok = (low < flightAngle && flightAngle < high) || (low < flightAngle2 && flightAngle2 < high);
                var already = F.timeToUnix(ti.time) > 0;
                events.push({ "tid": ti.tid, "name": ti.name, "time": cur.time, "ok": ok, "already": already,
                              "flight": Math.round(flightAngle), "gate": Math.round(ti[angleKey]) });
                if (!ok && !already && ti.wrong_direction_time === undefined) {
                    ti.wrong_direction_time = cur.time;
                }
                if (!ok || already) {
                    continue;
                }
                ti.time = cur.time;
                ti.sg_hit = true;
                ti.alt = cur.alt;
                for (var k = 0; k < sections.speed.length; k++) {
                    s = sections.speed[k];
                    if (s.start === ti.tid) {
                        s.time_start = F.timeToUnix(cur.time);
                    }
                    if (s.end === ti.tid) {
                        s.time_end = F.timeToUnix(cur.time);
                        s.time_diff = Math.abs(s.time_end - s.time_start);
                        s.speed = Math.round(s.distance / s.time_diff * 3.6);
                    }
                }
                for (k = 0; k < sections.alt.length; k++) {
                    if (sections.alt[k].start === ti.tid) {
                        sections.alt[k].measure = true;
                    }
                }
                for (k = 0; k < sections.space.length; k++) {
                    if (sections.space[k].start === ti.tid) {
                        sections.space[k].measure = true;
                    }
                }
            }

            for (j = 0; j < sections.alt.length; j++) {
                s = sections.alt[j];
                if (!s.measure) {
                    continue;
                }
                var alt = cur.alt;
                if (alt > s.threshold_max) {
                    s.time_spent_above += fixSeconds;
                    if (!s.alt_is_above) {
                        s.alt_is_above = true;
                        s.entries_above++;
                    }
                }
                if (alt < s.threshold_max - F.alt_hysteresis) {
                    s.alt_is_above = false;
                }
                if (alt < s.threshold_min) {
                    s.time_spent_below += fixSeconds;
                    if (!s.alt_is_below) {
                        s.alt_is_below = true;
                        s.entries_below++;
                    }
                }
                if (alt > s.threshold_min + F.alt_hysteresis) {
                    s.alt_is_below = false;
                }
            }

            for (j = 0; j < sections.space.length; j++) {
                s = sections.space[j];
                if (!s.measure) {
                    continue;
                }
                for (var c = 0; c < sectorCache.length; c++) {
                    var sector = sectorCache[c];
                    if (s.start !== sector.start) {
                        continue;
                    }
                    var minDistance = F.space_mindistance_init;
                    for (var g = 0; g < sector.polygons.length; g++) {
                        var polygon = sector.polygons[g];
                        var pp = polygon[0];
                        for (var z = 1; z < polygon.length; z++) {
                            var p = polygon[z];
                            if (p.lat === pp.lat && p.lon === pp.lon) {
                                continue;
                            }
                            var projection = G.projectionPointToLineLatLon(p.lat, p.lon, pp.lat, pp.lon,
                                                                           cur.lat, cur.lon);
                            minDistance = Math.min(minDistance,
                                                   G.getDistanceTo(projection[0], projection[1], cur.lat, cur.lon));
                            pp = p;
                        }
                    }
                    if (minDistance > s.distance) {
                        s.distance = minDistance;
                    }
                    if (minDistance > s.threshold) {
                        s.time_spent_out += fixSeconds;
                        if (!s.is_out) {
                            s.is_out = true;
                            s.entries_out++;
                        }
                    }
                    if (minDistance < s.threshold - F.space_hysteresis) {
                        s.is_out = false;
                    }
                }
            }

            // a crossing of the end gate stops the measuring, in any direction
            for (j = 0; j < tpiData.length; j++) {
                ti = tpiData[j];
                d = G.getDistanceTo(ti.lat, ti.lon, next.lat, next.lon);
                if (d > ti.radius + 500) {
                    continue;
                }
                if (G.lineIntersection(cur.lat, cur.lon, next.lat, next.lon,
                                       ti.gateALat, ti.gateALon, ti.gateBLat, ti.gateBLon) === false) {
                    continue;
                }
                for (var e = 0; e < sections.alt.length; e++) {
                    if (sections.alt[e].end === ti.tid) {
                        sections.alt[e].measure = false;
                    }
                }
                for (e = 0; e < sections.space.length; e++) {
                    if (sections.space[e].end === ti.tid) {
                        sections.space[e].measure = false;
                    }
                }
            }
        }
    }
    return { "tpiData": tpiData, "sectionSpeed": sections.speed, "sectionAlt": sections.alt,
             "sectionSpace": sections.space, "events": events };
}

// ---- copies of the main.qml score helpers ----

function calcPointScore(scoreData) {
    var flags = scoreData["type"];

    var sg_manual = scoreData["sg_hit_manual"];
    var category_sg_max_score = scoreData["sg_category_max_score"];
    var sg_hit_measured = scoreData["sg_hit_measured"];
    var tp_manual = scoreData["tp_hit_manual"];
    var category_tp_max_score = scoreData["tp_category_max_score"];
    var tp_hit_measured = scoreData["tp_hit_measured"];
    var tg_time_difference = scoreData["tg_time_difference"];
    var category_tg_penalty = scoreData["tg_category_penalty"];
    var category_tg_tolerance = scoreData["tg_category_time_tolerance"];
    var category_tg_max_score = scoreData["tg_category_max_score"];
    var point_alt_max = scoreData["alt_max"];
    var point_alt_min = scoreData["alt_min"];
    var alt_manual = scoreData["alt_manual"];
    var category_alt_penalty = scoreData["category_alt_penalty"];
    var alt_measured = scoreData["alt_measured"];
    var tg_score = (flags & (0x1 << 1) ? getTGScore(tg_time_difference, category_tg_max_score, category_tg_penalty,
                                                    category_tg_tolerance) : -1);
    var tp_score = (flags & (0x1 << 0)) ? getTPScore(tp_manual, tp_hit_measured, category_tp_max_score)  : -1;
    var sg_score = (flags & (0x1 << 2)) ? getSGScore(sg_manual, sg_hit_measured, category_sg_max_score)  : -1;
    var alt_score = getAltScore(alt_manual, alt_measured, point_alt_min, point_alt_max, flags, category_alt_penalty);

    var gatePointSum = Math.max(tg_score, 0) + Math.max(tp_score, 0) + Math.max(sg_score, 0);

    scoreData["tg_score"] = tg_score;
    scoreData["tp_score"] = tp_score;
    scoreData["sg_score"] = sg_score;
    // min points for each gate is 0
    scoreData["alt_score"] = ((alt_score === -1) ? -1 : (Math.abs(alt_score) > gatePointSum) ? gatePointSum * -1
                                                                                                : alt_score);

    return scoreData;
}

function getMinAltScore(altManual, altAuto, altMin, altPenalty) {

    return (altManual < 0 ? ((altAuto < altMin) ? ((altMin - altAuto) *  altPenalty ) * -1: 0)
                          : ((altManual < altMin) ? (altMin - altManual) *  altPenalty * -1 : 0));
}

function getMaxAltScore(altManual, altAuto, altMax, altPenalty) {

    return (altManual < 0 ? ((altAuto > altMax) ? (altAuto - altMax) *  altPenalty * -1 : 0)
                          : ((altManual > altMax) ? (altManual - altMax) *  altPenalty * -1: 0));
}


function getAltScore(altManual, altAuto, altMin, altMax, flags, altPenalty) {

    if (altManual < 0 && altAuto < 0) {
        return -1;
    }

    return parseFloat(
        (flags & (0x1 << 3)) && (flags & (0x1 << 4))
            ? getMinAltScore(altManual, altAuto, altMin, altPenalty)
              + getMaxAltScore(altManual, altAuto, altMax, altPenalty) : (
        (flags & (0x1 << 3)) ? getMinAltScore(altManual, altAuto, altMin, altPenalty) : (
        (flags & (0x1 << 4)) ? getMaxAltScore(altManual, altAuto, altMax, altPenalty) :
                               -1)));
}

function getSGScore(sgManualVal, sgHitAuto, sgMaxScore) {
    return parseFloat(sgManualVal < 0 ? sgHitAuto * sgMaxScore : sgManualVal * sgMaxScore);
}

function getTPScore(tpManualVal, tpHitAuto, tpMaxScore) {
    return parseFloat(tpManualVal < 0 ? (tpHitAuto * tpMaxScore) : (tpManualVal * tpMaxScore));
}

function getTGScore(tgTimeDifference, tgMaxScore, tgPenalty, tgTolerance) {
    return parseFloat((tgTimeDifference > tgTolerance)
                      ? Math.max(tgMaxScore - (tgTimeDifference - tgTolerance) * tgPenalty, 0) : tgMaxScore);
}

function getSpeedSectionScore(speedDiff, speedTolerance, speedMaxScore, speedPenalty) {
    return parseFloat(Math.max(speedDiff > speedTolerance
                               ? (speedMaxScore - (speedDiff - speedTolerance) * speedPenalty) : speedMaxScore, 0));
}

function getMarkersScore(markersOk, markersNok, markersFalse, marker_max_score, category) {

    // wrong (over 5 mm) and false: minus only in class A (SŘ 2.8.7(g)); class C has the rules of class B
    var minus = /^[BC]-/.test(category) ? 0 : (markersNok + markersFalse) * marker_max_score;
    return markersOk * marker_max_score - minus;
}

function getPhotosScore(photosOk, photosNok, photosFalse, photos_max_score, category) {

    var minus = /^[BC]-/.test(category) ? 0 : (photosNok + photosFalse) * photos_max_score;
    return photosOk * photos_max_score - minus;
}

function getTakeOffScore(startTimeDifferenceText, time_window_size, time_window_penalty, totalPointsScore) {

    var tdiff = F.timeToUnix(startTimeDifferenceText);
    if ((tdiff > time_window_size) || (tdiff < 0)) {
        return Math.round(totalPointsScore/100 * time_window_penalty) * -1;
    } else {
        return 0;
    }
}

function getGyreScore(circlingCountValue, gyre_penalty, totalPointsScore) {

    var score = Math.round(totalPointsScore/100 * gyre_penalty * circlingCountValue);

    if (totalPointsScore < 0) return 0; // unable to calc penalty percent from negative sum

    return (score === 0 ? 0 : score * -1);
}

function getOppositeDirScore(oppositeCountValue, oposite_direction_penalty, totalPointsScore) {

    var score = Math.round(totalPointsScore/100 * oposite_direction_penalty * oppositeCountValue);

    if (totalPointsScore < 0) return 0; // unable to calc penalty percent from negative sum

    return (score === 0 ? 0 : score * -1);
}

function getAltSecScore(manualAltMinEntriesCount, altMinEntriesCount, manualAltMaxEntriesCount, altMaxEntriesCount,
                        altPenaltyPercent, totalPointsScore) {

    if (totalPointsScore < 0) return 0; // unable to calc penalty percent from negative sum

    var minCount = manualAltMinEntriesCount < 0 ? altMinEntriesCount : manualAltMinEntriesCount;
    var maxCount = manualAltMaxEntriesCount < 0 ? altMaxEntriesCount : manualAltMaxEntriesCount;

    return Math.round(((minCount + maxCount) * altPenaltyPercent * totalPointsScore/100) * -1);
}

function getSpaceSecScore(manualEntries_out, entries_out, spacePenaltyPercent, totalPointsScore) {

    if (totalPointsScore < 0) {
        return 0; // unable to calc penalty percent from negative sum
    }

    return Math.round(((manualEntries_out < 0 ? entries_out : manualEntries_out) * spacePenaltyPercent
                       * totalPointsScore/100) * -1);
}

// ---- points of one crew ----

// Manual value of a gate (main.qml returnManualValueFromListModelIfExist).
function manualGateValue(manualGates, key, tid) {
    for (var i = 0; i < manualGates.length; i++) {
        if (manualGates[i].tid === tid) {
            return manualGates[i][key];
        }
    }
    return -1;
}

// Manual values of a section with these end points (main.qml returnListModelIndexByContent), or undefined.
function manualSection(manualSections, startName, endName) {
    for (var i = 0; i < manualSections.length; i++) {
        var item = manualSections[i];
        if (item.startPointName === startName && item.endPointName === endName) {
            return item;
        }
    }
    return undefined;
}

// Points of one crew from the evaluated flight (result of evaluateFlight).
// crew: speed, startTime, markersOk, markersNok, markersFalse, photosOk, photosNok, photosFalse, landingScore,
//       otherPoints, otherPenalty, startTimeDifference, circlingScore, oppositeCount (the crew row of the viewer)
// manual: values the referee entered, as stored in results.csv: gates (wptScoreDetails items), speed, alt and
//         space (the section details); each may be empty
// Returns the details that the viewer stores (gates, sections) and the sums; total is the "Body" column.
function scoreCrew(trItem, flight, crew, manual) {
    var tpiData = flight.tpiData;
    var i;
    var item;
    var found;

    var speedMaxScore = (trItem.speed_max_score !== undefined) ? trItem.speed_max_score : trItem.tg_max_score;
    var speedSections = [];
    for (i = 0; i < flight.sectionSpeed.length; i++) {
        var ss = flight.sectionSpeed[i];
        found = manualSection(manual.speed, ss.startName, ss.endName);
        item = {
            "startPointName": ss.startName,
            "endPointName": ss.endName,
            "distance": Math.round(ss.distance),
            "calculatedSpeed": Math.round(ss.speed),
            "manualSpeed": (found !== undefined) ? found.manualSpeed : -1
        };
        item.speedDifference = (item.manualSpeed === -1) ? Math.abs(crew.speed - item.calculatedSpeed)
                                                         : Math.abs(crew.speed - item.manualSpeed);
        item.speedSecScore = getSpeedSectionScore(item.speedDifference, trItem.speed_tolerance, speedMaxScore,
                                                  trItem.speed_penalty);
        speedSections.push(item);
    }

    var altSections = [];
    for (i = 0; i < flight.sectionAlt.length; i++) {
        var sa = flight.sectionAlt[i];
        found = manualSection(manual.alt, sa.startName, sa.endName);
        altSections.push({
            "startPointName": sa.startName,
            "endPointName": sa.endName,
            "altMinEntriesCount": sa.entries_below,
            "manualAltMinEntriesCount": (found !== undefined) ? found.manualAltMinEntriesCount : -1,
            "altMaxEntriesCount": sa.entries_above,
            "manualAltMaxEntriesCount": (found !== undefined) ? found.manualAltMaxEntriesCount : -1,
            "penaltyPercent": trItem.out_of_sector_penalty,
            "altSecScore": -1
        });
    }

    var spaceSections = [];
    for (i = 0; i < flight.sectionSpace.length; i++) {
        var sp = flight.sectionSpace[i];
        found = manualSection(manual.space, sp.startName, sp.endName);
        spaceSections.push({
            "startPointName": sp.startName,
            "endPointName": sp.endName,
            "entries_out": sp.entries_out,
            "manualEntries_out": (found !== undefined) ? found.manualEntries_out : -1,
            "penaltyPercent": trItem.out_of_sector_penalty,
            "spaceSecScore": -1
        });
    }

    var gates = [];
    var distanceCumul = 0;
    var extraTimeCumul = F.timeToUnix(crew.startTime);
    for (i = 0; i < tpiData.length; i++) {
        var ti = tpiData[i];
        distanceCumul += ti.distance;
        extraTimeCumul += trItem.conn[i].addTime;
        var calculated = Math.round(distanceCumul * 3.6 / crew.speed + extraTimeCumul);
        var measured = F.timeToUnix(ti.time);
        var timeManual = manualGateValue(manual.gates, "tg_time_manual", ti.tid);
        var altMeasured = parseInt(ti.alt);
        gates.push(calcPointScore({
            "tid": ti.tid,
            "title": ti.name,
            "type": ti.flags,
            "distance_from_vbt": distanceCumul,
            "tg_time_calculated": calculated,
            "tg_time_measured": measured,
            "tg_time_manual": timeManual,
            "tg_time_difference": (timeManual === -1) ? Math.abs(calculated - measured)
                                                      : Math.abs(calculated - timeManual),
            "tg_category_time_tolerance": trItem.tg_tolerance,
            "tg_category_max_score": trItem.tg_max_score,
            "tg_category_penalty": trItem.tg_penalty,
            "tp_hit_measured": ti.hit,
            "tp_hit_manual": manualGateValue(manual.gates, "tp_hit_manual", ti.tid),
            "tp_category_max_score": trItem.tp_max_score,
            "sg_hit_measured": ti.sg_hit,
            "sg_hit_manual": manualGateValue(manual.gates, "sg_hit_manual", ti.tid),
            "sg_category_max_score": trItem.sg_max_score,
            "wrong_direction_time": (ti.sg_hit || ti.wrong_direction_time === undefined)
                                    ? -1 : F.timeToUnix(ti.wrong_direction_time),
            "alt_max": Number(ti.alt_max),
            "alt_min": Number(ti.alt_min),
            "alt_measured": isNaN(altMeasured) ? -1 : altMeasured,
            "alt_manual": manualGateValue(manual.gates, "alt_manual", ti.tid),
            "category_alt_penalty": trItem.alt_penalty
        }));
    }

    // getScorePointsSum
    var tgScoreSum = 0;
    var tpScoreSum = 0;
    var sgScoreSum = 0;
    var altLimitsScoreSum = 0;
    for (i = 0; i < gates.length; i++) {
        tgScoreSum += Math.max(gates[i].tg_score, 0);
        sgScoreSum += Math.max(gates[i].sg_score, 0);
        tpScoreSum += Math.max(gates[i].tp_score, 0);
        altLimitsScoreSum += (gates[i].alt_score === -1) ? 0 : gates[i].alt_score;
    }
    var speedSecScoreSum = 0;
    for (i = 0; i < speedSections.length; i++) {
        speedSecScoreSum += Math.max(speedSections[i].speedSecScore, 0);
    }
    var markersScore = getMarkersScore(crew.markersOk, crew.markersNok, crew.markersFalse, trItem.marker_max_score, trItem.name);
    var photosScore = getPhotosScore(crew.photosOk, crew.photosNok, crew.photosFalse, trItem.photos_max_score, trItem.name);
    var sums = {
        "tgScoreSum": Math.round(tgScoreSum),
        "sgScoreSum": Math.round(sgScoreSum),
        "tpScoreSum": Math.round(tpScoreSum),
        "altLimitsScoreSum": altLimitsScoreSum,
        "speedSecScoreSum": Math.round(speedSecScoreSum),
        "markersScore": markersScore,
        "photosScore": photosScore
    };
    var sum = sums.tgScoreSum + sums.sgScoreSum + sums.tpScoreSum + altLimitsScoreSum + sums.speedSecScoreSum
            + markersScore + photosScore + crew.landingScore + crew.otherPoints - crew.otherPenalty;

    // recalculateContestnatManualScoreValues: percent penalties from the points sum
    var startTimeScore = getTakeOffScore(crew.startTimeDifference, trItem.time_window_size,
                                         trItem.time_window_penalty, sum);
    var oppositeScore = getOppositeDirScore(crew.oppositeCount, trItem.oposite_direction_penalty, sum);
    var altSecScoreSum = 0;
    for (i = 0; i < altSections.length; i++) {
        item = altSections[i];
        item.altSecScore = getAltSecScore(item.manualAltMinEntriesCount, item.altMinEntriesCount,
                                          item.manualAltMaxEntriesCount, item.altMaxEntriesCount,
                                          item.penaltyPercent, sum);
        altSecScoreSum += item.altSecScore;
    }
    var spaceSecScoreSum = 0;
    for (i = 0; i < spaceSections.length; i++) {
        item = spaceSections[i];
        item.spaceSecScore = getSpaceSecScore(item.manualEntries_out, item.entries_out, item.penaltyPercent, sum);
        spaceSecScoreSum += item.spaceSecScore;
    }
    sums.sum = sum;
    sums.startTimeScore = startTimeScore;
    sums.oppositeScore = oppositeScore;
    sums.altSecScoreSum = altSecScoreSum;
    sums.spaceSecScoreSum = spaceSecScoreSum;

    // getTotalScore; circlingScore is not computed (commented out in the viewer), it comes from the crew row
    var total = Math.max(sum + startTimeScore + crew.circlingScore + oppositeScore + altSecScoreSum
                         + spaceSecScoreSum, 0);
    return { "gates": gates, "speedSections": speedSections, "altSections": altSections,
             "spaceSections": spaceSections, "sums": sums, "total": total };
}
