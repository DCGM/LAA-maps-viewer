// Scores the crews of a competition again from their IGC files and compares the result with results.csv
// as the viewer saved it. Only rows whose trackHash matches the category of the track file can match.
// usage: node run.js TRACK_JSON IGC_DIR RESULTS_CSV [--verbose]
// Prints one line per crew and a TOTAL line with the counts. Exits with 1 when a crew with a matching
// trackHash differs (gate times, TP or SG hits, speed of a section, or the total points).
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { F, Scoring } = require('./load.js');
const { readFixes } = require('./igc.js');

const args = process.argv.slice(2).filter(a => !a.startsWith('--'));
const verbose = process.argv.includes('--verbose');
const [trackFile, igcDir, resultsFile] = args;

// results.csv columns, see writeCSV in main.qml
const COL = {
    name: 0, markersOk: 1, markersNok: 2, markersFalse: 3, photosOk: 4, photosNok: 5, photosFalse: 6,
    landingScore: 7, otherPoints: 8, otherPenalty: 15, points: 17, trackHash: 30, speed: 31, startTime: 32,
    category: 33, wptScoreDetails: 34, speedSections: 35, spaceSections: 36, altSections: 37, filename: 38,
    startTimeDifference: 43, circlingScore: 45, oppositeCount: 46
};

function parseCsvLine(line) {
    const out = [];
    const re = /"((?:[^"\\]|\\.)*)"/g;
    let m;
    while ((m = re.exec(line)) !== null) {
        out.push(m[1]);
    }
    return out;
}

function findIgc(dir, name) {
    const direct = path.join(dir, name);
    if (fs.existsSync(direct)) {
        return direct;
    }
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.isDirectory()) {
            const found = findIgc(path.join(dir, entry.name), name);
            if (fs.existsSync(found)) {
                return found;
            }
        }
    }
    return direct;
}

// Score details of a CSV column: objects separated by "; " (older files) or one JSON array; the viewer reads both
// with split("; ") and ListModel.append.
function parseDetails(text) {
    const items = [];
    if (text === undefined || text === '') {
        return items;
    }
    for (const part of text.split('; ')) {
        const value = JSON.parse(F.replaceSingleQuotes(part));
        if (Array.isArray(value)) {
            items.push(...value);
        } else {
            items.push(value);
        }
    }
    return items;
}

function number(row, column) {
    return parseFloat(row[column]) || 0;
}

const track = JSON.parse(fs.readFileSync(trackFile, 'utf8'));
const rows = fs.readFileSync(resultsFile, 'utf8').split('\n').slice(1).filter(l => l.trim() !== '').map(parseCsvLine);
const noManual = { gates: [], speed: [], alt: [], space: [] };

const total = { crews: 0, evaluated: 0, hashOk: 0, gates: 0, timeDiff: 0, tpDiff: 0, sgDiff: 0, sumDiff: 0, noIgc: 0 };
let failed = false;
for (const r of rows) {
    const name = r[COL.name];
    const category = r[COL.category];
    const filename = r[COL.filename];
    total.crews++;
    if (!filename || !r[COL.wptScoreDetails]) {
        continue;
    }
    const categoryIndex = track.tracks.findIndex(t => t.name === category);
    if (categoryIndex < 0) {
        console.log(`${name}: category ${category} not in track`);
        continue;
    }
    const trItem = track.tracks[categoryIndex];
    const hashOk = crypto.createHash('md5').update(JSON.stringify(trItem)).digest('hex') === r[COL.trackHash];
    if (hashOk) {
        total.hashOk++;
    }
    const igcPath = findIgc(igcDir, filename);
    if (!fs.existsSync(igcPath)) {
        total.noIgc++;
        console.log(`${name}: missing ${filename}`);
        continue;
    }
    let manual;
    try {
        manual = {
            gates: parseDetails(r[COL.wptScoreDetails]),
            speed: parseDetails(r[COL.speedSections]),
            space: parseDetails(r[COL.spaceSections]),
            alt: parseDetails(r[COL.altSections])
        };
    } catch (e) {
        console.log(`${name}: cannot parse the score details`);
        continue;
    }
    const crew = {
        speed: parseInt(r[COL.speed]), startTime: r[COL.startTime],
        markersOk: number(r, COL.markersOk), markersNok: number(r, COL.markersNok),
        markersFalse: number(r, COL.markersFalse), photosOk: number(r, COL.photosOk),
        photosNok: number(r, COL.photosNok), photosFalse: number(r, COL.photosFalse),
        landingScore: number(r, COL.landingScore), otherPoints: number(r, COL.otherPoints),
        otherPenalty: number(r, COL.otherPenalty), startTimeDifference: r[COL.startTimeDifference],
        circlingScore: number(r, COL.circlingScore), oppositeCount: number(r, COL.oppositeCount)
    };

    const fixes = readFixes(igcPath, crew.startTime, true);
    const built = Scoring.buildTpInfos(track, categoryIndex);
    const flight = Scoring.evaluateFlight(built.tpinfos, built.sectorCache, fixes);
    const automatic = Scoring.scoreCrew(trItem, flight, crew, noManual);
    const scored = Scoring.scoreCrew(trItem, flight, crew, manual);
    total.evaluated++;

    // measured values and automatic gate points against the stored ones
    const diffs = [];
    let sumExpected = 0;
    let sumGot = 0;
    for (const g of automatic.gates) {
        const ex = manual.gates.find(x => x.tid === g.tid);
        if (!ex) {
            diffs.push(`tid ${g.tid} missing in expected`);
            continue;
        }
        total.gates++;
        sumExpected += Math.max(ex.tg_score, 0) + Math.max(ex.tp_score, 0) + Math.max(ex.sg_score, 0);
        sumGot += Math.max(g.tg_score, 0) + Math.max(g.tp_score, 0) + Math.max(g.sg_score, 0);
        if (ex.tg_time_measured !== g.tg_time_measured) {
            total.timeDiff++;
            diffs.push(`${g.title}[${g.tid}] time exp=${F.addTimeStrFormat(ex.tg_time_measured)}`
                       + ` got=${F.addTimeStrFormat(g.tg_time_measured)}`);
        }
        if (ex.tp_hit_measured !== g.tp_hit_measured) {
            total.tpDiff++;
            diffs.push(`${g.title}[${g.tid}] tp exp=${ex.tp_hit_measured} got=${g.tp_hit_measured}`);
        }
        if (ex.sg_hit_measured !== g.sg_hit_measured) {
            total.sgDiff++;
            diffs.push(`${g.title}[${g.tid}] sg exp=${ex.sg_hit_measured} got=${g.sg_hit_measured}`);
        }
    }
    if (Math.round(sumExpected) !== Math.round(sumGot)) {
        total.sumDiff++;
    }
    automatic.speedSections.forEach((s, k) => {
        const ex = manual.speed[k];
        total.speedSections = (total.speedSections || 0) + 1;
        if (!ex || ex.calculatedSpeed !== s.calculatedSpeed) {
            total.speedDiff = (total.speedDiff || 0) + 1;
            diffs.push(`speed ${s.startPointName}-${s.endPointName} exp=${ex && ex.calculatedSpeed}`
                       + ` got=${s.calculatedSpeed}`);
        }
    });

    // total points with the manual values, as the "Body" column
    total.totals = (total.totals || 0) + 1;
    if (scored.total !== number(r, COL.points)) {
        total.totalDiff = (total.totalDiff || 0) + 1;
        diffs.push(`TOTAL exp=${number(r, COL.points)} got=${scored.total} (${JSON.stringify(scored.sums)})`);
    }
    if (hashOk && diffs.length > 0) {
        failed = true;
    }
    const missed = automatic.gates.filter(g => g.tg_time_measured === 0 && (g.type & 6)).length;
    const wrongDirection = flight.events.filter(e => !e.ok).length;
    console.log(`${hashOk ? 'H' : 'h'} ${diffs.length ? 'DIFF' : 'ok  '} ${name} [${category}] ${filename}`
                + ` fixes=${fixes.length} gatesum exp=${Math.round(sumExpected)} got=${Math.round(sumGot)}`
                + ` missed=${missed} wrongDirCrossings=${wrongDirection}`);
    if (verbose || diffs.length > 0) {
        for (const d of diffs) {
            console.log('      ' + d);
        }
    }
}
console.log('TOTAL', JSON.stringify(total));
process.exit(failed ? 1 : 0);
