import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LINES } from '../../src/audio/lines';
import { atOnce } from '../../src/ui/radio';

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
});
