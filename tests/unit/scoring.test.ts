import { describe, expect, it } from 'vitest';
import { BORDER } from '../../src/game/bossShape';
import { END } from '../../src/config';
import { backGoals, endGoals, GOALS, keepGoals, mark, starsOf } from '../../src/game/goals';
import { backTally, bestOf, byFriend, downed, endTally, keepTally, newTally } from '../../src/game/tally';
import { has, magazine, maxShield, offerUps, takeUp, UPS } from '../../src/game/upgrades';
import type { Target } from '../../src/types';
import { story } from './help';

const foe = (more = {}) => ({ type: 'raider', x: 0, y: 0, z: 50, hp: 0, ...more }) as unknown as Target;

describe('how much you shot down', () => {
  it('is 100% only with nothing missed', () => {
    const g = story();
    g.tly = { ...newTally(), hit: 199, miss: { rook: 1 } };
    expect(endTally()).toBe(false);
    expect(g.tly.end!.pct).toBe(99);
  });
  it('wins the clean sheet with enough enemies, and not with a handful', () => {
    story().tly = { ...newTally(), hit: 10 };
    expect(endTally()).toBe(true);
    story().tly = { ...newTally(), hit: 9 };
    expect(endTally()).toBe(false);
  });
  it('counts an enemy once, and never one a friend shot down', () => {
    const g = story(),
      e = foe();
    g.tly = newTally();
    downed(e);
    downed(e);
    byFriend(() => downed(foe()));
    expect(g.tly.hit).toBe(1);
  });
  it('counts a dogfight on its own', () => {
    const g = story();
    g.tly = newTally();
    downed(foe({ ap: 1 }));
    expect(g.tly).toMatchObject({ hit: 0, df: 1 });
  });
  it('keeps your best, and a worse run does not replace it', () => {
    for (const hit of [8, 5]) {
      story().tly = { ...newTally(), hit, miss: { rook: 10 - hit } };
      endTally();
    }
    expect(bestOf('bastion')).toBe(80);
  });
  it('comes back as it was at a checkpoint', () => {
    const g = story();
    g.tly = { ...newTally(), hit: 12, miss: { rook: 2 } };
    const kept = keepTally();
    g.tly.hit = 40;
    backTally(kept);
    expect(g.tly).toMatchObject({ hit: 12, miss: { rook: 2 } });
  });
});

describe('goals', () => {
  it('there are three for every sector, all different', () => {
    for (const k of BORDER.slice(0, END)) expect(new Set(GOALS[k].map((g) => g.say)).size, k).toBe(3);
  });
  it('a star once won is never lost', () => {
    story().tly = { ...newTally(), hit: 100 };
    endTally();
    endGoals();
    const won = starsOf('bastion');
    expect(won).toBeGreaterThan(0);
    const g = story();
    g.shield = 1;
    g.tly = { ...newTally(), miss: { rook: 50 } };
    endTally();
    endGoals();
    expect(starsOf('bastion')).toBeGreaterThanOrEqual(won);
  });
  it('a run with cheats earns none', () => {
    const g = story();
    g.tr!.cheat = true;
    g.tly = { ...newTally(), hit: 100 };
    endTally();
    endGoals();
    expect(starsOf('bastion')).toBe(0);
    expect(bestOf('bastion')).toBeUndefined();
  });
  it('a checkpoint keeps the count', () => {
    story();
    mark('gate', 2);
    const kept = keepGoals();
    mark('gate');
    backGoals(kept);
    expect(keepGoals().gate).toBe(2);
  });
});

describe('upgrades', () => {
  it('offers three different ones, none already at its limit', () => {
    const g = story();
    g.up = { plate: UPS.plate.max, aim: UPS.aim.max };
    for (let i = 0; i < 100; i++) {
      const o = offerUps();
      expect(new Set(o).size).toBe(3);
      expect(o).not.toContain('plate');
      expect(o).not.toContain('aim');
    }
  });
  it('armour adds a shield cell, and fills it', () => {
    const g = story();
    expect([maxShield(), g.shield]).toEqual([5, 5]);
    takeUp('plate');
    expect([has('plate'), maxShield(), g.shield]).toEqual([1, 6, 6]);
  });
  it('deeper magazines hold a quarter more', () => {
    story();
    const was = magazine(2);
    takeUp('mags');
    expect(magazine(2)).toBe(Math.round(was * 1.25));
  });
});
