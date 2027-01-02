import { describe, expect, it } from 'vitest';
import { stepCity } from '../../src/game/city';
import { FAR } from '../../src/config';
import { rockBetween, X, Y } from '../../src/level/track';
import { laneAt, laneRun } from '../../src/level/city';
import { story } from './help';

/* (Chris, playing: a highway full of traffic disappeared into the side of a mountain.) Fly along a stretch of road or street and past its end,
   with nothing else going on, and note where every car is when it goes */
function drive(sector: number, from: number, to: number) {
  const G = story(sector);
  G.L.train = G.L.convoy = undefined;
  const gone: string[] = [],
    dt = 1 / 30;
  let most = 0,
    was = new Map<object, { x: number; z: number; cx: number; cross?: 1 }>();
  for (G.z = from; G.z < to; G.z += 30 * dt) {
    G.en.length = 0;
    stepCity(dt, false);
    const cars = G.traf?.cars ?? [],
      now = new Map(cars.map((c) => [c as object, { x: c.x, z: c.z, cx: c.cx, cross: c.cross }]));
    most = Math.max(most, now.size);
    for (const [c, a] of was)
      /* (behind you, off in the distance, or round a side street's corner behind the buildings) */
      if (!now.has(c) && a.z > G.z - 10 && a.z < G.z + FAR - 5 && Math.abs(a.x) < 180 && !(a.cross && Math.abs(a.x - a.cx) > 58)) gone.push(`${Math.round(a.x)},${Math.round(a.z)}`);
    was = now;
  }
  return { gone, most };
}

describe('traffic never vanishes in front of you', () => {
  it.each([
    ['an expressway that meets a mountain', 15, 300, 960],
    ['an expressway from a city to a mountain', 3, 1300, 1930],
    ['an expressway that meets open country', 7, 500, 1370],
    ['a street that meets a tunnel', 4, 100, 530],
    ['a street that meets a lagoon', 2, 100, 640],
    ['a street that meets open country', 5, 4400, 4860],
  ] as const)('%s (sector %i)', (_, sector, from, to) => {
    const { gone, most } = drive(sector, from, to);
    expect(most).toBeGreaterThan(5);
    expect(gone).toEqual([]);
  });
});

describe('a road that turns away', () => {
  it('is one unbroken line from end to end, at a steady pace', () => {
    const G = story(15);
    for (const ln of [-11.5, 0, 11.5]) {
      const [a, b] = laneRun(G.L, 700, ln);
      let was = laneAt(G.L, 700, ln, a);
      for (let s = a + 1; s < b; s++) {
        const p = laneAt(G.L, 700, ln, s),
          d = Math.hypot(p[0] - was[0], p[1] - was[1]);
        expect(d).toBeGreaterThan(0.9);
        expect(d).toBeLessThan(1.25);
        was = p;
      }
      /* it ends well off to the side, short of the mountain */
      expect(Math.abs(was[0])).toBeGreaterThan(200);
      expect(was[1]).toBeLessThan(939 - 14);
    }
  });
  it("can't be seen through a mountain", () => {
    const G = story(2);
    G.z = 200;
    const from = [X(200), Y(200), 200] as const,
      see = (x: number) => rockBetween([...from], [X(326) + x, Y(326) - 20, 326]);
    expect(see(0)).toBe(false);
    expect(see(120)).toBe(true);
    expect(see(-120)).toBe(true);
  });
});
