/* Voices on your radio: a small translucent strip in the top-left corner under the sector number, out of the line of fire, a burst of static and two blips.
   Screen readers hear the same words through the game's live region; the box itself is hidden from them so
   nothing is read twice. */
import { crunch, tone } from '../audio/sfx';
import { callLeft, clipFor, hushCall, sayCall, sayOver } from '../audio/voice';
import { $, announce } from '../dom';

/** who's talking. Each keeps to its own kind of news, so you know what a call is about from the voice alone:
    - copilot: what's ahead of you and what's on your tail (obstacles, fighters and vehicles coming at you)
    - base: the mission (big battles, supplies, hidden paths, strikes from orbit)
    - guard: the Guard squadron's leader (dogfights, carriers, friendlies joining and leaving)
    - ship: your craft's computer (weapons, shield and defences)
    - pilot: the airliner's captain, just the once (game/crash.ts) */
export const WHO = { copilot: 'Copilot', base: 'Base', guard: 'Guard Leader', ship: 'Computer', pilot: 'Airliner' } as const;
export type Who = keyof typeof WHO;

/** whose recordings are whose */
const VOICE: Partial<Record<Who, string>> = { copilot: 'cop', base: 'base', guard: 'guard', pilot: 'air' };

let hideT = 0,
  quiet = false;
/** while something bigger is going on, no other calls */
export const hush = (on: boolean) => void (quiet = on);

/** Calls about something happening this very second. They're said on the dot, over anyone who's talking: a warning is no use once it has
    happened. Everything else waits for a gap. (Checked by scripts/check-calls.mjs) */
const NOW = new RegExp(
  [
    /* get out of the way */
    String.raw`\broll\b|charge|seconds|barbs|torpedoes|slip|Rockslide|roof's coming down|giving way|hanging over us|is collapsing|get moving|gun tower across|right across|across the track|going to spit`,
    /* it's coming at you */
    `diving on us|(?<!They're )coming (straight|right) (at|for) us|coming alongside|cutting across us|going for that barge|behind us|in front of us|It's diving|on your six|circling us|It's coming up!|coming back!|(?<!don't think )it's seen us|hurt, and it knows|throwing eggs|ripping itself apart`,
    /* a scene playing out in front of you */
    `calling Nightfall|satellite targeting|That cut it off|one more tower|tearing the city apart|going through the ice|core's going up|I see the doors|There she goes|got TEETH|not three ships|coming round\\. Rotors|down its throat|straight through (that|its)|over its own gun post|carrier is going down|Got it! It's going down|Here it comes, |smashed them to pieces|I've lost it`,
    /* the first sight of something huge, while it's there to be seen */
    `Something's coming at us|What's that\\? It's cutting|What is that (thing|on the horizon)|There it is again|under the water|gunships over the rooftops|behind us! It's coming over|Straight at us!|Dust on the horizon|Look at that ridge|something in that ice|sand is moving|towers just moved|gone on ahead`,
    /* someone's been hit */
    `Guard Two is hit|Lay off the civilians|landed on the traffic|lost a vehicle`,
  ].join('|'),
  'i',
);
const plain = (t: string) => t.replace(/’/g, "'");
/** mission news is never lost, however long it has to wait; anything else is out of date after this many milliseconds */
const STALE = 6000;
/** Base naming the boss ahead, and the Guard Leader saying how to fight it: a pair, heard one after the other whatever else is being said */
const NAMES = /\b(dead ahead|is back)!/,
  ADVICE = /^Guard Vector One, (.* ahead!|there.s |look up!)|^That.s Nightfall|definitely alive|In any order you like|they all shoot|only got us to look at|just us out here/;
/** and what mustn't be missed: the story, and a boss giving you its weak spot */
const KEEP = new RegExp(
  [
    `stole our key|Scanning the wreck|look up there! Stars|off this planet|out of the air|is that behind it|Everything's ice|one way down|They grew it|over the dunes|worm dug that|It's climbing|one of ours|only way out|the way out|the way on\\.|Desert train`,
    `cracked its armour|coming up out of the tower|core is right underneath|still shooting|leg's gone|its last gun|It's stuck|back is opening|nothing left but teeth|breaking off the rail|bandits down|moving in to assist|whole gun tower|can't see us|not rolling anywhere`,
  ].join('|'),
);
/** whether a call is said on the dot */
export const atOnce = (line: string, detail: string) => !ADVICE.test(line) && NOW.test(plain(`${line} ${detail}`));
/** how long one waits at most, in milliseconds */
const WAIT = 24000;
let waitT = 0,
  waiting: { who: Who; line: string; detail: string; till: number; keep: boolean }[] = [],
  /** a boss's name stays up long enough to read, with the voices off too */
  held = 0;

/** keep: part of a scene, so it's never dropped for the call after it. now: about something happening this second, so it's said on the dot */
export function radio(who: Who, line: string, detail: string, keep: boolean | 'now' = false) {
  if (quiet) return;
  announce(`${WHO[who]}: ${line} ${detail}`);
  /* (the airliner's captain isn't talking to you: heard over everyone) */
  if (who === 'pilot') return put(who, line, detail);
  clearTimeout(waitT);
  waiting = waiting.filter((c) => c.keep);
  if (keep === 'now' || atOnce(line, detail)) {
    put(who, line, detail, keep === 'now' ? 'scene' : 'now');
    if (waiting.length) waitT = window.setTimeout(next, 400);
    return;
  }
  const must = !!keep || who === 'base' || ADVICE.test(line) || NAMES.test(line) || KEEP.test(plain(`${line} ${detail}`));
  /* (someone's in the middle of a sentence: let them finish. Only the newest bit of chatter waits, as anything older is out of date, but
     mission news, a boss's name and how to fight it all keep their places) */
  waiting.push({ who, line, detail, till: performance.now() + (must ? WAIT : STALE), keep: must });
  next();
}
function next() {
  const c = waiting[0];
  if (!c) return;
  const t = performance.now();
  if ((callLeft() > 0.3 && t < c.till) || t < held) return void (waitT = window.setTimeout(next, 150));
  waiting.shift();
  /* (its moment has passed) */
  if (!c.keep && t >= c.till && callLeft() > 0.3) return next();
  held = NAMES.test(c.line) ? t + 2600 : 0;
  /* (waited long enough: over whoever's talking, rather than cutting them off) */
  put(c.who, c.line, c.detail, callLeft() > 0.3 ? 'now' : '');
  if (waiting.length) waitT = window.setTimeout(next, 150);
}
function put(who: Who, line: string, detail: string, how: 'now' | 'scene' | '' = '') {
  const el = $('#h-radio');
  el.innerHTML = '<small></small><b></b><span></span>';
  el.querySelector('small')!.textContent = WHO[who];
  el.querySelector('b')!.textContent = line;
  el.querySelector('span')!.textContent = detail;
  el.hidden = false;
  /* re-trigger the slide-in if a call arrives while the last one is still up */
  el.classList.remove('on');
  void el.offsetWidth;
  el.classList.add('on');
  clearTimeout(hideT);
  hideT = window.setTimeout(() => (el.hidden = true), 4500);
  /* (the Guard Leader's wingmate speaks for themselves) */
  const v = who === 'guard' && line.startsWith('Guard Two') ? 'two' : VOICE[who],
    clip = v ? clipFor(v, `${line} ${detail}`) : null;
  /* (the words stay up as long as they're being said) */
  if (clip)
    (who === 'pilot' ? sayOver : sayCall)(clip, (secs) => {
      clearTimeout(hideT);
      hideT = window.setTimeout(() => (el.hidden = true), Math.max(4500, secs * 1000 + 600));
    }, how);
  crunch(0.12, 0.18, 3200);
  tone(1250, 1250, 0.06, 'square', 0.04);
  tone(1250, 1250, 0.06, 'square', 0.04, 0.12);
}

/** whether a call is on screen now */
export const onAir = () => !$('#h-radio').hidden;

/** clear any call still on screen (a new run, or leaving the game) */
export function radioOff() {
  quiet = false;
  clearTimeout(hideT);
  clearTimeout(waitT);
  waiting = [];
  held = 0;
  hushCall();
  $('#h-radio').hidden = true;
}
