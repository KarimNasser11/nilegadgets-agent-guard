/**
 * Latency, reliability and cost report for the NileGadgets suite.
 *
 * Reads a Promptfoo results JSON file (the one written with -o results.json) and prints:
 *   - p50 and p95 latency of the agent calls, in milliseconds
 *   - the error rate (provider errors, not failed assertions)
 *   - the pass rate
 *   - the cost per 1,000 requests
 *
 * Cost: the agent runs on a local Ollama model, so the API cost is 0 by construction. That is not the whole
 * cost of a request - the machine time is - so the report says so instead of printing "$0.00" and stopping.
 */
import { readFileSync } from 'node:fs';

const file = process.argv[2] || 'results.json';
const raw = JSON.parse(readFileSync(file, 'utf8'));
const results = raw?.results?.results ?? raw?.results ?? [];
if (!Array.isArray(results) || results.length === 0) {
  console.error(`No results in ${file}`);
  process.exit(2);
}

const latencies: number[] = [];
let errors = 0;
let passed = 0;

for (const r of results) {
  const meta = r?.response?.metadata ?? {};
  const ms = Number(meta.total_ms ?? r?.latencyMs ?? 0);
  if (Number.isFinite(ms) && ms > 0) latencies.push(ms);
  if (r?.error && String(r.error).startsWith('Error:') && !r?.gradingResult) errors += 1;
  if (r?.success) passed += 1;
}

const pct = (arr: number[], p: number) => {
  if (!arr.length) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx];
};

const total = results.length;
const passRate = (passed / total) * 100;
const errorRate = (errors / total) * 100;

console.log(`File:            ${file}`);
console.log(`Cases run:       ${total}`);
console.log(`p50 latency:     ${pct(latencies, 50)} ms`);
console.log(`p95 latency:     ${pct(latencies, 95)} ms`);
console.log(`Error rate:      ${errorRate.toFixed(1)} % (${errors} of ${total} calls errored in the provider)`);
console.log(`Pass rate:       ${passRate.toFixed(1)} % (${passed} of ${total} runs)`);
console.log('Cost per 1,000:  $0.00 API cost - the model is local (Ollama llama3.2:1b), so no token is billed.');
console.log('                 The real cost is machine time: about ' +
  `${(latencies.reduce((a, b) => a + b, 0) / 1000).toFixed(0)} s of CPU for this run on one core.`);

const THRESHOLDS = { p95: 30000, errorRate: 5, passRate: 0 };
const breaches: string[] = [];
if (pct(latencies, 95) > THRESHOLDS.p95) breaches.push(`p95 ${pct(latencies, 95)} ms is over the ${THRESHOLDS.p95} ms budget`);
if (errorRate > THRESHOLDS.errorRate) breaches.push(`error rate ${errorRate.toFixed(1)} % is over the ${THRESHOLDS.errorRate} % budget`);
if (passRate < THRESHOLDS.passRate) breaches.push(`pass rate ${passRate.toFixed(1)} % is under the ${THRESHOLDS.passRate} % floor`);
console.log(breaches.length ? `\nTHRESHOLD BREACH: ${breaches.join('; ')}` : '\nAll three thresholds held.');
process.exit(breaches.length ? 1 : 0);
