// Built by Nityant Singhal — © 2026 Nityant Singhal. All Rights Reserved.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const DIST = path.resolve(process.cwd(), 'dist');
const BUDGET_GZIP_BYTES = 750 * 1024;

function fail(msg) {
  console.error(`[VERIFY FAIL] ${msg}`);
  process.exit(1);
}

if (!fs.existsSync(DIST)) fail('dist/ folder missing — run npm run build first.');

const walk = (dir) => {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
};

const files = walk(DIST);
const rel = files.map((f) => path.relative(DIST, f).replace(/\\/g, '/'));

if (!rel.includes('index.html')) fail('dist/index.html missing.');
if (!rel.includes('manifest.json')) fail('dist/manifest.json missing.');

const jsFiles = rel.filter((f) => f.endsWith('.js'));
if (!jsFiles.some((f) => /three/i.test(f))) fail('Manual three chunk missing in dist/.');
if (!jsFiles.some((f) => /^assets\/index-.*\.js$/i.test(f))) fail('Main app chunk missing in dist/.');

const mapFiles = rel.filter((f) => f.endsWith('.map'));
if (mapFiles.length > 0) fail(`Source maps found in dist/: ${mapFiles.join(', ')}`);

let rawTotal = 0;
let gzipTotal = 0;
const report = [];

for (const file of files) {
  const name = path.relative(DIST, file).replace(/\\/g, '/');
  if (!/\.(js|css|html|svg|json|webmanifest)$/i.test(name)) continue;
  const buf = fs.readFileSync(file);
  const gz = zlib.gzipSync(buf);
  rawTotal += buf.length;
  gzipTotal += gz.length;
  report.push({ name, raw: buf.length, gz: gz.length });
}

report.sort((a, b) => b.gz - a.gz);
console.log('=== CRAZY BEACH RIDE BUILD VERIFICATION ===');
for (const r of report) {
  console.log(`  ${r.name.padEnd(36)} ${(r.raw / 1024).toFixed(1).padStart(7)} KB raw | ${(r.gz / 1024).toFixed(1).padStart(6)} KB gz`);
}
console.log(`----------------------------------------------------------------`);
console.log(`  TOTAL                                ${(rawTotal / 1024).toFixed(1).padStart(7)} KB raw | ${(gzipTotal / 1024).toFixed(1).padStart(6)} KB gz (budget: 750.0 KB)`);

if (gzipTotal >= BUDGET_GZIP_BYTES) {
  fail(`Gzipped total ${(gzipTotal / 1024).toFixed(1)} KB exceeds 750 KB budget.`);
}
console.log('[VERIFY PASS] All dist checks & gzip budget passed!');
