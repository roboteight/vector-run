import { describe, expect, it } from 'vitest';
import { merge, type Progress } from '../../src/game/merge';

/* Logging in joins this browser's progress with the account's. Nothing earned on either may be lost. */
const here: Progress = {
  best: 500, reached: 'reaper', shot: { bastion: 90, maw: 40 }, stars: { bastion: 0b001 }, trophies: { got: { first: 200 }, stats: { kills: 10 } },
  endless: { d: 3, s: 900 }, cp: { sector: 3, n: 2 }, cpAt: 1000,
};
const there: Progress = {
  best: 800, reached: 'maw', won: 1, shot: { maw: 75, reaper: 20 }, stars: { bastion: 0b110 }, trophies: { got: { first: 100, second: 300 }, stats: { kills: 4 } },
  endless: { d: 3, s: 950 }, cp: { sector: 2, n: 4 }, cpAt: 5000,
};

describe('joining two saves', () => {
  it('keeps the better of everything', () => {
    expect(merge(here, there)).toMatchObject({
      best: 800, reached: 'reaper', won: 1, shot: { bastion: 90, maw: 75, reaper: 20 }, stars: { bastion: 0b111 },
      trophies: { got: { first: 100, second: 300 }, stats: { kills: 10 } }, endless: { d: 3, s: 950 },
    });
  });
  it('earns the same whichever way round they are joined', () => {
    expect(merge(here, there)).toEqual(merge(there, here));
  });
  it('the first time, keeps the checkpoint that is further on', () => {
    expect(merge(here, there, true).cp).toEqual({ sector: 3, n: 2 });
  });
  it('after that, keeps the one used last, even if it is further back', () => {
    expect(merge(here, there).cp).toEqual({ sector: 2, n: 4 });
  });
  it('remembers that a checkpoint was given up', () => {
    expect(merge(here, { cp: null, cpAt: 9000 }).cp).toBeNull();
  });
  it('changes nothing when the other is empty', () => {
    expect(merge(here, {}, true)).toMatchObject(here);
  });
});
