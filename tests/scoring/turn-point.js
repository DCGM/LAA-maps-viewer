// A turn point is passed if a position is in its circle, or if the line between two positions crosses the circle.
// usage: node turn-point.js DATA_DIR CATEGORY
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { G, Scoring } = require('./load.js');

const [dir, category] = process.argv.slice(2);
const track = JSON.parse(fs.readFileSync(path.join(dir, 'track.json'), 'utf8'));
const categoryIndex = track.tracks.findIndex(t => t.name === category);
const count = Scoring.buildTpInfos(track, categoryIndex).tpinfos.length;
assert.ok(count > 0);

// flies past the turn point: closest offset * radius, from before to after (in radii, 0 is the closest place)
function passed(index, offset, before, after) {
    const built = Scoring.buildTpInfos(track, categoryIndex);
    const tp = built.tpinfos[index];
    const side = G.getCoordByDistanceBearing(tp.lat, tp.lon, tp.angle + 90, offset * tp.radius);
    const fixes = [before, after].map((along, i) => {
        const place = G.getCoordByDistanceBearing(side.lat, side.lon, tp.angle, along * tp.radius);
        return { time: `10:00:0${i}.000`, lat: place.lat, lon: place.lon, alt: 500 };
    });
    return Scoring.evaluateFlight(built.tpinfos, built.sectorCache, fixes).tpiData[index].hit;
}

for (let i = 0; i < count; i++) {
    assert.strictEqual(passed(i, 0.9, -0.6, 0.6), true, 'the line crosses the circle');
    assert.strictEqual(passed(i, 1.1, -0.6, 0.6), false, 'the line is outside');
    assert.strictEqual(passed(i, 0.9, -1.2, -0.6), false, 'the flight ends before the circle');
    assert.strictEqual(passed(i, 0.5, -1.5, 0), true, 'a position is in the circle');
    assert.strictEqual(passed(i, 0.5, 0, 0), true, 'two equal positions in the circle');
    assert.strictEqual(passed(i, 1.1, 0, 0), false, 'two equal positions outside');
}
console.log(`turn point ok: ${count} points`);
