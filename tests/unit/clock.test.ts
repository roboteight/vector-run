import { describe, expect, it } from 'vitest';
import { duration, played, stepClock } from '../../src/game/clock';
import { fromCp, gear, keepTime, loadCp, retried, saveCp, sectorCp, sectorStart } from '../../src/game/run';
import { G, setMode } from '../../src/state';
import type { Checkpoint } from '../../src/types';
import { story } from './help';

/** play for this many seconds */
const fly = (s: number) => {
  for (let i = 0; i < s * 4; i++) stepClock(0.25);
};
/** a gate part-way through the sector you're in, as the game saves one */
const gate = () => {
  const f = G.L.flags[0];
  G.cp = { seed: G.seed, lay: G.L.seed, sector: G.sector, ...gear(), st: G.g0, z: f.z, n: f.n, of: G.L.nflags, boss: f.boss } as Checkpoint;
  saveCp(G.cp);
};

describe('the play clock', () => {
  it('starts a run at nothing, and counts while you play', () => {
    story();
    expect(G.time).toEqual({ s: 0 });
    fly(90);
    expect(G.time.s).toBe(90);
  });
  it('waits while the game is paused, in a menu or in a film', () => {
    story();
    for (const m of ['pause', 'clear', 'over', 'end', 'title'] as const) {
      setMode(m);
      fly(10);
    }
    expect(G.time.s).toBe(0);
  });
  it('waits while you answer the dogfight prompt, and counts the fight', () => {
    story();
    G.af = { ph: 'offer' } as typeof G.af;
    fly(10);
    expect(G.time.s).toBe(0);
    G.af = { ph: 'fight' } as typeof G.af;
    fly(10);
    expect(G.time.s).toBe(10);
  });
  it('leaves out the demo behind the title', () => {
    story();
    G.live = false;
    fly(10);
    expect(G.time.s).toBe(0);
  });
  it('counts no more than a second for a browser that stopped, and never goes back', () => {
    story();
    stepClock(3600);
    stepClock(-5);
    expect(G.time.s).toBe(1);
  });
});

describe('the play clock and checkpoints', () => {
  it('is carried on from a saved checkpoint', () => {
    story(3);
    fly(60);
    gate();
    fromCp(loadCp()!);
    expect(G.time).toEqual({ s: 60 });
  });
  it('is carried into the next sector', () => {
    story(3);
    fly(60);
    sectorCp();
    fromCp(loadCp()!);
    expect([G.sector, G.time.s]).toEqual([4, 60]);
  });
  it('counts a try you lost, whether you retry now or come back later', () => {
    story(3);
    fly(60);
    gate();
    fly(30);
    retried();
    expect(loadCp()!.time).toEqual({ s: 90 });
    fromCp(G.cp!);
    expect(G.time).toEqual({ s: 90 });
  });
  it('is saved as you pause, and nothing else about the checkpoint changes', () => {
    story(3);
    fly(60);
    gate();
    const was = loadCp()!;
    fly(30);
    G.score += 500;
    keepTime();
    expect(loadCp()).toEqual({ ...was, time: { s: 90 } });
  });
  it('keeps going when the sector is started again', () => {
    story(3);
    fly(60);
    gate();
    fromCp(sectorStart(loadCp()!));
    expect(G.time.s).toBe(60);
  });
  it('leaves the checkpoint of another run alone', () => {
    story(3);
    gate();
    const other = { ...loadCp()!, seed: 99, time: { s: 5 } };
    saveCp(other);
    fly(30);
    keepTime();
    expect(loadCp()!.time).toEqual({ s: 5 });
  });
  it('from Level select never touches the story’s', () => {
    story(3);
    fly(60);
    gate();
    story(3).solo = 1;
    gate();
    fly(300);
    keepTime();
    expect(G.cp!.time!.s).toBe(300);
    expect(loadCp()!.time).toEqual({ s: 60 });
  });
  it('says "at least" for a run from before there was one, from then on', () => {
    story(3);
    gate();
    const { time: _, ...old } = loadCp()!;
    saveCp(old);
    fromCp(loadCp()!);
    fly(75);
    expect(played()).toBe('at least 1 min 15 sec');
    keepTime();
    fromCp(loadCp()!);
    expect(played()).toBe('at least 1 min 15 sec');
  });
});

it.each([
  [0, '0 sec'],
  [59.9, '59 sec'],
  [60, '1 min 0 sec'],
  [3599, '59 min 59 sec'],
  [3600, '1 hr 0 min'],
  [11520, '3 hr 12 min'],
  [90000, '25 hr 0 min'],
])('%d seconds reads %s', (s, text) => expect(duration(s)).toBe(text));
