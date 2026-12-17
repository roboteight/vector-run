# Vector Run: open items

Things we discussed but haven't built yet, as of 2026-12-17. Nothing here has been started.

## Planned next: four new bosses (agreed 2026-12-17, to start after 4 PM that day)

Military-style bosses alongside the eight we have, one each for **sectors 9 to 12**. Prime versions of the older bosses then return from sector 13, and Omega later.

- **Juggernaut** (ground): a super-heavy tank with 4 turrets around a main cannon. Destroy the turrets to expose the cannon.
- **Ironclad** (ground): an armoured missile carrier with rocket pods and side guns.
- **Leviathan** (ship): a capital ship with broadside batteries and hangar bays that launch fighters.
- **Harrier** (jet): a jump jet that hovers, strafes and swings side to side; destroy its wing pods and engines.

Ground bosses fight on open ground (the boss stretch must be field, lake or canyon, never a tunnel); the ship and the jet fight in open sky. Each needs its desktop and VR look (keep them matching), a trophy, a card in the bestiary (`bestiary.html`, alongside the current eight bosses) and How to play text.

## Waiting on a decision

- **Clean-up.** `~/Projects/Simari/rail-shooter` is an empty folder WebStorm left behind. It's safe to delete once WebStorm has `vector-run` open.

Decided 2026-12-17: everything is committed and pushed; the code is MIT licensed for now (the plan is to sell the game for $0.99 on the Meta store once it's ready); the concept art stays out of the repo.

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
