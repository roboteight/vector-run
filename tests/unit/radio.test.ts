import { existsSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LINES } from '../../src/audio/lines';
import { shotDown } from '../../src/game/carrier';
import { shatter, stepGates, WARN_T } from '../../src/game/gate';
import { stepChase } from '../../src/game/hiveCity';
import { CALLS } from '../../src/game/story';
import { isCityOfBone } from '../../src/level/hive';
import { G, setMode } from '../../src/state';
import { aheadOf, atOnce, queued, radio, radioOff } from '../../src/ui/radio';
import { story } from './help';

describe('radio calls', () => {
  it('a warning is said on the dot', () => {
    expect(atOnce('Rockslide!', 'Get moving!')).toBe(true);
  });
  it('chatter and boss advice wait their turn', () => {
    expect(atOnce('All bandits down.', 'Good shooting. Back to the rail.')).toBe(false);
    expect(atOnce('Guard Vector One, look up!', 'It charges when it is hurt.')).toBe(false);
  });
  it('curly apostrophes make no difference', () => {
    expect(atOnce('The roof’s coming down!', '')).toBe(atOnce("The roof's coming down!", ''));
  });
  it('every recorded line has its recording', () => {
    const gone = Object.keys(LINES).filter((id) => !existsSync(`public/voice/${id}.m4a`));
    expect(gone).toEqual([]);
  });
  it('the story on screen is word for word what was recorded', () => {
    const plain = (t: string) => t.replace(/’/g, "'").trim(),
      spoken = new Set(Object.values(LINES).map(plain));
    const off = CALLS.map(([, , , , line, detail]) => plain(`${line} ${detail}`)).filter((t) => !spoken.has(t));
    expect(off).toEqual([]);
  });
  it('nobody says that Nightfall was ever ours: it came with the Chitin', () => {
    const told = [...Object.values(LINES), ...CALLS.map((c) => `${c[4]} ${c[5]}`), readFileSync('index.html', 'utf8')];
    expect(told.filter((t) => /\bour (own )?(defen[cs]e )?satellite|got into Nightfall/i.test(t))).toEqual([]);
  });
});

describe('the carrier that stole the key', () => {
  const SEEN = 'There’s the carrier that stole our key!',
    NEWS = 'Base here, with news that matters.';
  afterEach(radioOff);

  it('isn’t pointed out once you have shot it down', () => {
    story([...Array(40).keys()].find((n) => n > 0 && isCityOfBone(n)));
    radioOff();
    /* (someone's talking as it comes into sight, with more mission news behind them) */
    radio('copilot', 'A long story, with no recording, that takes a good while to read out.', 'It goes on, and on, and on, well past the time it takes to bring a carrier down.', true);
    G.z = G.L.hive!.cv;
    stepChase(1 / 30, true);
    radio('base', NEWS, '');
    expect(queued(SEEN)).toBe(true);
    shotDown(G.cv!);
    expect(queued(SEEN)).toBe(false);
    /* (and nothing else is lost) */
    expect(queued(NEWS)).toBe(true);
  });
});

const onScreen = () => (document.querySelector<HTMLElement>('#h-radio')!.hidden ? '' : document.querySelector('#h-radio b')!.textContent);
/* (Chris: "Some announcements come too late. Announcements regarding upcoming data should be prioritized. Let's allow more interruption") */
describe("what's coming up is called first", () => {
  const LONG = 'and this goes on for long enough that anyone else would have to wait a good while for a turn to speak.',
    bandits = () => radio('copilot', 'Bandits inbound, dead ahead!', "They're coming straight at us. Shoot them down."),
    tank = () => radio('copilot', 'Heavy tank on the road ahead!', 'Twin cannons and rockets. Keep dodging and keep firing.');
  beforeEach(() => {
    vi.useFakeTimers();
    story(3);
    radioOff();
  });
  afterEach(() => {
    radioOff();
    vi.useRealTimers();
  });

  it('knows which calls those are', () => {
    expect(aheadOf('Heavy tank on the road ahead!', '')).toBe(true);
    expect(aheadOf('Base to Guard Vector One, the Maw dead ahead!', '')).toBe(true);
    expect(aheadOf('Guard artillery, on the road ahead of you.', '')).toBe(false);
    expect(aheadOf('All bandits down.', 'Good shooting.')).toBe(false);
  });
  it('it breaks in on chatter straight away', () => {
    radio('guard', 'Good shooting.', LONG);
    tank();
    expect(onScreen()).toContain('Heavy tank');
  });
  it('it gives the story a moment, no more', () => {
    radio('base', 'I owe you the truth.', LONG, 'story');
    tank();
    expect(onScreen()).toContain('the truth');
    vi.advanceTimersByTime(1800);
    expect(onScreen()).toContain('Heavy tank');
  });
  it('it goes ahead of everything waiting, and nothing that matters is lost', () => {
    radio('base', 'I owe you the truth.', LONG, 'story');
    radio('base', 'They knew our route.', LONG, 'story');
    tank();
    radio('guard', 'Good shooting.', LONG);
    vi.advanceTimersByTime(1800);
    expect(onScreen()).toContain('Heavy tank');
    expect(queued('They knew our route.')).toBe(true);
    vi.advanceTimersByTime(6000);
    expect(onScreen()).toContain('our route');
  });
  it('two of them are heard one after the other', () => {
    bandits();
    tank();
    expect(onScreen()).toContain('andits');
    vi.advanceTimersByTime(7000);
    expect(onScreen()).toContain('Heavy tank');
  });
  it('a pause uses up none of their time', () => {
    radio('base', 'I owe you the truth.', LONG, 'story');
    tank();
    setMode('pause');
    vi.advanceTimersByTime(20_000);
    expect(onScreen()).not.toContain('Heavy tank');
    setMode('play');
    vi.advanceTimersByTime(3000);
    expect(onScreen()).toContain('Heavy tank');
  });
});

/* (Chris: in the alien city the copilot said how to open the door after it was open and behind you) */
describe('a gate is called in time', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    radioOff();
    vi.useRealTimers();
  });
  /** fly up to a sector's first gate, until it's called: how many seconds off it was */
  const called = (sector: number) => {
    const G = story(sector),
      g = G.L.gates[0];
    radioOff();
    G.v = 30 * Math.min(2.2, 1 + (sector - 1) * 0.1);
    for (G.z = g.z - G.v * 20; !g.warned && G.z < g.z - 2; G.z += G.v / 30) stepGates(1 / 30);
    return { G, g, secs: (g.z - G.z) / G.v };
  };
  const hive = Array.from({ length: 27 }, (_, i) => i + 1).find((n) => story(n).L.hive)!;

  it.each([2, 5, 9, hive])('sector %i: long enough to hear it all and still shoot', (n) => {
    const { secs } = called(n);
    /* (the longest of these calls is 7.3 seconds) */
    expect(secs).toBeGreaterThan(9);
    expect(secs).toBeLessThan(WARN_T + 0.1);
  });
  it('the call goes as soon as the door is open', () => {
    const { g } = called(hive);
    expect(onScreen()).toContain('A wall, right across!');
    shatter(g, false);
    expect(onScreen()).toBe('');
  });
  it('but not when it is about the next one', () => {
    const { G, g } = called(hive);
    G.L.gates[1].warned = 1;
    shatter(g, false);
    expect(onScreen()).toContain('A wall, right across!');
  });
  it('anyone else on the radio is left to finish', () => {
    const { g } = called(hive);
    radio('copilot', 'Bandits on your six!', 'They will pull ahead and strafe you.');
    const now = onScreen();
    shatter(g, false);
    expect(onScreen()).toBe(now);
  });
});
