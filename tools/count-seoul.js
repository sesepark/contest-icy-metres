// Lengths in Seoul's list of heated road stretches (OA-22584, 1 October 2026 edition)
const fs = require("fs"), path = require("path");
const text = new TextDecoder("euc-kr").decode(fs.readFileSync(path.join(__dirname, "seoul_road_heating_20261001.csv")));
const lines = text.trim().split(/\r?\n/).slice(1);
const lengths = lines.map(r => Number(r.split(",").pop().replace(/"/g, ""))).filter(m => m > 0).sort((a, b) => a - b);
const bins = Array(11).fill(0);
lengths.forEach(m => bins[Math.min(10, Math.ceil(m / 50) - 1)]++);
const seoul = { stretches: lengths.length, total: Math.round(lengths.reduce((a, b) => a + b, 0)),
  middle: lengths[lengths.length / 2], upTo100: lengths.filter(m => m <= 100).length, upTo50: lengths.filter(m => m <= 50).length, bins };
fs.writeFileSync(path.join(__dirname, "../seoul.js"), "const SEOUL = " + JSON.stringify(seoul) + ";\n");
console.log(seoul);
