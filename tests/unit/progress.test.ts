import { describe, expect, it } from 'vitest';
import { END } from '../../src/config';
import { BORDER } from '../../src/game/bossShape';
import { endEndless, endlessBest, endlessSector } from '../../src/game/endless';
import { hasWon, markReached, markWon, reached } from '../../src/game/reached';
import { story } from './help';

describe('how far you have got', () => {
  it('starts at the first sector', () => expect(reached()).toBe(1));
  it('goes forward and never back', () => {
    markReached(6);
    markReached(3);
    expect(reached()).toBe(6);
  });
  it('never goes past the last sector', () => {
    markReached(99);
    expect(reached()).toBe(END);
  });
  it('counts a boss beaten in an earlier version as having opened the next sector', () => {
    localStorage.setItem('vector-run-stars', JSON.stringify({ [BORDER[4]]: 1 }));
    expect(reached()).toBe(6);
  });
  it('opens the credits only once the game is won', () => {
    expect(hasWon()).toBe(false);
    markWon();
    expect(hasWon()).toBe(true);
  });
});

describe('Endless mode', () => {
  const run = (seed: number, from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => endlessSector(seed, from + i)),
    boss = (n: number) => BORDER[(n - 1) % BORDER.length];
  it('meets all thirteen bosses once before any comes back', () => {
    for (let seed = 0; seed < 200; seed++) expect(new Set(run(seed, 1, 13).map(boss)).size).toBe(13);
  });
  it('opens with one of the first three, and keeps the early bosses first', () => {
    for (let seed = 0; seed < 200; seed++) {
      const r = run(seed, 1, 13);
      expect(r[0]).toBeLessThanOrEqual(3);
      expect(Math.max(...r.slice(0, 6))).toBeLessThanOrEqual(6);
    }
  });
  it('never sends the same boss twice running', () => {
    for (let seed = 0; seed < 200; seed++) {
      const r = run(seed, 1, 40).map(boss);
      r.forEach((k, i) => expect(k).not.toBe(r[i + 1]));
    }
  });
  it('leaves out the sectors that belong to the story', () => {
    const met = new Set(run(5, 1, 39).map(boss));
    for (const k of ['devourer', 'icebreaker', 'whiteout', 'hivequeen', 'nightfall', 'matriarch']) expect(met).not.toContain(k);
  });
  it('keeps your best: further, or as far with a higher score', () => {
    const end = (sector: number, score: number) => {
      const g = story();
      g.endless = sector;
      g.score = score;
      return endEndless();
    };
    expect(end(5, 100)).toBe(true);
    expect(end(4, 999)).toBe(false);
    expect(end(5, 101)).toBe(true);
    expect(endlessBest()).toEqual({ d: 4, s: 101 });
  });
  it('never counts a run with cheats', () => {
    const g = story();
    g.endless = 9;
    g.tr!.cheat = true;
    expect(endEndless()).toBe(false);
    expect(endlessBest()).toBeNull();
  });
});
