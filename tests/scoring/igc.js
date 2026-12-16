// Fixes of an IGC file as the viewer gets them (src/igc.cpp and src/igcfiltered.cpp): only valid B records,
// none more than 5 minutes before the start time, and with removeAfterLanding only 60 slow fixes after the first 3000 valid ones.
'use strict';
const fs = require('fs');
const { G, F } = require('./load.js');

function readFixes(file, startTime, removeAfterLanding) {
    const lines = fs.readFileSync(file, 'latin1').split(/\r?\n/);
    const after = F.timeToUnix(F.logStartTime(startTime));
    const fixes = [];
    let lat = 0;
    let lon = 0;
    let validCount = 0;
    let fixesAfterLanding = 60;
    for (const b of lines) {
        if (b[0] !== 'B' || b.length < 35) {
            continue;
        }
        const time = parseInt(b.substr(1, 2)) * 3600 + parseInt(b.substr(3, 2)) * 60 + parseInt(b.substr(5, 2));
        if (time < after || b[24] !== 'A') {
            continue;
        }
        const absLat = parseInt(b.substr(7, 2)) + parseInt(b.substr(9, 2)) / 60 + parseInt(b.substr(11, 3)) / 60000;
        const absLon = parseInt(b.substr(15, 3)) + parseInt(b.substr(18, 2)) / 60 + parseInt(b.substr(20, 3)) / 60000;
        validCount++;
        const prevLat = lat;
        const prevLon = lon;
        lat = (b[14] === 'S') ? -absLat : absLat;
        lon = (b[23] === 'W') ? -absLon : absLon;
        const speed = G.getDistanceTo(lat, lon, prevLat, prevLon);
        const fix = { time: F.addTimeStrFormat(time) + '.000', lat: lat, lon: lon, alt: parseInt(b.substr(30, 5), 10) };
        if (removeAfterLanding && speed < 10 && validCount > 3000) {
            if (fixesAfterLanding > 0) {
                fixes.push(fix);
                fixesAfterLanding--;
            }
        } else {
            fixes.push(fix);
        }
    }
    return fixes;
}

module.exports = { readFixes };
