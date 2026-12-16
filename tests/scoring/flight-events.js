// Flight events of a made-up flight: a track of 20 km to the north with a gate in the middle.
'use strict';
const assert = require('assert');
const { G, F, FlightEvents } = require('./load.js');

function gate(name, lat, tpEnabled) {
    const a = G.getCoordByDistanceBearing(lat, 16, 90, 200);
    const b = G.getCoordByDistanceBearing(lat, 16, 270, 200);
    return { name: name, lat: lat, lon: 16, radius: 200, tp_enabled: tpEnabled, angle: 90,
             gateALat: a.lat, gateALon: a.lon, gateBLat: b.lat, gateBLon: b.lon };
}
const track = { tpinfos: [gate('start', 49.0, true), gate('middle', 49.09, false), gate('end', 49.18, true)],
                legs: [[{ lat: 49.0, lon: 16 }, { lat: 49.09, lon: 16 }], [{ lat: 49.09, lon: 16 }, { lat: 49.18, lon: 16 }]] };

// parts of the flight: [seconds, speed to the north in m/s]; speed null: no fixes
function events(parts) {
    const fixes = [];
    let time = 36000;
    let lat = 48.98;
    for (const [seconds, speed] of parts) {
        for (let i = 0; i < seconds; i++) {
            if (speed !== null) {
                fixes.push({ time: F.addTimeStrFormat(time) + '.000', lat: lat, lon: 16 });
            }
            lat += (speed === null ? 40 : speed) / 111200;
            time++;
        }
    }
    return FlightEvents.flightEvents(track, fixes).map(e => e.type + (e.name ? ' ' + e.name : ''));
}

assert.deepStrictEqual(events([[60, 0], [700, 40], [60, 0]]), ['takeoff', 'landing'], 'normal flight');
assert.deepStrictEqual(events([[60, 0], [350, 40], [60, -40], [410, 40], [60, 0]]),
                       ['takeoff', 'againstTrack', 'wrongDirection middle', 'landing'], 'turn back over the middle gate');
assert.deepStrictEqual(events([[60, 0], [200, 40], [20, null], [480, 40], [60, 0]]), ['takeoff', 'gap', 'landing'], 'no fixes');
assert.deepStrictEqual(events([[60, 0], [700, 40], [300, 0], [100, 40], [60, 0]]),
                       ['takeoff', 'landing', 'nextFlight', 'landing'], 'another flight in the log');
assert.deepStrictEqual(events([[60, 0], [300, 40], [10, 2], [390, 40], [60, 0]]), ['takeoff', 'landing'], 'touch and go');
console.log('flight events ok');
