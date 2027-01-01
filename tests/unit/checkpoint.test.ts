import { describe, expect, it } from 'vitest';
import { clearCp, loadCp, saveCp } from '../../src/game/run';
import type { Checkpoint } from '../../src/types';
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
