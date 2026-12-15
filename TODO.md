# Vector Run: open items

Things we discussed but haven't built yet, as of 2026-12-13. Nothing here has been started.

## Waiting on a decision

- **Commit and push.** The TypeScript/Vite conversion and everything since then are not committed yet. That covers the worm, the speed-up, Nova recharge, vertical forks, the Deflector, special weapons and the extra power-ups. GitHub (roboteight/vector-run) only has the single-file version.
- **License.** There isn't one, so nobody else can legally reuse the code. MIT was suggested.
- **Concept art in the repo.** The art is still in `~/Desktop/rail-shooter-concept`. One option is to copy it into `art/concept/`, which would make it public.
- **Clean-up.** `~/Projects/Simari/rail-shooter` is an empty folder WebStorm left behind. It's safe to delete once WebStorm has `vector-run` open.

## Gameplay ideas offered

- **Fork outcomes ("quests").** Each branch could lead somewhere different: another landscape, a hidden ammo cache, a harder branch with a bigger reward, or a shortcut.
- **More landscapes.** Frozen ice cave, a city of towers, a trench along a space station, open space with gates.
- **More bosses (2026-12-14: four added).** Hydra, Kraken, Vesper and Gyre now take sectors 5 to 8, so the first eight sectors each have their own boss; Prime returns from sector 9 and Omega from 17. Still open: more designs for later sectors, and Three.js versions of the bosses.
- **More enemies (2026-12-14: four added, plus the Neon lagoon).** Dragon, giant eel, lantern jelly and glider ray. Still open: redesigns of the original five, and Three.js versions of the new four (their bestiary cards fall back to the line look). Compare them all in `bestiary.html`.
- **Power-up guns from the art brief.** Furnace (flamethrower) and Cryo lance (ice beam) were suggested first. The rest are Hydra, Thresher, Arc coil, Rail lance, Singularity, Aegis and Heat blade. See `art/mech-art-brief.md`.
- **Overheat.** Barrels glow red, then white, then lock for 2 seconds.
- **Combos.** Two power-ups picked up close together fuse, for example flame + lightning makes a plasma storm.
- **Boss mechs.** Each boss uses one of your weapons; beating it unlocks that weapon.
- **Upgrades between sectors.** Pick one of three.
- **Cockpit damage.** The canopy cracks and the arms spark when shields are low.
- **Boss entrance.** A drum fill or rising riff as the boss flies in, or a faster boss tempo so the jump is bigger in Amber sectors.
- **Dodge.** If bosses feel too hard, give dodging a short invulnerability with a limit on how often it applies. It currently has none, because it has no cooldown.

## Look and colour questions

- **Cobalt vs cyan.** Cobalt (sectors 2, 6, 10…) is close to the player's cyan. Maybe swap it for another colour.
- **Silver vs Bone white.** The Silver theme looks a lot like the Bone white option.
- **Red enemies.** Optionally make enemies red, or red with a coloured core, to match the concept art exactly.
- **Guns.** They could move even closer together or sit lower.

## Bigger technical options

- **Three.js renderer.** Build a test tunnel stretch with the guns and a few enemies to compare against the current canvas renderer. This is recommended before the character-art pass.
- **Mobile.** Touch support exists (tap to aim and fire, on-screen buttons) but hasn't been tested on a real phone.

## Not yet tested

- **The new enemies and bosses in real play.** Checked by jumping to them in a scripted run, not by playing through sectors 1 to 8: difficulty, the eel's timing in short lagoons, and how busy the screen gets are untested.

- A full playthrough of sector 8 to check balance after the extra power-ups
- Screen readers (VoiceOver, NVDA)
- Phones, tablets and touch
- Browsers other than Chrome
- Zoom and reflow
