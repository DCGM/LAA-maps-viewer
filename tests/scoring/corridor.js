// A corridor (space section) on a polyline leg without a polygon follows the straight line between the two points:
// a flight on that line stays inside, a flight that goes 300 m beside it leaves once.
// usage: node corridor.js TRACK_JSON
'use strict';
const assert = require('assert');
const fs = require('fs');
const { G, Scoring } = require('./load.js');

const track = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const { tpinfos, sectorCache } = Scoring.buildTpInfos(track, 0);
const from = tpinfos.find(t => t.tid === sectorCache[0].start);
const to = tpinfos.find(t => t.tid === sectorCache[0].end);

// a fix every second on the line extended by half a leg at both ends, offset meters beside it in the middle
function fly(offset) {
    const bearing = G.getBearingTo(from.lat, from.lon, to.lat, to.lon);
    const fixes = [];
    for (let i = 0; i <= 80; i++) {
        const k = i / 40 - 0.5;
        const p = G.getCoordByDistanceBearing(from.lat + k * (to.lat - from.lat), from.lon + k * (to.lon - from.lon),
                                              bearing + 90, i > 35 && i < 45 ? offset : 0);
        fixes.push({ time: '10:' + String(Math.floor(i / 60)).padStart(2, '0') + ':' + String(i % 60).padStart(2, '0'),
                     lat: p.lat, lon: p.lon, alt: 2000 });
    }
    return Scoring.evaluateFlight(Scoring.buildTpInfos(track, 0).tpinfos, sectorCache, fixes).sectionSpace[0];
}

const inside = fly(0);
assert.strictEqual(inside.entries_out, 0, 'on the line: ' + JSON.stringify(inside));
const outside = fly(300);
assert.strictEqual(outside.entries_out, 1, '300 m beside: ' + JSON.stringify(outside));
assert.strictEqual(outside.time_spent_out, 9, '300 m beside: ' + JSON.stringify(outside));
console.log('corridor ok');
