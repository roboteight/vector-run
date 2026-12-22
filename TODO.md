# Vector Run: open items

What's left, as of 2026-12-19. Finished work and how it was decided is in the git history of this file and in README.md.

## To test (nobody has yet)

- **A real VR headset:** dogfights and the War Machine's charge (comfort, scale, frame rate, panel sizes), cities and
  crossings, the Furnace and Cryo lance, the overheat bar, crossing over a train.
- Screen readers (VoiceOver, NVDA), phones and touch, zoom and reflow, browsers other than Chrome (Safari above all).
- Full playthroughs, for balance: the tougher bosses, overheating in a boss fight, upgrades stacking up over a long run,
  fusions, the city's guns, jumpers and low bridges, how hard a carrier is, how strong the tunnel echo is.

## To decide

- What every sector is guaranteed (rule 5 in `src/level/rules.ts`).
- Whether the bosses of sectors 1 to 8, and the Leviathan, should also attack part-way through their sector.
- Whether a nova should still destroy a Warden or a heavy tank outright, when it only wears down a boss.
- The rest of Dogfight mode: for now it's carrier after carrier, each tougher.

## Sound

- **Voices:** record the script, one voice for each speaker in `src/ui/radio.ts`, then play the recordings with the calls.
- **A track for every sector** (24 level tracks; boss tracks can stay one per group of three). The current tracks were
  made with Gemini.

## Ideas for later

- More weapons from the art brief: Rail lance, Singularity, Aegis and Heat blade (`art/mech-art-brief.md`).
- City set pieces: a getaway-car chase, a blackout.
- Forks that lead somewhere different: another landscape, a hidden ammo cache, a shortcut.
- More landscapes: ice cave, a trench along a space station, open space with gates.
- Cockpit damage when shields are low. Final-battle dogfights at chosen bosses.
- A preloader mini-game (a small vector shooter), if a preloader is ever needed.

## Look

- Cobalt is close to your own cyan, and Silver to the Bone white option. Swap either?
- Optionally make enemies red, or red with a coloured core, to match the concept art.

## Decided

- The code is MIT licensed; the music and artwork are all rights reserved (the plan is to sell the game for $0.99 on the Meta store once it's ready). The
  concept art stays out of the repo.
- Every What's new keeps the "early version" and VR beta notes until everything has been tested.
