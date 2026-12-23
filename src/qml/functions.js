.pragma library

var base_url_default = 'https://ppt.laacr.cz'

var alt_hysteresis = 20; // meters

// Category values of a gate score, stored as numbers or as text in track.json. A ListModel keeps the type of
// the first row it gets and sets 0 when a later row has the other type, so they are numbers before an append.
var gateScoreNumberKeys = ["tg_category_time_tolerance", "tg_category_max_score", "tg_category_penalty",
                           "tp_category_max_score", "sg_category_max_score", "category_alt_penalty"];

// manual values the crew table can edit (menu Window > Manual values in the crew table)
var manualValueRoles = ["markersOk", "markersNok", "markersFalse", "photosOk", "photosNok", "photosFalse", "landingScore"];

function parseGateScore(text) {
    var gate = JSON.parse(text);
    for (var i = 0; i < gateScoreNumberKeys.length; i++) {
        var key = gateScoreNumberKeys[i];
        if (gate[key] !== undefined) {
            gate[key] = Number(gate[key]);
        }
    }
    return gate;
}
var alt_max_init = -100000;
var alt_min_init = 100000;
var space_hysteresis = 25; // meters
var space_mindistance_init = 100000000;


/*
// function has been moved into resultscreater.cpp
function arrayFromMask (nMask) {
    // nMask must be between -2147483648 and 2147483647
    if (nMask > 0x7fffffff || nMask < -0x80000000) { throw new TypeError("arrayFromMask - out of range"); }
    for (var nShifted = nMask, aFromMask = []; nShifted; aFromMask.push(Boolean(nShifted & 1)), nShifted >>>= 1);
    return aFromMask;
}
*/

function basename(path) {
    return String(path).replace(/.*\/|\.[^.]*$/g, '');
}

// a field of the CSV files: a quote is written twice
function csvEscape(input) {
    return String(input).replace(/"/g, '""');
}

function removeSlashes(input) {
    return String(input).replace(/\\\\/g, '\\').replace(/\\"/g, '"');
}

function replaceDoubleQuotes(input) {
    return String(input).replace(/"/g, '\\\'');
}

function replaceSingleQuotes(input) {
    return String(input).replace(/\\\'/g, '\"');
}






// characters that a file name on Windows or in a file URL cannot have
function fileName(text) {
    return String(text).replace(/[\/\\:*?"<>|#%]/g, "_");
}

function getContestantResultFileName(name, category) {
    return fileName(name + "_" + category);
}

// The selected positions of a crew are a JSON array. Older versions stored the objects joined by "; ".
function parseSelectedPositions(text) {
    if (text === undefined || text === "" || text === "undefined") {
        return [];
    }
    try {
        var positions = JSON.parse(text);
        return Array.isArray(positions) ? positions : [positions];
    } catch (e) {
    }
    try {
        return text.split("; ").map(function(item) { return JSON.parse(item); });
    } catch (e2) {
        console.warn("selected positions: " + e2 + " " + text.substring(0, 20));
        return [];
    }
}

function nameValidator(string) {

    var nameRegexp = /^.+ .+$/; // two words with space

    return nameRegexp.exec(string);
}

function addUtcToTime(timeSec, utcOffsetSec) {

    if (timeSec === 0) {
        return 0;
    }
    else {
        return timeSec + utcOffsetSec;
    }
}

function subUtcFromTime(timeSec, utcOffsetSec) {

    if (timeSec === 0) {
        return 0;
    } else {
        return timeSec - utcOffsetSec;
    }
}

function addTimeStrFormat(str) {
    var t = parseInt(str, 10);
    if (isNaN(t)) {
        return "";
    }
    var ta = Math.abs(t)
    var hours = Math.floor(ta/3600)
    var minutes = Math.floor((ta%3600)/60)
    var seconds = Math.floor(ta%60);

    if (t >= 0) {
        return pad2(hours) + ":" + pad2(minutes) + ":" + pad2(seconds)
    } else {

        return "-"+pad2(hours) + ":" + pad2(minutes) + ":" + pad2(seconds)
    }
}

function test_addTimeStrFormat() {

    var t = [
                {
                    "input": 0,
                    "expected" : "00:00:00"
                },
                {
                    "input": 1,
                    "expected" : "00:00:01"
                },
                {
                    "input": 60,
                    "expected" : "00:01:00"
                },
                {
                    "input": 61,
                    "expected" : "00:01:01"
                },
                {
                    "input": 3600,
                    "expected" : "01:00:00"
                },
                {
                    "input": 3661,
                    "expected" : "01:01:01"
                },
                {
                    "input": 3600,
                    "expected" : "01:00:00"
                },
                {
                    "input": -1,
                    "expected" : "-00:00:01"
                },
                {
                    "input": -60,
                    "expected" : "-00:01:00"
                },
                {
                    "input": -3600,
                    "expected" : "-01:00:00"
                },
                {
                    "input": -3661,
                    "expected" : "-01:01:01"
                },
            ]
    for (var i = 0; i < t.length; i++) {
        var item = t[i]
        if (item.expected !== addTimeStrFormat(item.input)) {
            console.error(item.input + " " + item.expected + " "  + addTimeStrFormat(item.input));
        }
    }

}

function pad2(i) {
    if (i < 10) {
        return "0" + i;
    }
    return i;
}

function getFlagsByIndex(flag_index, value) {
    var mask = (0x1 << flag_index);
    return ((value & mask) == mask);
}


function timeToUnix(str) {
    var result = /^(-?)(\d+):(-?\d+):?(-?\d*\.?\d*)$/.exec(str);
    if (result) {
        if (isNaN(parseInt(result[4],10))) {
            result[4] = 0;
        }
        var h = parseInt(result[2], 10);
        var m = parseInt(result[3], 10);
        var s = parseInt(result[4], 10);
        var positive = ((result[1] !== "-") && (m >= 0) && (s >= 0)) ? 1 : -1;
        return positive * (h * 3600 +  m * 60 + s);
    } else if ((str === '') || (str === null) || (str === "null")) {
        return 0;
    }
    console.warn("timeToUnix regexp doesn't match \"" +str+"\"" + typeof str)
    return 0;
}

// Seconds between the times of two GPS fixes, also over midnight.
function fixSeconds(time, nextTime) {
    var seconds = timeToUnix(nextTime) - timeToUnix(time);
    return seconds < 0 ? seconds + 86400 : seconds;
}

// The log of a crew is used from 5 minutes before its start time: the crew may take off early, and the previous crew
// with the same logger has landed by then.
function logStartTime(startTime) {
    return addTimeStrFormat(Math.max(timeToUnix(startTime) - 300, 0));
}

function test_timeToUnix() {
    var t = [
                {
                    "input": "00:00:00",
                    "expected" : 0
                },
                {
                    "input": "00:00:01",
                    "expected" : 1
                },
                {
                    "input": "00:01:00",
                    "expected" : 60
                },
                {
                    "input": "00:01:01",
                    "expected" : 61
                },
                {
                    "input": "01:00:00",
                    "expected" : 3600
                },
                {
                    "input": "01:01:01",
                    "expected" : 3661
                },
                {
                    "input": "01:00:00",
                    "expected" : 3600,
                },
                {
                    "input": "-00:00:01",
                    "expected" : -1,
                },
                {
                    "input": "-00:01:00",
                    "expected" : -60,
                },
                {
                    "input": "-01:00:00",
                    "expected" : -3600,
                },
                {
                    "input": "-01:01:01",
                    "expected" : -3661,
                },
                {
                    "input": "6:00",
                    "expected" : 21600,
                },
            ]
    for (var i = 0; i < t.length; i++) {
        var item = t[i]

        if (item.expected !== timeToUnix(item.input)) {
            console.error(item.input + ": " + item.expected + " != "  + timeToUnix(item.input) + " Doesn't match with expected value");
        }
    }

}

