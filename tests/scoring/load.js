// Loads the viewer's QML JavaScript libraries (src/qml/*.js) into node.
// ".pragma library" and ".import" lines are QML only: they are removed, and the imported libraries are passed in.
'use strict';
const fs = require('fs');
const path = require('path');

const QML_DIR = path.join(__dirname, '..', '..', 'src', 'qml');

function loadLibrary(file, imports) {
    const lines = fs.readFileSync(path.join(QML_DIR, file), 'utf8').split('\n');
    const importNames = [];
    const body = [];
    for (const line of lines) {
        const match = line.match(/^\.import\s+"[^"]+"\s+as\s+(\w+)/);
        if (match) {
            importNames.push(match[1]);
            body.push('');
        } else if (line.startsWith('.pragma')) {
            body.push('');
        } else {
            body.push(line);
        }
    }
    const source = body.join('\n');
    // top-level functions and variables become the members of the returned object
    const names = [];
    const re = /^(?:function|var)\s+(\w+)/gm;
    let m;
    while ((m = re.exec(source)) !== null) {
        names.push(m[1]);
    }
    const members = names.map(n => `get ${n}() { return ${n}; }`).join(',');
    // new Function instead of the vm module: vm contexts make Math calls much slower
    const factory = new Function(...importNames, source + '\nreturn {' + members + '};');
    return factory(...importNames.map(n => imports[n]));
}

const G = loadLibrary('geom.js', {});
const F = loadLibrary('functions.js', {});
const Scoring = loadLibrary('scoring.js', { G: G, F: F });

const FlightEvents = loadLibrary('flightevents.js', { G: G, F: F });

module.exports = { G, F, Scoring, FlightEvents, QML_DIR };
