// SŘ 2.8.7(g)(3),(4): a marker or photo drawn more than 5 mm off, or a false one, costs its value in class A only.
// Class C has the rules of class B. 8 OK, 1 wrong and 2 false photos of 100 points.
'use strict';
const assert = require('assert');
const { Scoring } = require('./load.js');

assert.strictEqual(Scoring.getPhotosScore(8, 1, 2, 100, 'A-RAL1'), 500);
assert.strictEqual(Scoring.getPhotosScore(8, 1, 2, 100, 'B-RAL2'), 800);
assert.strictEqual(Scoring.getPhotosScore(8, 1, 2, 100, 'C-RAL1'), 800);
assert.strictEqual(Scoring.getMarkersScore(8, 1, 2, 100, 'A-RAL1'), 500);
assert.strictEqual(Scoring.getMarkersScore(8, 1, 2, 100, 'B-RAL2'), 800);
assert.strictEqual(Scoring.getMarkersScore(8, 1, 2, 100, 'C-RAL1'), 800);
console.log('wrong and false photos ok');
