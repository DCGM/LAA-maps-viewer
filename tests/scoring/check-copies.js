// The score helpers in src/qml/scoring.js are copies of the main.qml functions, until main.qml calls
// scoring.js. This check fails when the two differ in more than white space and // comments.
'use strict';
const fs = require('fs');
const path = require('path');
const { QML_DIR } = require('./load.js');

const NAMES = ['calcPointScore', 'getMinAltScore', 'getMaxAltScore', 'getAltScore', 'getSGScore', 'getTPScore',
    'getTGScore', 'getSpeedSectionScore', 'getMarkersScore', 'getPhotosScore', 'getTakeOffScore', 'getGyreScore',
    'getOppositeDirScore', 'getAltSecScore', 'getSpaceSecScore'];

// Text of "function name(...) { ... }" without comments and white space.
function functionText(source, name) {
    const start = source.indexOf('function ' + name + '(');
    if (start < 0) {
        return undefined;
    }
    let depth = 0;
    let end = source.indexOf('{', start);
    for (; end < source.length; end++) {
        if (source[end] === '{') {
            depth++;
        } else if (source[end] === '}') {
            depth--;
            if (depth === 0) {
                break;
            }
        }
    }
    return source.substring(start, end + 1).replace(/\/\/[^\n]*/g, '').replace(/\s+/g, '');
}

const mainQml = fs.readFileSync(path.join(QML_DIR, 'main.qml'), 'utf8');
const scoringJs = fs.readFileSync(path.join(QML_DIR, 'scoring.js'), 'utf8');
let failed = false;
for (const name of NAMES) {
    const inMain = functionText(mainQml, name);
    const inScoring = functionText(scoringJs, name);
    if (inMain === undefined || inMain !== inScoring) {
        console.log(`${name}: main.qml and scoring.js differ`);
        failed = true;
    }
}
console.log(failed ? 'FAIL' : `ok: ${NAMES.length} functions are the same`);
process.exit(failed ? 1 : 0);
