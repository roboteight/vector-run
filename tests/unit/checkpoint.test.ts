import { describe, expect, it } from 'vitest';
import { carrierDue } from '../../src/game/carrier';
import { checkpoints } from '../../src/game/update';
import { clearCp, fromCp, loadCp, saveCp, sectorStart } from '../../src/game/run';
import type { Checkpoint } from '../../src/types';
import { G, setMode } from '../../src/state';
import { story } from './help';

const KEY = 'vector-run-checkpoint';
const cp = (sector: number, more = {}) => ({ sector, z: 900, n: 3, of: 5, boss: true, score: 1200, ...more }) as unknown as Checkpoint;

describe('checkpoints', () => {
  it('come back as they were saved', () => {
    story();
    saveCp(cp(4));
    expect(loadCp()).toMatchObject({ sector: 4, z: 900, n: 3, score: 1200, boss: true });
  });
  it('are gone once cleared', () => {
    story();
    saveCp(cp(4));
    clearCp();
    expect(loadCp()).toBeNull();
  });
  it('from Level select never replace the story one', () => {
    story();
    saveCp(cp(4));
    story().solo = 1;
    saveCp(cp(9));
    expect(loadCp()!.sector).toBe(4);
  });
  it('that are damaged count as none', () => {
    localStorage.setItem(KEY, '{"sector":');
    expect(loadCp()).toBeNull();
  });
  it('from past the last sector count as none', () => {
    localStorage.setItem(KEY, JSON.stringify(cp(20, { v: 5 })));
    expect(loadCp()).toBeNull();
  });
  it('from before the four newer sectors move on to the same boss, at its start', () => {
    /* the 11th boss then is the 15th now: sectors 11, 12, 13 and 14 came in since */
    localStorage.setItem(KEY, JSON.stringify(cp(11)));
    expect(loadCp()).toMatchObject({ sector: 15, z: 0, boss: false, start: true });
  });
  it('from before only the last of them move on by one', () => {
    localStorage.setItem(KEY, JSON.stringify(cp(14, { v: 4 })));
    expect(loadCp()!.sector).toBe(15);
  });
  it('from early sectors stay where they were, however old', () => {
    localStorage.setItem(KEY, JSON.stringify(cp(6)));
    expect(loadCp()).toMatchObject({ sector: 6, z: 900, boss: true });
  });
});

/* (Chris: sector 9 had two carrier fights in a row) */
describe('a carrier that was on its way when you passed the checkpoint', () => {
  const pending = (z: number) => cp(9, { seed: 7, v: 5, cv: 1, z, boss: false });
  const coming = (c: Checkpoint) => {
    fromCp(c);
    setMode('play');
    G.live = true as never;
    G.z = Math.max(G.z, 1);
    G.cave = 1 as never; // (nothing starts yet: only what is due)
    carrierDue();
    return G.cvAt!.length;
  };
  it('still comes once when you go on from there', () => {
    const past = story(9).L.carriers[0] + 5;
    expect(coming(pending(past))).toBe(1);
  });
  it('comes once, not twice, when you start the sector again', () => {
    const past = story(9).L.carriers[0] + 5;
    expect(coming(sectorStart(pending(past)))).toBe(1);
  });
  it('comes once when the checkpoint has moved to before it', () => {
    expect(coming(pending(story(9).L.carriers[0] - 400))).toBe(1);
  });
  it('doesn’t come back on a retry once you have fought it', () => {
    const boss = story(9).L.flags.at(-1)!.z;
    expect(coming(pending(boss))).toBe(1);
    checkpoints();
    expect(G.cp!.cv).toBe(1); // (not fought yet: still owed)
    G.cvAt = []; // (it came, and the fight is over)
    G.cv = null;
    checkpoints();
    expect(coming(G.cp!)).toBe(0);
    expect(loadCp()!.cv).toBeUndefined();
  });
});
