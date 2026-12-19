/* Check the level standards (src/level/rules.ts) over many layouts: `npm run check:levels`, or with how many seeds and
   sectors to try, `npm run check:levels -- 300 26`. Exits with an error if any layout breaks a rule. */
import { createServer } from 'vite';

const seeds = Number(process.argv[2]) || 100,
  sectors = Number(process.argv[3]) || 26;
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
let bad = 0;
try {
  const { level } = await server.ssrLoadModule('/src/level/generate.ts'),
    { broken, spdOf, battles } = await server.ssrLoadModule('/src/level/rules.ts'),
    avg = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  const why = {};
  for (let n = 1; n <= sectors; n++) {
    const rows = [];
    for (let i = 0; i < seeds; i++) {
      const t = performance.now(),
        L = level(i * 1009 + 7, n),
        ms = performance.now() - t,
        out = broken(L, n);
      if (out.length) bad++;
      for (const o of out) (why[`sector ${n}: ${o.replace(/[\d.]+( s|%)/g, '#$1')}`] ??= []).push(i * 1009 + 7);
      rows.push({ L, ms, ok: !out.length });
    }
    const f = (k) => avg(rows.map((r) => r.L[k].length)).toFixed(1);
    console.log(
      `${String(n).padStart(2)}  ${String(Math.round(rows[0].L.len / spdOf(n))).padStart(3)}-${Math.round(rows.at(-1).L.len / spdOf(n))} s  good ${rows.filter((r) => r.ok).length}/${seeds}  tries ${avg(rows.map((r) => r.L.tries)).toFixed(1)} (most ${Math.max(...rows.map((r) => r.L.tries))})  ${Math.max(...rows.map((r) => r.ms)).toFixed(0)} ms at most  battles ${avg(rows.map((r) => battles(r.L).length)).toFixed(1)}  checkpoints ${f('flags')}  forks ${f('forks')}  gates ${f('gates')}  towers ${f('towers')}  carriers ${f('carriers')}  hidden paths ${f('secrets')}`,
    );
  }
  for (const [k, v] of Object.entries(why).sort((a, b) => b[1].length - a[1].length)) console.log(`  ${v.length} × ${k} (seed ${v[0]})`);
  console.log(bad ? `${bad} layouts break a rule.` : `All ${seeds * sectors} layouts keep to every rule.`);
} finally {
  await server.close();
}
process.exitCode = bad ? 1 : 0;
