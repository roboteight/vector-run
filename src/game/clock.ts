/* How long you've played this run: real seconds in play, whatever Game speed is set to. Paused, in a menu, in a film or answering the dogfight
   prompt, it waits. It's kept with the checkpoint, and the tries you lost count too: a retry never winds it back. */
import { G, mode } from '../state';
import type { Clock } from '../types';

/** the longest one step can count for: a browser that stopped for longer wasn't being played */
const GAP = 1;

/** once a step, with the real time since the last one (seconds) */
export function stepClock(dt: number) {
  if (mode === 'play' && G.live && !G.cut && G.af?.ph !== 'offer') G.time.s += Math.max(0, Math.min(GAP, dt));
}
/** the later of two readings of one run. One that missed some of the run still has */
export const later = (a: Clock, b?: Clock): Clock => {
  const part = a.part || !b || b.part;
  return { s: Math.max(a.s, b?.s ?? 0), ...(part ? { part: 1 } : {}) };
};

/** "1 hr 23 min", or "4 min 12 sec" in the first hour */
export function duration(s: number) {
  const t = Math.floor(s),
    h = Math.floor(t / 3600),
    m = Math.floor(t / 60) % 60;
  return h ? `${h} hr ${m} min` : m ? `${m} min ${t % 60} sec` : `${t} sec`;
}
/** (a run saved before there was a clock can only say "at least") */
export const played = () => `${G.time.part ? 'at least ' : ''}${duration(G.time.s)}`;
