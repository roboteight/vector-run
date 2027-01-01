/* How much of the code the tests run: `npm run coverage`. The rules tests and the browser tests each count the lines they reach; a line counts once,
   whichever of them reached it. Files no test loads count as not covered. */
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { CoverageReport } from 'monocart-coverage-reports';

const report = () =>
  new CoverageReport({
    outputDir: 'coverage/browser',
    reports: ['lcovonly'],
    logging: 'error',
    entryFilter: (e) => /localhost:5290\/src\/.*\.ts/.test(e.url),
    sourceFilter: (p) => /src\/.*\.ts$/.test(p),
    sourcePath: (p, i) => (i.distFile ?? p).replace(/^.*?localhost[:-]5290\//, '').replace(/\?.*$/, ''),
  });
/** one test's worth */
export const cover = (entries) => report().add(entries);
export const finish = () => report().generate();

/** file → line → reached */
function read(file) {
  const out = new Map();
  if (!existsSync(file)) return out;
  let at;
  for (const l of readFileSync(file, 'utf8').split('\n')) {
    if (l.startsWith('SF:')) out.set((at = l.slice(3).replace(/^.*?(?=(src|worker)\/)/, '')), out.get(at) ?? new Map());
    else if (l.startsWith('DA:')) {
      const [n, hits] = l.slice(3).split(',').map(Number);
      out.get(at).set(n, (out.get(at).get(n) ?? 0) + hits);
    }
  }
  return out;
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const unit = read('coverage/unit/lcov.info'),
    browser = read('coverage/browser/lcov.info'),
    sum = {};
  for (const [f, lines] of unit) {
    const k = f.split('/').slice(0, 2).join('/').replace(/\/[^/]*\.[tj]s$/, ''),
      s = (sum[k] ??= { all: 0, unit: 0, browser: 0, either: 0 });
    for (const [n, hits] of lines) {
      const b = (browser.get(f)?.get(n) ?? 0) > 0;
      s.all++;
      if (hits) s.unit++;
      if (b) s.browser++;
      if (hits || b) s.either++;
    }
  }
  const total = Object.values(sum).reduce((a, s) => Object.fromEntries(Object.keys(s).map((k) => [k, (a[k] ?? 0) + s[k]])), {}),
    pct = (a, b) => `${((100 * a) / b).toFixed(1)}%`.padStart(7);
  console.log(`${'lines reached by'.padEnd(18)}  rules  browser  either   of`);
  for (const [k, s] of [...Object.entries(sum).sort(), ['ALL', total]]) console.log(k.padEnd(16), pct(s.unit, s.all), pct(s.browser, s.all), pct(s.either, s.all), String(s.all).padStart(6));
  const least = Number(process.argv[2] ?? 0);
  if ((100 * total.either) / total.all < least) {
    console.error(`Below ${least}%.`);
    process.exit(1);
  }
}
