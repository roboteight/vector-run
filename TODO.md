# Vector Run: open items

Things we discussed but haven't finished yet, as of 2026-12-17.

## In progress: five new military bosses (agreed 2026-12-17)

Military-style bosses alongside the eight we have, one each for **sectors 9 to 13**, in this order: **Ironclad, Storm Crow, Juggernaut, Leviathan, War Machine** (the last and hardest; each gets harder and more intense than the one before). Built one at a time, each checked before the next. Prime versions of the older bosses then return after that, and Omega later. Try one with the dev-only `play.html?boss=ironclad`.

- **Ironclad** (ground, sector 9): an armoured missile carrier with rocket pods and side guns. **In progress:** built and drivable; every shot comes from its weapons (rockets from the pods, tracers from the guns, the big launcher once it's stripped). Like the Storm Crow, it first attacks part-way through sector 9 and drives off before it's beaten, returning fiercer at the end (`play.html?boss=ironclad&mid=1`). Still to do once its look is agreed: its bestiary card and stills (`npm run stills`), the sector tables and How to play text.
- **Storm Crow** (jet, sector 10): a weaponised jump jet hovering on its nozzles (no landing gear), swinging side to side. Rocket pods and missiles under the wings, cannon pods under the belly, two hot nozzles; its engine sits behind belly doors. Squadrons of head-on fighters join both Storm Crow fights (3 every 11–17 s the first time; 4–5 quicker-firing ones every 6–10 s on its return). It first attacks about a quarter of the way into sector 10 (on a long open stretch with no forks, forcefields or cracked walls), breaks off once it's down to about 45% strength, turns and flies away, then returns rearmed and fiercer (fires about 28% faster) as the end-of-sector boss. Built: try `play.html?boss=stormcrow` (end fight) or `play.html?boss=stormcrow&mid=1` (the first attack). Still to do once approved: bestiary card, sector tables, How to play, README, stills.
- **Juggernaut** (ground, sector 11): a super-heavy tank on four splayed tracks (styled from sci-fi tank references, unlike the wheeled Ironclad): low wide hull with a sloped glacis, broad faceted main turret with a twin rail cannon, four corner gun turrets that turn to track you, two mortar pods beside the main turret; reactor behind sliding shutters on the turret face. The main turret turns on its ring: it sweeps slowly, every so often swings round to track you, and always turns onto you as the rail cannon charges (mortar pods and reactor turn with it); the rails have dark hollow bores, and firing shows a big flash, a smoke ring and the slug's beam. Attacks in turn: corner tracer bursts, arcing mortar shells, and the rail cannon (its coils light up breech to muzzle as it charges, then a very fast slug). Also attacks mid-sector and drives off. **2026-12-18:** Chris found it less menacing than the Ironclad and asked for swivelling missile turrets instead of swapping the two: two missile launchers on the turret roof (armour pieces 6 and 7) swivel on their own, raise their boxes and ripple four missiles each, as a fourth attack in its rotation. More menace: a toothed ram blade across the nose, a visor of sweeping red sensor eyes on the turret brow, bolt-on armour bricks on the glacis, smoke-grenade launchers on the turret cheeks, jagged track skirts and two exhaust stacks belching smoke. Corner turrets each turn on their own. Being checked (`play.html?boss=juggernaut`).
- **Detail pass on all the military models** (asked 2026-12-18): vents and louvres, pipes and wires along the sides; the Juggernaut's turrets each turn on their own.
- **Leviathan** (sector 12): a capital ship with broadside batteries and hangar bays that launch fighters. It flies and floats over water, and can hover over land but never lands. It dives into the water and disappears from view for a while, with enemy squadrons attacking between its appearances; going in and coming out of the water must look like it (splash, spray, wake). **First version built (2026-12-18), being checked:** `play.html?boss=leviathan`. A flying submarine carrier (Chris chose this look): long armoured hull, conning tower with the reactor behind blast doors on its front, four lift fans underneath, shrouded propeller and cross fins. Weapons: four gun batteries along its flanks (each turns on its own), two missile-cell blocks on the deck (missiles climb high and plunge), two bow torpedo tubes, two hangars whose doors open to launch fighters, and a giant laser turret that rises out of the deck every 11-16 s, tracks you while it charges, then sweeps a beam across the track before sinking back in. About every 19 s it dives nose-first (splashes along the hull), stays under about 10 s while two squadrons attack (out of sight and out of reach, only its shadow and wake show), then breaches somewhere else nose-up with spray and water streaming off it. Steampunk detail pass (riveted bands, portholes, funnels with steam, brass valves and gears); the bow spike was removed (Chris: it looked silly). **Lift fans (2026-12-18):** the four fans are armour. Lose one and it struggles (sags, lists to that side, sputters). Lose two and it falls and hurls its remaining fans at you as spinning projectiles (3 hits each). Then it can't fly: over the lagoon it floats (and can still dive, only where the lagoon runs on for the whole dive), over land it drives on tank treads (hidden inside the hull while it flies; they drop out through belly hatches, then slide out to each side on arms; big solid track units: six road wheels, drive sprocket, idler, return rollers, armoured skirt, thick hydraulic struts). Only once it can't fly, every 8-11 s its flank bays swing open and four drones come out (new `drone` enemy: ball cockpit, long hexagonal wings, red). Its boss stretch alternates long lagoons (2600) and land (1100). Still to do once approved: a bestiary card for the drone too, and bestiary card and stills, sector tables, How to play, trophy, VR check (the water-line clipping is built for VR but untested in a headset).
- **Enemy fighters loop wide (2026-12-18):** enemy fighters (raiders) must never fly in a line alongside the player's squadron. Out in the open they always fly big loops round the play area (each its own size, about half going the other way), boss-fight fighters included. Chris plans a proper **dogfight mode** soon; design it then.
- **Roll help (2026-12-18):** now and then (every 7-12 s at most) a toast warns about 0.8 s before enemy fire that would hit you lands, saying which way to roll and the key (spoken too, with a blip; not while invincible, rolling or recharging). Round barrel-roll buttons with a roll icon sit at the middle of the left and right screen edges all game, dim while the roll recharges, and the one to press glows with the warning. Not in VR (no screen HUD there: the warning is spoken and the blip sounds).
- **Cheats and dev links (2026-12-18):** new cheat `unstoppable` (also `unstopable`): full shield that can't be taken down. New cheat `armedtothecore`: unlimited ammo of every kind (cannon shots, all four specials, novas, satellite strikes, airstrikes, deflector charge). A code that starts a longer one (`armed`) waits about a second in case you're still typing, and letters part-way through a code don't set off their controls. Dev-only link parameter `cheat=` takes a comma list, e.g. `play.html?boss=leviathan&cheat=unstoppable,armed,armedtothecore` (a second `?` in place of `&` works too). Cheats stay secret: not in How to play or the README.
- **Leviathan opacity (2026-12-18):** in the flat view (no depth buffer) anything its hull or conning tower would hide from the camera is skipped (plates, detail lines, glows, whole armour pieces, which also can't be targeted while round the far side). VR has real depth so it's unaffected. If other bosses show the same see-through problem, the same test (`occ` in render/bossKit.ts) can be given their shape.
- **Leviathan additions (2026-12-18):** two swivelling missile turrets on sponsons on its upper flanks (armour 15 and 16; each scans its own side, swings on and raises its six-tube box to ripple missiles, a fifth step in its attack rotation); they stay out while it's above water and sink into their sponsons under sliding armoured doors as it dives, rising again partway through the breach; stowed, they can't fire or be hit). While under the lagoon it fires torpedo pairs from a compartment on its back that burst out of the water over its shadow. Drones now launch in pairs from the bays on the side facing you, growing out of a flash at the hatch. On land it settles low between its treads; it's kept above the ground whatever it's doing (it was sinking into land when destroyed), only floats when its whole hull is over the lagoon, and its lower tail fin folds up as the treads come down. Losing its second fan over land, the treads start down at once and it sinks slowly on its last fans, landing only once they're down.
- **Incoming-fire help (2026-12-18):** two new options, both on to start with: flash the round barrel roll button to press for every shot about to hit you, and glow the edge of the screen a shot will hit (yellow from 1.6 s out, turning red as it closes in; both edges for a shot straight at you). Both still show with Unstoppable on, for practice. Not in VR yet (no screen HUD there).
- **Message stack (2026-12-18):** messages that used to flash up across the middle of the screen now stack on the left under the radio call, up to four, each staying about 4 s (a repeat refreshes rather than duplicating). Score pop-ups over targets stay where they are. VR still has none of these on screen.
- **Dogfight mode (2026-12-18, first version):** any squadron of enemy fighters (any sector, any ground, boss fights too) brings up Join Dog Fight / Stay on Rail buttons while play carries on (aiming up and holding also joins; the offer lapses after 7 s). Joining dips dark and climbs into a 300-radius disc of open sky (ground grid, beacon pylons and fence at the edge, mountains beyond; the track isn't drawn). The rail, the track's other enemies and any boss wait. Fighters fly free in 3D (they can now be drawn pointing any way). The Guard squadron comes along (three scramble if none was up): they chase bandits and sometimes shoot them down; bandits make attack runs on you or on them (one ally at most is lost). Options: Dogfights (on), Free flight in dogfights (off: your craft follows the nearest bandit, closing to about 40 behind, and you just aim; on: the reticle steers). Near the edge, floor or ceiling both screen edges glow yellow to red and you're turned back. All bandits down, or 90 s, then you ease back onto the rail where you left it. Code: src/game/airfight.ts, src/render/airfight.ts. Still to do: VR (not offered there yet), a proper look at balance (bandits' hit rate, your speed), touch-testing the buttons, sounds and maybe a radar/arrow to the target when it's behind you, and whether the arena should take on the sector's scenery.
- **Nuke and fighter flights (2026-12-18):** the nuke now also claims every power-up up to the edge of view (those it shakes loose too) and bursts any supply crate in view. Every sector from 2 now has at least two flights of enemy fighters (a layout short of open sky used to get none, so no dogfight was ever offered there): extras are placed at the end of generation where nothing clears them.
- **Screamers (2026-12-18):** the Leviathan's TIE-style drones are named **Screamers** on screen (code still calls them 'drone'); they howl as they launch and when one starts an attack run in a dogfight. They now take part in dogfights. Dev link `?dogfight=R,D` stages a dogfight (R squadron fighters, D Screamers) 2.5 s into a run. Still need their enemy-viewer card.
- **War Machine** (sector 13, the final and hardest boss, built 2026-12-18): a long armoured hull on four robot-dog legs (Boston Dynamics-style gait, diagonal pairs), wading with splashes in lagoons; shoulder rotary cannons, missile racks, mortars, a chin gun, knee guns and twin siege cannons (11 armour pieces, toughest armour and core). Chris: "looks good for now". **Its charge (2026-12-19):** about every 26-34 s (first after 16 s) it charges and a live Flee / Fight prompt (game doesn't stop, 4.5 s, a bar runs down; aim down and hold = flee, aim up and hold = fight). Flee: you're thrown backwards down the track for 3 s, still facing it, and it drops away. Fight: you break off the rail and circle it gunship-style (nose turned in; it stands its ground, its guns firing tracer bursts at you); after 14 s a "Back to the rail?" prompt (or aim up and hold), back anyway at 26 s or when it's down. No answer: the run ends (only UNSTOPPABLE survives). Not in VR yet (never charges there). Code: src/game/warCharge.ts. Still to do: bestiary card, stills, sector tables, trophy, VR.
- **Styling:** restyle the Ironclad after sci-fi tank references, and make the Juggernaut look clearly different from it. More Juggernaut detail to come later.

Ground bosses (Ironclad, Juggernaut) are too big for valleys: their boss stretch is always open field. Flying bosses (the Storm Crow, the Leviathan) may fight over open field, a lagoon or a crevasse (Chris, 2026-12-18): in a crevasse they ride a little higher and the walls part round them (flat view and VR), so they never sink into the rock. The jump jet was renamed from "Harrier" (only a reference) to **Storm Crow** (Chris, 2026-12-18; code kind `stormcrow`). Each needs its desktop and VR look (keep them matching), a trophy, a card in the bestiary (`bestiary.html`, alongside the current eight bosses) and How to play text.

## Dogfights, round two (asked 2026-12-18, built 2026-12-19, beta)

- **Also (2026-12-19):** a dragon or eel whose head is shot off always breaks into at least five pieces, which
  bounce in over 3 to 4.5 seconds at any speed. Guard fighters climb over a tunnel's mouth instead of flying at it.
  Enemy fighters do too, but about one in three hits the rock round the mouth and explodes (no points). Between
  mountains their loops narrow and climb over the walls, and now and then one flies into the wall.
- **Level standards (2026-12-19):** src/level/rules.ts holds them; generate.ts tries layouts until one keeps to all of
  them; `npm run check:levels` checks. Length 60 s (sector 1), 80 s plain, 120 s with a big battle, 180 s for the War
  Machine's (always a mid-sector attack and a train). Elsewhere a train replaces the mid-sector attack. Carriers are now
  placed by the generator (before, they hardly ever found room). **To define with Chris:** rule 5, what every sector
  is guaranteed (now from sector 3: a fork, forcefield, ground units, care package, carrier).
- **Bigger dogfight arena, lock-on, wall following (2026-12-19):** radius 560 (720 with a carrier; was 300 and 420),
  ceiling 240; bandits regroup within about 260 of you. Options: Dogfight flying (Auto-follow, Lock on target, Free
  flight) replaces the Free flight tick box (old setting carried over). Near the edge your craft follows the curve.
- **Crossing over the train (2026-12-19):** your rail bends across the railway (`crossOff` and `crossing` in level/track.ts,
  placed in generate.ts as `Level.train.cross`): twice in a battle, once when overtaking. You climb 16 over the roofs and
  come down on the other side. Works in VR. **Left:** try it in a real headset; how often it happens is a guess.
- **Ground units and the armoured train (2026-12-19):** jeeps, troop carriers, light and heavy tanks (game/ground.ts,
  render/ground.ts); a train battle in sectors 2, 4, 6 and 8 and in about half of the sectors from 9 to 13
  (game/train.ts, render/train.ts, level/rail.ts): 6 + half the sector number in cars, up to 12, with slab armour and
  plates over every gun, hut and the reactor that come off first. You surge up alongside it and drop back; and in
  sectors 3, 5, 7 and 12 you overtake a shorter one (Level.train.pass). Dev link: `?train=1` (with `&sector=N`). Shared model kit:
  render/solid.ts. **Left:** sector 1 rarely has room for vehicles; bestiary cards for the vehicles and train; balance;
  check in a headset.
- **Jelly and ray redrawn (2026-12-19):** render/cosmic.ts. **Tunnel music (2026-12-19):** echoes and a metallic ring
  instead of muffling (audio/tracks.ts).
- **Storm Crow and towers (2026-12-19):** the Storm Crow has two wing-top artillery turrets and two more rocket pods (12
  armour pieces), is 30% tougher, fires more often, and adds shells to its other attacks when enraged or back. Tall
  towers are several times stronger, so climbing over is the better answer.
- **Mid-sector boss fights (2026-12-19):** up to 40 seconds (was about 15), half as much armour again, faster fire as
  the boss weakens, an enraged stage that calls in fighters, and it breaks off at 25% strength (50% when a carrier
  comes). Those sectors are longer to make room. **Next: make all the bosses harder** (asked for, not started).
- **Fixes (2026-12-19):** carrier guns can be targeted (brackets and a strength bar; missiles, laser, nuke and
  auto-fire hit them too), and with Free flight off your craft alternates gun runs round the carrier with chasing
  bandits. Shot-down bandits and Guard fighters fall in flames and explode on the ground. No dogfight starts unless
  the sky is open here and ahead. Cheats, power-ups and satellite strikes carry between sectors and through
  checkpoint retries. Music: a Music button on the title and pause menus, pausing cuts it at once, real reverb in
  tunnels, and it plays on through the Sector clear screen. Guns' strength (16 + 4 a level) needs judging in play.

- **Enemy carrier** starts dogfights now (not squadrons): from sector 3, once there (sector 3), twice (4-6), three times (7 on) per sector, at open-sky spots (never at a boss, in or near a tunnel, a fork, a mid-sector boss's stretch or the sector's end). A portal flashes open far ahead, high over the track; the carrier (a bulbous, ribbed, almost organic airship with pulsing veins, back fins and engine pods) slowly comes out of it. **The game pauses at the offer** (music plays on) with Join focused. Join: the arena (radius 420) is round you and it. It launches fighters and Screamers in turn from six flared tubes on its flanks (sized for them), up to 5 + level at once; 4-8 gatling turrets (more by sector) fire leading tracer bursts, a heat-seeker turret underneath drops pairs of homing missiles. Shoot every gun (300 each, 1500 for the last) and it stops launching and backs out through a new portal; the dogfight ends once it's gone and every fighter is down (All clear). Stay on Rail: it sends a squadron at you and leaves. A mid-sector boss (from sector 3) breaks off when a carrier comes partway into its fight. Announced: "Large ship approaching", radio and screen-reader text. Code: src/game/carrier.ts, src/render/carrier.ts. Dev: `?dogfight=R,D` stages one (R fighters, D Screamers, then a carrier).
- **Tougher bandits:** fighters and Screamers in a dogfight have 4-9 hit points by sector; the Guard hit less often (10%), never finish one off, and avoid your target. Rail squadrons no longer offer a dogfight.
- **Guidance:** a cyan arrow at the side of the view toward the nearest bandit ("Bandit" / "Bandit behind"), hidden when it's near the middle of your view; an orange "Evade" arrow and that roll button lit (with the flash option) when a shot or heat seeker will hit within about 1.4 s; spoken now and then. The offer now sits below the reticle so it doesn't hide the carrier.
- **Dogfight mode (beta)** on the title screen (not in VR): starts in sector 3 on an open-sky layout, carrier after carrier, each tougher, joined straight away. The rest of the mode is to be designed.
- **VR dogfights and War Machine charge (2026-12-19, built, not yet tried in a headset):** arena all round you, level horizon, eased turns, edges darken while turning (option), left-stick steering, choices on a panel. To judge in the headset: comfort, scale, frame rate on a Quest, panel sizes.
- **Carrier collisions (2026-12-19):** while you steer, two bumps throw you clear and the third is a crash; Unstoppable and Invincibility only bounce.
- **Still to do:** balance (carrier gun hit points, launch rate, heat-seeker speed), the carrier's look in more detail and from close up (a hull push-out keeps you from flying through it), its bestiary card, final-battle dogfights at chosen bosses, touch-testing the buttons, and whether Dogfight mode should skip the sector-end boss.

## Cities and the sector plan (built 2026-12-19)

- Built: cities, expressways, civilian cars (sedan, sports car, minivan, pickup, SUV, flying), rooftop guns, roadblocks,
  low bridges, jumpers, decay, dogfights over a city, the sector plan (rules 5, 8 and 9 in `src/level/rules.ts`),
  real tunnel reverberation, novas hurting an open core.
- Sectors 5 and 7 have no train now: their main event is the carrier's dogfight.
- Each city is in one state all through. Small cities in most other sectors (`smallCity`). The rail crosses rooftops into
  the next street in the big ones. Very tall towers: two a sector at most.
- Bosses toughened: armour, fire rate, fewer shields dropped, first attacks longer (`startBoss` and `bossStep`).
- Dev links: `?city=1` (sector 5), `&hop=1` just before a crossing, `&sector=7` worn, `&sector=10` ruined, with Storm Crow.
- To judge in play: how hard the guns, jumpers and low bridges are; how strong the tunnel sound is (`tracksTick` and
  `soundInside`); the city in a real headset.

## Music (2026-12-18)

- **Chris's Suno tracks** replace the synthesised score (src/audio/tracks.ts; files in public/music, about 69 MB, streamed rather than cached offline): a level track and a faster boss track per group of three sectors (8 groups, sectors 25 on go round again), and a dogfight track. Two decks crossfade, so a track never stops before the next starts; pausing fades and resumes in place. In tunnels, halls, caves, underpasses and buildings the music rings and echoes as if down a tube until you come out. The synth score plays only if a track fails. Catalogue of every track and every in-game line: the "Vector Run soundtrack and script" artifact (https://claude.ai/artifact/MxwCng7opbpbqJWAVaC2YA).
- **Not yet checked:** the tunnel muffling in the browser, and a production build/deploy with the music folder.
- **Each sector its own track?** Chris wants each level to have its own soundtrack eventually: 24 level tracks; boss tracks can stay per group.
- **Voices:** characters to be created, then each line in the script assigned a speaker and voiced.

## Later features (TODO)

- **Soundtrack media player** on the site: play the game's tracks (titles, where each plays).
- **Preloader mini-game** (if a preloader is ever needed, e.g. for the music): a basic arcade shooter in the vector style, a jet locked to the bottom of the screen moving left and right, shooting up at enemies slowly dropping from the top (Space Invaders / Galaxian-like). To be defined later.

## Decided

2026-12-17: the code is MIT licensed for now (the plan is to sell the game for $0.99 on the Meta store once it's ready); the concept art stays out of the repo; the empty `~/Projects/Simari/rail-shooter` folder WebStorm left behind went to the Trash.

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
