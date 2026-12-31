/* Does every unit in the game have its own place in the model viewer, with its own link? (run with `npm run check:bestiary`, and as part of a build)
   Every kind of enemy, boss, civilian and boat named in the code has to be there: add its card to bestiary.html (or, for a civilian, its name to
   CIVS) when you add the unit. And does the viewer still load? It can't if anything it uses pulls in the game's screen. Its link is /bestiary?unit=<its code name>, or /bestiary?boss=<its code name>. */
import { existsSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'),
  types = read('src/types.ts'),
  boats = read('src/render/boats.ts'),
  page = read('bestiary.html');
/** the names in a union of names */
const names = (src, type) => {
  const m = src.match(new RegExp(`export type ${type} =([^;]*);`));
  if (!m) throw new Error(`no type called ${type}`);
  return [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
};
const units = new Set([...page.matchAll(/data-id="([^"]+)"/g)].map((m) => m[1])),
  bosses = new Set([...page.matchAll(/<article[^>]*data-boss="([^"]+)"/g)].map((m) => m[1])),
  civs = new Set([...read('src/render/civ.ts').matchAll(/\['([a-z]+)', '[^']+'/g)].map((m) => m[1])),
  civBoats = new Set([...(read('src/render/boats.ts').match(/CIV_BOATS[^=]*=([^;]*);/)?.[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1]));
const missing = [];
const need = (kind, list, has) => list.forEach((id) => has(id) || missing.push(`${kind} "${id}"`));
/* (a pick-up isn't a unit, and a gun on a sea fortress is on the fortress's card) */
need('enemy', ['EnemyType', 'UnitType', 'GroundType', 'SeaType'].flatMap((t) => names(types, t)).filter((id) => id !== 'pu' && id !== 'mount'), (id) => units.has(id));
need('boss', names(types, 'BossKind'), (id) => bosses.has(id));
need('civilian', [...names(types, 'CarKind2'), ...names(types, 'CivKind')], (id) => civs.has(id));
need('boat', names(boats, 'BoatKind'), (id) => units.has(id) || civBoats.has(id));
if (missing.length) {
  console.error(`Not in the bestiary, so they have no link of their own:\n  ${missing.join('\n  ')}`);
  process.exit(1);
}
/* the viewer's page has no score line and so on: the file that looks for them must not be reachable from it */
const seen = new Set(),
  todo = [['src/bestiary/main.ts', []]];
while (todo.length) {
  const [f, from] = todo.shift();
  if (seen.has(f)) continue;
  seen.add(f);
  if (f === 'src/ui/hud.ts') {
    console.error(`The model viewer won't load: it pulls in the game's screen through\n  ${from.join('\n  ')}`);
    process.exit(1);
  }
  /* (nor anything else that looks, as it loads, for something only the game's page has) */
  const lost = [...read(f).matchAll(/^(?:\$|(?:export )?const \w+ = \$)(?:<\w+>)?\('#([\w-]+)'\)/gm)].map((m) => m[1]).filter((id) => !page.includes(`id="${id}"`));
  if (lost.length) {
    console.error(`The model viewer won't load: its page has no #${lost.join(', #')}, wanted by\n  ${[...from, f].join('\n  ')}`);
    process.exit(1);
  }
  for (const m of read(f).matchAll(/^(?:import|export)\s+(?!type\b)[^;]*?from '(\.[^']+)'/gm)) {
    const next = `${posix.join(posix.dirname(f), m[1])}.ts`;
    if (existsSync(new URL(`../${next}`, import.meta.url))) todo.push([next, [...from, f]]);
  }
}
console.log(`Every unit has its own bestiary link (${units.size} units, ${bosses.size} bosses, ${civs.size + civBoats.size} civilians).`);
