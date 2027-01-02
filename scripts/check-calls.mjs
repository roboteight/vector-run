/* Lists which radio calls are said on the dot (over anyone talking), which are about what's coming up (and break in), which are never lost, and which are just chatter, and checks that every
   on-the-dot phrase in src/ui/radio.ts still matches a call in the game: node scripts/check-calls.mjs [list] */
import fs from 'node:fs';
let src = fs.readFileSync('src/ui/radio.ts', 'utf8'),
  bad = 0;
const list = (name) => {
    const from = src.indexOf('const ' + name + ' = new RegExp('),
      block = src.slice(from, src.indexOf("].join('|')", from)).replace(/\/\*[\s\S]*?\*\//g, '');
    return [...block.matchAll(/String\.raw`([^`]*)`|`([^`]*)`/g)].flatMap((m) => (m[1] ?? m[2].replace(/\\\\/g, '\\')).split(/\|(?![^(]*\))/));
  },
  phrases = list('NOW'),
  keeps = list('KEEP'),
  aheads = list('AHEAD'),
  ahead = new RegExp(aheads.join('|'), 'i'),
  advice = new RegExp(/ADVICE = \/(.*)\/;/.exec(src)[1].replace(/\^/g, '').replace(/\)\|/, ')|')),
  keep = new RegExp(keeps.join('|')),
  re = new RegExp(phrases.join('|'), 'i'),
  calls = [];
for (const f of fs.readdirSync('src/game').filter((f) => f.endsWith('.ts'))) {
  const t = fs.readFileSync('src/game/' + f, 'utf8');
  for (const m of t.matchAll(/\b(?:radio|call)\(\s*'(base|copilot|guard|ship|pilot)'/g)) {
    let d = 0,
      k = t.indexOf('(', m.index);
    const a = k;
    for (; k < t.length; k++) {
      if (t[k] === '(') d++;
      if (t[k] === ')' && !--d) break;
    }
    calls.push({ at: f + ':' + t.slice(0, m.index).split('\n').length, who: m[1], text: t.slice(a + 1, k).replace(/\s+/g, ' ').replace(/’|\\'/g, "'") });
  }
}
const kind = (c) => (advice.test(c.text) ? 'ahead' : re.test(c.text) ? 'now' : ahead.test(c.text) || /dead ahead!|is back!/.test(c.text) ? 'ahead' : c.who === 'base' || keep.test(c.text) ? 'kept' : 'chatter');
for (const p of [...phrases, ...keeps, ...aheads]) if (!calls.some((c) => new RegExp(p, 'i').test(c.text))) (bad++, console.log('No call has this in it any more:', p));
if (process.argv[2]) for (const k of ['now', 'ahead', 'kept', 'chatter']) (console.log('\n== ' + k), calls.filter((c) => kind(c) === k).forEach((c) => console.log(c.at, c.who, c.text.slice(c.text.indexOf(',') + 2, 120))));
console.log(calls.length, 'calls:', ['now', 'ahead', 'kept', 'chatter'].map((k) => calls.filter((c) => kind(c) === k).length + ' ' + k).join(', ') + '.', bad ? bad + ' phrases match nothing' : 'Every phrase matches.');
process.exit(bad ? 1 : 0);
