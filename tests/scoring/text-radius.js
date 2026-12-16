// Some track files have the radius as text. Such a gate is scored like a gate with a number, also where the log has
// a gap of some minutes over the gate.
// usage: node text-radius.js DATA_DIR START_TIME CATEGORY
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { F, Scoring } = require('./load.js');
const { readFixes } = require('./igc.js');

const [dir, startTime, category] = process.argv.slice(2);
const track = JSON.parse(fs.readFileSync(path.join(dir, 'track.json'), 'utf8'));
const categoryIndex = track.tracks.findIndex(t => t.name === category);
const allFixes = readFixes(path.join(dir, 'crew-1.igc'), startTime, true);

function crossings(radius, fixes) {
    track.tracks[categoryIndex].default_radius = radius;
    const built = Scoring.buildTpInfos(track, categoryIndex);
    return Scoring.evaluateFlight(built.tpinfos, built.sectorCache, fixes).tpiData.map(t => [t.name, t.time, t.hit]);
}

const normal = crossings(525, allFixes);
assert.deepStrictEqual(crossings('525', allFixes), normal);

let gaps = 0;
for (const gate of normal.filter(g => F.timeToUnix(g[1]) > 0)) {
    const time = F.timeToUnix(gate[1]);
    const fixes = allFixes.filter(f => Math.abs(F.timeToUnix(f.time) - time) > 60);
    assert.deepStrictEqual(crossings('525', fixes), crossings(525, fixes), gate[0]);
    gaps++;
}
assert.ok(gaps > 0, 'the crew crossed no gate');
console.log(`text radius ok: ${gaps} gates`);
