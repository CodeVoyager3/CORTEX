#!/usr/bin/env node
/**
 * CORTEX PR Impact Guard — Manual Precision / Recall / F1 Scorer
 *
 * Usage:
 *   node eval/score.js                    # reads eval/dataset.json (falls back to dataset.example.json)
 *   node eval/score.js path/to/file.json  # reads a custom dataset
 */
const fs = require('node:fs');
const path = require('node:path');

const evalDir = __dirname;
const customPath = process.argv[2];
const defaultDataset = path.join(evalDir, 'dataset.json');
const exampleDataset = path.join(evalDir, 'dataset.example.json');

let datasetPath;
let isExample = false;

if (customPath) {
  datasetPath = path.resolve(process.cwd(), customPath);
} else if (fs.existsSync(defaultDataset)) {
  datasetPath = defaultDataset;
} else {
  datasetPath = exampleDataset;
  isExample = true;
}

const raw = fs.readFileSync(datasetPath, 'utf-8');
const entries = JSON.parse(raw);

if (!Array.isArray(entries) || entries.length === 0) {
  console.error('Dataset must be a non-empty JSON array.');
  process.exit(1);
}

function norm(p) {
  return String(p).replace(/\\/g, '/').replace(/^\/+/, '').trim();
}

function computeStats(rows) {
  let tp = 0;
  let fp = 0;
  let fn = 0;

  for (const r of rows) {
    tp += r.tp;
    fp += r.fp;
    fn += r.fn;
  }

  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

  return { tp, fp, fn, precision, recall, f1 };
}

function pct(v) {
  return `${(v * 100).toFixed(1)}%`;
}

const scored = entries.map((entry) => {
  const expected = new Set((entry.expectedImpactedFiles || []).map(norm).filter(Boolean));
  const predicted = new Set((entry.predictedImpactedFiles || []).map(norm).filter(Boolean));

  let tp = 0;
  let fp = 0;
  let fn = 0;

  for (const f of predicted) {
    if (expected.has(f)) tp++;
    else fp++;
  }
  for (const f of expected) {
    if (!predicted.has(f)) fn++;
  }

  return {
    id: entry.id || `${entry.repo}#${entry.prNumber}`,
    resolution: entry.resolution || 'unknown',
    tp,
    fp,
    fn,
  };
});

if (isExample) {
  console.log('NOTE: Using dataset.example.json (template). Copy to eval/dataset.json with real PRs.\n');
}

console.log(`Dataset: ${path.basename(datasetPath)} (${scored.length} PR(s))\n`);
console.log('| PR | Mode | TP | FP | FN | Precision | Recall |');
console.log('| --- | --- | ---: | ---: | ---: | ---: | ---: |');
for (const r of scored) {
  const p = r.tp + r.fp > 0 ? r.tp / (r.tp + r.fp) : 0;
  const rec = r.tp + r.fn > 0 ? r.tp / (r.tp + r.fn) : 0;
  console.log(`| ${r.id} | ${r.resolution} | ${r.tp} | ${r.fp} | ${r.fn} | ${pct(p)} | ${pct(rec)} |`);
}

const overall = computeStats(scored);
console.log('\n### Summary');
console.log(`- **Overall** (${scored.length} PRs): Precision **${pct(overall.precision)}**, Recall **${pct(overall.recall)}**, F1 **${pct(overall.f1)}** (TP=${overall.tp}, FP=${overall.fp}, FN=${overall.fn})`);

const tiers = [...new Set(scored.map((r) => r.resolution))];
for (const tier of tiers) {
  const subset = scored.filter((r) => r.resolution === tier);
  const s = computeStats(subset);
  console.log(`- **${tier}** (${subset.length} PRs): Precision **${pct(s.precision)}**, Recall **${pct(s.recall)}**, F1 **${pct(s.f1)}** (TP=${s.tp}, FP=${s.fp}, FN=${s.fn})`);
}
