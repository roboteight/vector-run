/* What you learn about the Chitinids on the way (the story is Chris's; every line is in the voice script). These are the calls that belong to a place in a
   sector, not to something in it: the rest are said where they happen (train.ts, carrier.ts, escort.ts, bastionFar.ts, boss.ts, rays.ts). Each is said once
   a sector, and none in Endless mode or a dogfight on its own. */
import { G } from '../state';
import { nearlySaid, voiceReady } from '../audio/voice';
import { queued, radio, type Who } from '../ui/radio';

type Call = [id: string, sector: number, when: () => boolean | undefined, who: Who, line: string, detail: string];
/** you've been going this many seconds, and no more than ten past that (so not again from a checkpoint further on) */
const at = (s: number) => G.z > G.v * s && G.z < G.v * (s + 10);
const IGGY = 'Iggy’s gone after a carrier, straight through its portal!';
const APOL = 'Apologies are for assholes, Captain.';
export const CALLS: Call[] = [
  ['brief', 1, () => at(1.5), 'base', 'Guard Vector One, this is Base. How copy? The Chitinids are in our orbit,', 'and their world has never been this close to ours.'],
  ['turned', 1, () => at(1.6), 'base', 'They’ve brought a satellite with them, Nightfall, and its signal has turned our own machines against us.', 'They can’t turn you. You’re human. Good luck up there. Base out.'],
  ['sat', 2, () => at(3), 'base', 'Your satellite strike still works.', 'It comes from a small Guard satellite the Chitin never got into. Make it count.'],
  ['search', 4, () => G.L.city?.roads.some((r) => !r.br && r.done), 'copilot', 'The Chitin are going street by street, door by door.', 'What are they looking for?'],
  ['truth', 6, () => at(6), 'base', 'I owe you the truth. Nightfall is more than a signal. It’s a weapon, and it can burn a whole city.', 'But the Chitin can’t fire it without the key. We stole that key, and it’s in that crate.'],
  ['route', 7, () => G.orb?.kind === 'chase' && G.orb.t > 1.5, 'guard', 'Be advised, Vector One, it’s on the convoy’s route!', 'The Chitin know we’ve got the key!'],
  ['tapped', 7, () => said('route') && !G.orb, 'base', 'They knew our route. The Chitin are on our network, listening to every word.', 'All callsigns, switch to secure, now.'],
  /* (Iggy flies in your squadron. Whether you joined the dogfight or stayed on the rail, the carrier's gone, and Iggy with it) */
  ['iggy', 8, () => said('ship') && (!G.cv || G.cv.ph === 'gone'), 'guard', IGGY, 'It’s closed behind them. Iggy, come in. Iggy, do you copy?'],
  ['names', 8, () => said('iggy') && !queued(IGGY) && nearlySaid('guard-44', 0.85) !== false, 'base', 'No names over the radio!', ''],
  ['sorry', 8, () => said('names'), 'guard', 'Copy that, Commander.', 'My apologies.'],
  ['apol', 8, () => said('sorry'), 'base', APOL, ''],
  /* (the worst day of the war: the train, the carrier and a pilot, all gone. Chris) */
  ['fail', 8, () => said('apol') && !!G.L.train && !G.train && G.z > G.L.train.z + G.v * 20 && !G.boss, 'base', 'The train’s gone. The carrier’s gone. And we’ve lost a pilot.', 'That’s our worst day since this war began, Guard Vector One.'],
  ['vow', 8, () => said('fail'), 'guard', 'Solid copy, Commander.', 'Then we make them pay for it.'],
  ['built', 17, () => G.boss?.kind === 'warmachine' && G.boss.phase === 'fight' && G.boss.t > 7, 'copilot', 'Those legs. Those tusks. That’s what was on the train!', 'We let them build it.'],
  ['dunes', 11, () => G.L.land?.some((q) => q.k === 'temple' && q.z > G.z + 60 && q.z < G.z + 200), 'copilot', 'Temples. Somebody lived here once.', 'The Chitin got to them first.'],
  ['ice', 12, () => at(9), 'copilot', 'They’ve been cutting into this ice for years.', 'Something’s buried down there, and they want it.'],
  ['worlds', 14, () => at(9), 'copilot', 'The temples. The thing in the ice. Every world they reach, they take.', 'Ours is next, unless we get that key back.'],
  ['crow', 10, () => !!G.midDone && !G.boss && !!G.L.mid && G.z < G.L.mid.end + G.v * 15, 'base', 'Be advised, the Storm Crow has located the key, and the Kraken is en route to retrieve it.', 'Bring that bird down, Guard Vector One!'],
];
const said = (id: string) => !!G.told?.includes(id);
/** Base and the Guard Leader are having words over Iggy's name: nothing big arrives until they're done */
export const midTalk = () => said('iggy') && (!said('apol') || queued(APOL) || nearlySaid('base-68', 0.1) === false);
/** the story is being told at all */
export const telling = (sector?: number) => !G.endless && !G.dfOnly && (sector == null || G.sector === sector);

export function stepStory(on: boolean) {
  if (!on || !telling()) return;
  /* (a carrier's been) */
  if (G.cv && !G.cv.flat && !G.cv.thief && G.cv.em > 0.5 && !said('ship')) (G.told ??= []).push('ship');
  for (const [id, sector, when, who, line, detail] of CALLS) {
    /* (none while you're off the rail in a fight, but for what you see in that fight) */
    if (sector !== G.sector || said(id) || (G.af && id !== 'built') || !when()) continue;
    (G.told ??= []).push(id);
    /* (Base cuts the Guard Leader off as he says the name again. With the voices off, it waits for his words to be read) */
    if (id === 'iggy') voiceReady('base-65');
    radio(who, line, detail, id === 'names' && nearlySaid('guard-44', 0.85) ? 'now' : 'story');
  }
}
