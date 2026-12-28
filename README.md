# Vector Run

A first-person rail shooter in glowing vector graphics. You pilot a giant mech along an auto-generated track through tunnels, grid halls, open ranges and mountain crevasses, blasting neon enemies and a boss at the end of every sector.

Written in TypeScript with no game libraries. Vite builds it into one self-contained page.

## Running it

You need Node.js 20 or newer.

```sh
npm install
npm run dev        # play at http://localhost:5173 with live reload
npm run build      # type-check, then write dist/: play.html (the game), bestiary.html, index.html (landing page), soundtrack.html
npm run typecheck  # strict TypeScript check only
npm run format     # Prettier
```

## Code layout

| Folder | What's in it |
|---|---|
| `index.html` | The landing page (front page); its script and styles are in `src/site/` |
| `worker/music.js` | Runs on Cloudflare for `/music/*` and `/clips/*` only: sends songs and videos in pieces when a player asks (Safari needs it) |
| `soundtrack.html` | The soundtrack page, served at /soundtrack: every song with a player; its script and styles are in `src/site/` |
| `gameplay.html` | The Game play page, served at /gameplay: seven short scenes filmed in the game (`public/clips/`); its script and styles are in `src/site/` |
| `play.html` | The game page, served at /play: the game screen, HUD, menus, how-to-play and options |
| `src/main.ts` | Entry point and frame loop |
| `src/config.ts`, `src/types.ts` | Constants, palettes and shared types |
| `src/state.ts`, `src/settings.ts` | The run in progress, input state, options, best score and sector colour themes |
| `src/level/` | Seeded random numbers, the track curve and forks, and the sector generator |
| `src/game/` | Per-frame update, combat, bosses, and runs and checkpoints |
| `src/render/` | Camera, landscape, enemies, bosses, mech cannons, effects and the frame renderer |
| `instructions.html` | The instruction booklet, served at /instructions, with line drawings; its styles are in `src/site/instructions.css` |
| `src/audio/` | Synthesised sound effects and the glory-metal soundtrack |
| `src/ui/` | Menus, HUD and the options form |
| `src/input.ts` | Keyboard, mouse and touch |

## Controls

| Action | Keyboard | Mouse / touch |
|---|---|---|
| Aim | Arrow keys or WASD | Move the mouse, or tap where you want to hit |
| Fly in a dogfight | WASD (the arrow keys and mouse only aim) | On a touch screen, aim out toward an edge |
| Options | Escape, then Options | The gear, top right |
| Fire | Space or J | Click or tap |
| Dodge left / right | Left Shift / Right Shift (hold to stay on that side) | Dodge button |
| Dodge the way you're steering | K | Dodge button |
| Barrel roll left / right | Z / X | Roll ⟲ / Roll ⟳ buttons |
| Barrel roll the way you're steering | R | |
| Boost / brake (in a dogfight you're flying) | Tap T / hold T | Tap / hold the Boost button |
| Deflector shield (on/off) | E | Deflector button |
| Fire special weapon | F | Special button |
| Switch special weapon | Q | Swap button |
| Nova bomb | B | Nova button |
| Music on/off | M | Options menu |
| Pause | Esc or P | |

Where a tunnel forks, steer or aim left or right (or up or down, for forks that split vertically) as you approach: the mech drifts toward that branch and glides into it. Hidden tunnels work the same way. The gold glow marks the bonus path.

## Features

- Procedural sectors that morph smoothly between tunnels, grid halls, open ranges and mountain crevasses, with tunnel forks that let you pick a path (one has a bonus).
- Each sector has its own colour theme: Crimson, Cobalt, Amber, then Silver.
- Four cannon Marks (Mk II 20 shots, Mk III 30, Mk IV 40), charged by shooting crystals.
- Neon worms: a snaking chain of segments; shoot every one for a bonus.
- Barrel rolls (Z / X, or flick a VR thumbstick): a dragon's or giant eel's body slips past you while you spin.
- Decoy flares: when you're down to your last two shields and four or more shots are closing in, the mech fires a salvo on its own (3 a sector) and the incoming fire chases the flares instead of you.
- Ground units (gun jeeps, troop carriers, light and heavy tanks, robot dogs that turn and pounce) on open range, in halls and in mountain passes, and an armoured train that runs on a railway beside the track through some sectors.
- VR dogfights and boss fights (src/vr/arena.ts, vr.ts): choices on a panel, left-stick steering, level horizon, eased turns and darkened edges.
- The Gyre's sector: in place of a train it rolls by again and again, shut tight: first far off (for the story: it doesn't attack), then coming at you from ahead, more often as the fight gets near. Whichever side it leaves on, it comes back on that side. The Guard and the Sledges open fire on it (src/level/orbs.ts, src/game/orb.ts).
- Model viewer (bestiary.html; src/bestiary/hangar.ts, fights.ts): bosses, enemies, friendly units and civilians in 3D, with the bosses' versions, states and attacks.
- Train crossings: your track bends over the railway (level/track.ts `crossOff`), two or three times in a battle and once when overtaking.
- What's new: release notes in a modal, shown once per release (text and `data-release` in play.html, src/ui/news.ts).
- Level standards (src/level/rules.ts): length in seconds, one big battle a sector, a set shape, checkpoints at most 30 s apart, guaranteed features, landscape variety and no long lulls. While you play, `fillIn` (src/game/update.ts) sends in a small, easy group whenever you've nearly cleared the sky. `npm run check:levels` tests them over thousands of layouts.
- Care packages: before heavy fighting, a first-aid kit (white with a red cross: +2 shield) or an ammo crate (Mk I becomes Mk II, otherwise 1.5 loads) parachutes in, or in a tunnel rises out of a floor hatch on a scissor lift. Shoot it open or fly into it to collect it (one hit while it's still falling on its parachute bursts it open in mid-air, for a 150-point bonus); miss it and it goes past. In a dogfight or an open boss fight, health and ammo float ahead of you as small spinning coins: shoot one, or fly into it.
- A deflector shield you switch on and off to ride out heavy fire; it drains while on and recharges while off.
- Special weapons collected along the track: seeker missiles, swarm missiles, a laser cannon and a nuke, plus the Furnace and the Cryo lance, taken from bosses you beat (`src/game/jets.ts`). Missiles go for enemies first, then what's in your way.
- Cannons overheat after ten seconds without a break (`src/game/heat.ts`, an option); two pickups that go together fuse (`src/game/fusion.ts`); one of three upgrades after each boss (`src/game/upgrades.ts`).
- Power-ups: spread, rapid, shield and nova bomb. A nova or nuke collects every power-up in view. Novas also recharge, one every 25 seconds up to 3.
- The Widow is seen from far off at the end of its sector, walking in to where it's fought (`src/game/widowFar.ts`); so are the Ironclad (`ironFar.ts`) and the Bastion (`bastionFar.ts`). A carrier shot down in a dogfight lies burning beside the track afterwards where there's room (`src/game/carrierWreck.ts`).
- Fifteen bosses, one a sector, that retreat along the rail ahead of you (the Kraken comes late, in sector 11, for the story; the Storm Crow also attacks part-way through its sector). All are now fought in the open instead (`src/game/open.ts`): fly free, or stay on the rail and circle them. They return as Prime from sector 14 and Omega from sector 27.
- Checkpoint gates in every sector, including one just before the boss. If you die, you can retry from the last gate with full shields.
- Test help while the game is in beta (`src/game/help.ts`): off for everyone except testers sent `/play?test=1`, which turns it on in that browser: they can't die and have every weapon. `BETA` in `src/config.ts` turns it off for good, along with `?cheat=` links on the live site.
- Four voices on the radio, each with its own kind of news (`src/ui/radio.ts`): the copilot (what's ahead and what's on your tail), Base (the mission), the Guard Leader (dogfights and friendlies) and the computer (your mech).
- Dogfights (beta): from sector 3 an enemy carrier comes through a portal; the game pauses to offer a dogfight round it (it launches fighters and Screamers, with gatling turrets and a heat-seeker turret to shoot off) or staying on the rail. Guidance arrows, a Dogfight mode on the title screen, and options to turn the offer off and to choose how you fly. Nothing follows an enemy for you: hold the reticle on a plane to lock on, then press H (X in VR) to follow it (`src/game/follow.ts`). Shoot off every gun and its hull can be shot down before it escapes; the area is clear once every fighter is down. Bigger planes turn up from sector 3 (`src/game/fliers.ts`, `src/render/units.ts`): Stingers, Broodlifters, Vortexes and Rooks, in dogfights and on the rail, never in a boss fight. Fighters drop power-ups that fly to you. Near the edge of the arena your craft follows its curve.
- A radar (`src/render/radar.ts`, an option): on the rail it shows enemies and squadrons on their way a few seconds early (`src/game/inbound.ts`); in a dogfight, everyone in the arena. Also in VR.
- The War Machine (`src/game/warOpen.ts`, shape in `warShape.ts`, model in `src/render/bossWar.ts`): a floating four-armed colossus, fought in four acts: its arms (hammer, blade, lance, storm gun), its halo (six blades, Vortexes, a dive), its second shape (`xf`: the spike splits into four legs, with claws, knee guns and two cannons that can't be shot off), then its core (double pounces, a stamp and an eye beam).
- Crevasses (`src/level/valley.ts`, `src/game/slide.ts`): crossings over a low ridge into the next valley (they share `hops` with the city streets), and rockslides you lean away from or shoot apart. Dev links: `?sector=2&slide=1`, `?sector=11&valley=1`.
- Supply convoys (`src/level/convoy.ts` picks the road before anything else is laid out, `src/game/convoy.ts` runs it). Any sector can have one; over open ground it swings in from the side, along a winding dirt road. Dev link: `?convoy=1` (every dev link picks a layout that has what it asks for).
- Suspension bridge and convoy escort: the zone and its clear run are laid out in `src/level/convoy.ts`, the blockades in `src/level/city.ts`, the mission in `src/game/escort.ts`, the drawing in `src/render/bridge.ts`. Sector 4 on, but never in the Gyre's sectors, which have no water (`isDry`). Dev link: `?bridge=1`. To meet one enemy: `?meet=warden` (or grub, wisp, orb, worm, dragon, eel), with `&sector=`.
- Ground vehicles under dogfights: `src/game/armour.ts`. Who steers there on a flat screen: `src/game/fly.ts`.
- Missed roadblocks (`fallBack` in `src/game/city.ts`): once, one still standing sets up again further up the street, if there's room. Dev link: `?sector=10&road=1`.
- Aggression (`src/game/nerve.ts`): one number per sector, 1 to 27, in the `AGGRESSION` table, sets how many damaged enemies run instead of fighting on.
- Cities (`src/level/city.ts`, `src/game/city.ts`, `src/render/city.ts`): an avenue 20 below the rail with traffic, lights and side streets, three districts, each city in one state (pristine, worn or ruined), crossings over the rooftops into the next street, left or right as you choose (`hops` in `src/level/track.ts`), towers that fall across the avenue, rooftop guns, roadblocks, jumpers, and traffic lights and skybridges you can shoot down (a damaged one may swing down across your path). Sectors 5, 7 and 10 are city nearly all the way; most others pass through a small one. Expressways run beside the rail elsewhere.
- What's in front of what (`src/render/sight.ts`): airliners and private jets are backdrop only, far off and behind everything (two at most a sector), while news helicopters hold over a city's roofs; a building, bridge or mountainside covers any aircraft behind it, which can't be aimed at till it's clear; enemies, shots, pickups and the Guard are up front. The Guard squadron is never more than three, and comes once a sector, for its hardest stretch.
- Every sector: care package, hard stretch, main event, reward, plus two extras that change each sector (`src/level/rules.ts`).
- Music: recorded tracks (made with Gemini) in eight pairs (level and boss), one pair every two sectors and one for each of the last three, a dogfight track, an ending track and crossfades. In tunnels the music and every sound effect reverberate off the walls (`src/audio/tunnel.ts`).

## Accessibility

- Fully playable by keyboard, with visible focus and real button names.
- Separate on/off switches for sound effects and music, with a music volume slider.
- Options for game speed (down to 55%), aim assist, auto-fire (at enemies, power-ups or both), reduced motion (on automatically if your system asks for less motion) and a "Bone white" colour scheme.
- Support for Windows high-contrast (forced colours) mode.
- Screen-reader announcements for sector changes, hits, ammo and game over.
- A page that still explains the game when JavaScript is off.

Tested by keyboard in Chrome. Screen readers, zoom and reflow, touch devices and other browsers haven't been verified yet.

## Art

`art/mech-art-brief.md` holds the prompts used to generate concept art for the mech, its weapons and power-ups.

## License

The code is MIT. The music and artwork aren't: they're all rights reserved. [LICENSE](LICENSE) lists what's covered.

The controller picture in `public/controls/` is Meta's controller line art, used under Meta's own terms to show the VR controls (see `public/controls/NOTICE.txt`).

The game ends at sector 15 (`END` in `src/config.ts`), once each boss has been fought. The Prime (16 to 30) and Omega (31 on) rounds are still in the code: set `END` to `Infinity` to bring them back, with the rows and lines about them in `index.html`, `bestiary.html`, `play.html` and `levels.html` (last there in commit e440467).

The ocean (`src/level/ocean.ts`, `src/game/navy.ts`, `src/render/navy.ts`): the second half of the Leviathan's sector. It uses the `lake` landscape, with `L.sea` saying where the open sea begins; the water's height is `src/game/sea.ts`, which the drawing and everything afloat share.

Orbit and the Ark Citadel (sectors 14 and 15) are laid out by hand in `src/level/orbit.ts`, not from the seed: the `space`, `bay`, `coil` and `works` landscapes are theirs. Their bosses, Nightfall and the Matriarch, are in `src/game/ark.ts` (shapes in `arkShape.ts`, models in `src/render/nightfall.ts` and `matriarch.ts`), the places they're fought and everything seen on the way in `src/render/ark.ts`, and the race out in `src/game/flee.ts`.
