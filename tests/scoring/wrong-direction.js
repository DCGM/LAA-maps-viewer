// A gate crossed in the wrong direction is missed, and its result has the time of the crossing.
// The flight is a real one, the gates are turned by 180 degrees one after the other.
// usage: node wrong-direction.js DATA_DIR START_TIME CATEGORY
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { F, Scoring } = require('./load.js');
const { readFixes } = require('./igc.js');

const [dir, startTime, category] = process.argv.slice(2);
const track = JSON.parse(fs.readFileSync(path.join(dir, 'track.json'), 'utf8'));
const categoryIndex = track.tracks.findIndex(t => t.name === category);
const crew = { speed: 126, startTime: startTime, markersOk: 0, markersNok: 0, markersFalse: 0, photosOk: 0, photosNok: 0,
               photosFalse: 0, landingScore: 0, otherPoints: 0, otherPenalty: 0, startTimeDifference: '00:00:00',
               circlingScore: 0, oppositeCount: 0 };
const fixes = readFixes(path.join(dir, 'crew-1.igc'), startTime, true);

function score(turnedGate) {
    const built = Scoring.buildTpInfos(track, categoryIndex);
    if (turnedGate >= 0) {
        built.tpinfos[turnedGate].angle = (built.tpinfos[turnedGate].angle + 180) % 360;
    }
    const flight = Scoring.evaluateFlight(built.tpinfos, built.sectorCache, fixes);
    return Scoring.scoreCrew(track.tracks[categoryIndex], flight, crew, { gates: [], speed: [], space: [], alt: [] }).gates;
}

const normal = score(-1);
let turned = 0;
normal.forEach((gate, i) => {
    assert.strictEqual(gate.wrong_direction_time, -1, gate.title);
    if (!gate.sg_hit_measured) {
        return;
    }
    const result = score(i)[i];
    assert.strictEqual(result.sg_hit_measured, false, gate.title);
    assert.strictEqual(F.addTimeStrFormat(result.wrong_direction_time), F.addTimeStrFormat(gate.tg_time_measured), gate.title);
    turned++;
});
assert.ok(turned > 0, 'the crew crossed no gate');
console.log(`wrong direction ok: ${turned} gates`);
