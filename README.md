# Vector Run

A first-person rail shooter in glowing vector graphics. You fly a strike craft on rails through nineteen fixed sectors, across several worlds, with a boss at the end of each and open-sky dogfights in between. Endless mode generates new sectors for as long as you last.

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
| `gameplay.html` | The Game play page, served at /gameplay: fourteen short scenes filmed in the game (`public/clips/`); its script and styles are in `src/site/` |
| `play.html` | The game page, served at /play: the game screen, HUD, menus, how-to-play and options |
| `src/main.ts` | Entry point and frame loop |
| `src/config.ts`, `src/types.ts` | Constants, palettes and shared types |
| `src/state.ts`, `src/settings.ts` | The run in progress, input state, options, best score and sector colour themes |
| `src/level/` | Seeded random numbers, the track curve and forks, and the sector generator |
| `src/game/` | Per-frame update, combat, bosses, and runs and checkpoints |
| `src/render/` | Camera, landscape, enemies, bosses, the cannons, effects and the frame renderer |
| `instructions.html` | The instruction booklet, served at /instructions, with line drawings; its styles are in `src/site/instructions.css` |
| `src/audio/` | Synthesised sound effects, the glory-metal soundtrack and the voices |
| `src/ui/` | Menus, HUD and the options form |
| `src/input.ts` | Keyboard, mouse and touch |

## Controls

| Action | Keyboard | Mouse / touch |
|---|---|---|
| Aim | Arrow keys or WASD | Move the mouse, hold your thumb on the round pad (a joystick, or a trackpad in Options), or tap where you want to hit |
| Game controller | | Sticks aim, right trigger fires, left trigger fires the special, bumpers roll, D-pad dodges, switches special and raises the deflector, A nova, X satellite or follow, Y airstrike, B or Menu pauses (`src/gamepad.ts`) |
| Fly in a dogfight | WASD (the arrow keys and mouse only aim) | On a touch screen, hold your thumb on the round pad; tap its middle to level out |
| Options | Escape, then Options | The gear, top right |
| Fire | Space or J | Click, hold Fire on a touch screen, or tap the picture |
| Dodge left / right | Left Shift / Right Shift (hold to stay on that side) | Dodge button |
| Dodge the way you're steering | K | Dodge button |
| Barrel roll left / right | Z / X | Roll ⟲ / Roll ⟳ buttons |
| Barrel roll the way you're steering | R | |
| Boost / brake (in a dogfight you're flying) | Tap T / hold T | Tap / hold the Boost button |
| Deflector shield (on/off) | E | Deflector button |
| Fire special weapon | F | Special button |
| Switch special weapon | Q | Swap button |
| Read the last messages (phones) | | Chat button on the left |
| Nova bomb | B | Nova button |
| Music on/off | M | Options menu |
| Pause | Esc or P | |

Where a tunnel forks, steer or aim left or right (or up or down, for forks that split vertically) as you approach: your craft drifts toward that branch and glides into it. Hidden tunnels work the same way. The gold glow marks the bonus path.

## Features

- Nineteen sectors, the same for every player and every run (the best of hundreds of generated layouts, or laid out by hand; `src/level/locked.ts`, checked by `npm run check:locked`), that morph smoothly between tunnels, grid halls, open ranges and mountain crevasses, with tunnel forks that let you pick a path (one has a bonus).
- Each sector has its own colour theme: Crimson, Cobalt, Amber, then Silver.
- Four cannon Marks (Mk II 20 shots, Mk III 30, Mk IV 40), charged by shooting crystals.
- Neon worms: a snaking chain of segments; shoot every one for a bonus.
- Barrel rolls (Z / X, or flick a VR thumbstick): a dragon's or giant eel's body slips past you while you spin.
- Decoy flares: when you're down to your last two shields and four or more shots are closing in, your craft fires a salvo on its own (3 a sector) and the incoming fire chases the flares instead of you.
- Ground units (gun jeeps, troop carriers, light and heavy tanks, Buzz Hounds that turn and pounce) on open range, in halls and in mountain passes, and an armoured train that runs on a railway beside the track through some sectors. In the story, sector 8's hauls the War Machine in pieces (`src/render/warLoad.ts`) between gun cars. You can shoot off its 16 guns (`makeHaul` in `src/game/trainShape.ts`), but its armour holds and it always gets away.
- VR dogfights and boss fights (src/vr/arena.ts, vr.ts): choices on a panel, left-stick steering, level horizon, eased turns and darkened edges.
- The Gyre's sector: in place of a train it rolls by again and again, shut tight: first far off (for the story: it doesn't attack), then coming at you from ahead, more often as the fight gets near. Whichever side it leaves on, it comes back on that side. The Guard and the Sledges open fire on it (src/level/orbs.ts, src/game/orb.ts).
- Bestiary, the model viewer (bestiary.html; src/bestiary/hangar.ts, fights.ts): bosses, enemies, friendly units and civilians in 3D, with the bosses' versions, states and attacks.
- Train crossings: your track bends over the railway (level/track.ts `crossOff`), two or three times in a battle and once when overtaking.
- What's new: release notes in a modal, shown once per release (text and `data-release` in play.html, src/ui/news.ts).
- Level standards (src/level/rules.ts): length in seconds, one big battle a sector, a set shape, checkpoints at most 30 s apart, guaranteed features, landscape variety and no long lulls. While you play, `fillIn` (src/game/update.ts) sends in a small, easy group whenever you've nearly cleared the sky. `npm run check:levels` tests them over thousands of layouts.
- Care packages: before heavy fighting, a first-aid kit (white with a red cross: +2 shield) or an ammo crate (Mk I becomes Mk II, otherwise 1.5 loads) parachutes in, or in a tunnel rises out of a floor hatch on a scissor lift. Shoot it open to collect it early (one hit while it's still falling on its parachute bursts it open in mid-air, for a 150-point bonus); any you don't shoot is drawn in to you as you pass, so none is ever missed. In a dogfight or an open boss fight, health and ammo float ahead of you as small spinning coins: shoot one, fly into it, or it comes to you after a few seconds.
- A deflector shield you switch on and off to ride out heavy fire; it drains while on and recharges while off.
- Special weapons collected along the track: seeker missiles, swarm missiles, a laser cannon and a nuke, plus the Furnace and the Cryo lance, taken from bosses you beat (`src/game/jets.ts`). Missiles go for enemies first, then what's in your way.
- Every sector has a main goal and two extra ones, a star each, kept in the browser by boss (`src/game/goals.ts`); `mark()` counts what they ask for;
- Cannons overheat after forty-five seconds without a break (`src/game/heat.ts`, an option); two pickups that go together fuse (`src/game/fusion.ts`); one of three upgrades after each boss (`src/game/upgrades.ts`); the percentage of enemies shot down in a sector (`src/game/tally.ts`).
- Power-ups: spread, rapid, shield and nova bomb. A nova or nuke collects every power-up in view, and a nova breaks any forcefield in view. Novas also recharge, one every 25 seconds up to 3.
- The Widow is seen from far off at the end of its sector, walking in to where it's fought (`src/game/widowFar.ts`); so are the Ironclad (`ironFar.ts`) and the Bastion (`bastionFar.ts`). A carrier shot down in a dogfight lies burning beside the track afterwards where there's room (`src/game/carrierWreck.ts`).
- Nineteen bosses, one a sector, that retreat along the rail ahead of you (the Kraken comes late, in sector 15, for the story; the Storm Crow also attacks part-way through its sector). All are now fought in the open instead (`src/game/open.ts`): fly free, or stay on the rail and circle them. In Endless mode they return as Prime, then Omega.
- Checkpoint gates in every sector, including one just before the boss. If you die, you can retry from the last gate with full shields.
- Play time (`src/game/clock.ts`): real seconds in play this run, whatever Game speed is set to, shown on the pause menu, in each sector's details and when a run ends. Pauses, menus, films and the dogfight prompt don't count; lost tries do. It's saved with the checkpoint, so it lasts through a reload and follows an account.
- Test help while the game is in beta (`src/game/help.ts`): off for everyone except testers sent `/play?test=1`, which turns it on in that browser: they can't die and have every weapon. `BETA` in `src/config.ts` turns it off for good, along with `?cheat=` links on the live site.
- Four voices on the radio, each with its own kind of news (`src/ui/radio.ts`): the copilot (what's ahead and what's on your tail), Base (the mission), the Guard Leader (dogfights and friendlies) and the computer (your craft). A warning is said on the dot. News of what's ahead comes next: it breaks in on chatter at once and on the story after a second and a half. Gates are called ten seconds ahead at any speed, and the call stops once the gate is open.
- Story mode is the whole game in order; Level select (`src/game/levels.ts`) plays any sector you've reached on its own, with cannons and upgrades to suit, and leaves the saved story alone. Trophies are only won in Story mode.
- Endless mode (beta, `src/game/endless.ts`): one life and no checkpoints, with sectors made up fresh by the generator in a shuffled order: the early bosses, the later ones, then all of them as Primes and Omegas. It keeps its own best run and leaves the story's checkpoint alone.
- Controls on every page: simar-ui (npm) in the Vector Run look. `src/theme/_look.scss` has the colours and the keys, `src/theme.scss` the game's parts, `src/site/theme.scss` the site pages' and `src/bestiary/theme.scss` the Bestiary's. Only the parts in use are included. (The weapon wheel, aiming pad, round roll buttons and text links are the game's own.) `src/face.ts` puts your picture beside Play now when you're logged in. Your icon and its menu, top right, are `src/ui/me.ts`.
- Accounts (optional, off until `src/googleId.ts` has an ID): Sign in with Google or with Discord (its public ID is in `src/discordId.ts` and `wrangler.jsonc`; no secret is needed) keeps progress in a Cloudflare D1 database (`worker/account.js`, tables in `worker/migrations`), so it follows a player between devices. `src/account.ts` saves, and `src/game/merge.ts` joins two copies so nothing earned is lost. The two are separate accounts. Only Google's or Discord's ID number and the progress are kept.
- Dogfights (beta): one each in sectors 3 to 10, 15 and 17 (and an aircraft carrier at sea in 16), an enemy carrier comes through a portal and has to be fought; the game pauses to ask whether you fly free or stay and circle it (it launches fighters and Screamers, with gatling turrets and a heat-seeker turret to shoot off). Swarm, gunship and runner carriers each fight differently (`KINDS` in `src/game/carrier.ts`). In the story, sector 8's always gets away through its portal (`slips`), and Iggy follows it. Guidance arrows, a Dogfight mode on the title screen, and options to skip the question (you always stay and circle) and to choose how you fly. Nothing follows an enemy for you: hold the reticle on a plane to lock on, then press H (X in VR) to follow it (`src/game/follow.ts`). Shoot off every gun and its hull can be shot down before it escapes; the area is clear once every fighter is down. Bigger planes turn up from sector 3 (`src/game/fliers.ts`, `src/render/units.ts`): Stingers, Broodlifters, Vortexes and Rooks, in dogfights and on the rail, never in a boss fight. Fighters drop power-ups that fly to you. Near the edge of the arena your craft follows its curve.
- A radar (`src/render/radar.ts`, an option): on the rail it shows enemies and squadrons on their way a few seconds early (`src/game/inbound.ts`); in a dogfight, everyone in the arena. Also in VR.
- The War Machine (`src/game/warOpen.ts`, shape in `warShape.ts`, model in `src/render/bossWar.ts`): a four-legged iron beast, fought in three acts: its own weapons (trunk, tusks, missile turrets on the top joints of its back legs, knee Gatling guns), the tower that rises out of its back (`twr`: missile boxes, a gun, and bays that launch Vortexes), then the core under it, when it charges in twos. At half health it sits up on its hind legs and calls Nightfall with the dish on its head (`nightfall()`): a short film the first time, the satellite's beam sweeping at you while it calls, and a strike that sends you back to the checkpoint, like the Kraken's, unless you shoot off both the dish (target 14) and the aerials (15) in time. `npm run check:arms` checks none of its parts pass through each other. In development, `?boss=warmachine&act=2` starts with the tower up and `act=3` with only its core.
- Nightfall's ranging shots (`src/level/rays.ts`, `src/game/rays.ts`, `src/render/rays.ts`): on the way to the War Machine, a ring marks the ground and a beam comes down in it; lean away or barrel roll. Dev link: `?sector=17&rays=1`.
- The story's radio calls by sector: `src/game/story.ts`. The enemy are the Chitinids ("the Chitin" on the radio).
- Story scenes (`src/game/storyCut.ts`, `src/render/storyCut.ts`): the key stolen, sinking and snatched, and the Icebreaker through the ice. Dev links: `?boss=stormcrow&film=1`, `?boss=kraken&film=sink`, `?boss=leviathan&film=1`, `?boss=icebreaker&film=1`.
- Crevasses (`src/level/valley.ts`, `src/game/slide.ts`): crossings over a low ridge into the next valley (they share `hops` with the city streets), and rockslides you lean away from or shoot apart. Dev links: `?sector=2&slide=1`, `?sector=11&valley=1`.
- Supply convoys (`src/level/convoy.ts` picks the road before anything else is laid out, `src/game/convoy.ts` runs it). Any sector can have one; over open ground it swings in from the side, along a winding dirt road. Dev link: `?convoy=1` (every dev link picks a layout that has what it asks for).
- Suspension bridge and convoy escort: the zone and its clear run are laid out in `src/level/convoy.ts`, the blockades in `src/level/city.ts`, the mission in `src/game/escort.ts`, the drawing in `src/render/bridge.ts`. Sector 4 on, but never in the Gyre's sectors, which have no water (`isDry`). Dev link: `?bridge=1`. To meet one enemy: `?meet=warden` (or grub, wisp, orb, worm, dragon, eel), with `&sector=`.
- Ground vehicles under dogfights: `src/game/armour.ts`. Who steers there on a flat screen: `src/game/fly.ts`.
- Missed roadblocks (`fallBack` in `src/game/city.ts`): once, one still standing sets up again further up the street, if there's room. Dev link: `?sector=10&road=1`.
- Aggression (`src/game/nerve.ts`): one number per sector, 1 to 27, in the `AGGRESSION` table, sets how many damaged enemies run instead of fighting on.
- Cities (`src/level/city.ts`, `src/game/city.ts`, `src/render/city.ts`): an avenue 20 below the rail with traffic, lights and side streets, three districts, each city in one state (pristine, worn or ruined), crossings over the rooftops into the next street, left or right as you choose (`hops` in `src/level/track.ts`), towers that fall across the avenue, rooftop guns, roadblocks, jumpers, and traffic lights and skybridges you can shoot down (a damaged one may swing down across your path). Sectors 4, 6 and 10 are city nearly all the way; most others pass through a small one. Expressways run beside the rail elsewhere.
- What's in front of what (`src/render/sight.ts`): airliners and private jets are backdrop only, far off and behind everything (two at most a sector), while news helicopters hold over a city's roofs; a building, bridge or mountainside covers any aircraft behind it, which can't be aimed at till it's clear; enemies, shots, pickups and the Guard are up front. The Guard squadron is never more than three, and comes once a sector, for its hardest stretch.
- Every sector: care package, hard stretch, main event, reward, plus two extras that change each sector (`src/level/rules.ts`).
- Music: recorded tracks (made with Gemini) in nine pairs (level and boss), each shared by two or three sectors, a dogfight track, an ending track and crossfades. In tunnels the music and every sound effect reverberate off the walls (`src/audio/tunnel.ts`).

## Accessibility

- Fully playable by keyboard, with visible focus and real button names.
- Voices: an announcer's warnings, and radio calls from the copilot, Base, the Guard squadron and the airliner's captain, recorded clean and made to sound like a headset as they play (`src/audio/voice.ts`). `node scripts/voices.mjs "<folder>"` brings new recordings in. Nobody says the same thing twice running, most lines are said once a sector, and how-to lines once ever (remembered in the browser; Reset announcements in Options starts them over). The announcer can be On, Polite (only important warnings, each once a level) or Off.
- Installable, and plays offline (`public/sw.js`): the game, its 3D cannons and, once installed, every voice are saved, and an update only fetches the clips that changed. The music (~80MB) is saved if you tick it in Options; VR needs a connection.
- Separate switches for sound effects, the announcer, radio voices and music, with a music volume slider.
- Phones and tablets: the picture takes the shape of the screen and fills it, upright or sideways (`view` in `src/config.ts`, `src/render/canvas.ts`), under small icon buttons (`src/ui/icons.ts`); full screen and sideways as you play (`src/ui/phone.ts`), a screen that stays awake, vibration (`src/ui/buzz.ts`) and automatic picture quality on any device that can't keep up (`src/render/pace.ts`); all but the wake lock have an option.
- Options for game speed (55% to 200%), aim assist (on by default on touch screens), auto-fire (at enemies, power-ups or both), auto-roll (off by default), reduced motion (on automatically if your system asks for less motion) and a "Bone white" colour scheme.
- Support for Windows high-contrast (forced colours) mode.
- Screen-reader announcements for sector changes, hits, ammo and game over.
- A page that still explains the game when JavaScript is off.

Tested by keyboard in Chrome. Touch controls tried on a Pixel phone. Screen readers, zoom and reflow, and other browsers (Safari above all) haven't been verified yet.

## Tests

`npm test` checks the types, tests the rules of the game (Vitest), builds the site and then plays it in a real Chrome (Playwright): every boss and flight loads and runs without errors, a run can be paused, lost and carried on from a checkpoint, every menu and page passes the automated WCAG 2.2 AA checks from a 320px phone to a desktop, and the built game opens with no connection. `npm run coverage` says how much of the code that reaches. The git hooks run the quick checks before a commit and all of it before a push; GitHub runs it again.

What they can't tell: whether a fight is fun or fair, how it feels in a real headset or on a real phone, Safari and Firefox, and screen readers. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Art

`art/mech-art-brief.md` holds the prompts used to generate concept art for your craft, its weapons and power-ups.

## License

The code is MIT. The music and artwork aren't: they're all rights reserved. [LICENSE](LICENSE) lists what's covered.

The controller picture in `public/controls/` is Meta's controller line art, used under Meta's own terms to show the VR controls (see `public/controls/NOTICE.txt`).

The game ends at sector 19 (`END` in `src/config.ts`), once each boss has been fought. The Prime (20 to 38) and Omega (39 on) rounds are still in the code: set `END` to `Infinity` to bring them back, with the rows and lines about them in `index.html`, `bestiary.html`, `play.html` and `levels.html` (last there in commit e440467).

The ocean (`src/level/ocean.ts`, `src/game/navy.ts`, `src/render/navy.ts`): the second half of the Leviathan's sector. It uses the `lake` landscape, with `L.sea` saying where the open sea begins; the water's height is `src/game/sea.ts`, which the drawing and everything afloat share. The aircraft carrier there (`src/game/flattop.ts`, `src/render/flattop.ts`) has to be sunk to go on, and is fought like a boss: fly free, or stay and circle it (`offerShip` in `src/game/airfight.ts`; `G.af.ship` says which). It shares its guns and launches with the portal carrier (`src/game/carrier.ts`); in development, `?sector=16&flat=1`. Its escort ships and the planes on its deck (the ones it launches) are `src/game/flotilla.ts` and `src/render/flotilla.ts`.

The flights between worlds (after sectors 10, 11, 13 and 14) each open with a scene of you leaving (`src/game/departFilm.ts`, `src/render/departFilm.ts`) and are `src/level/passage.ts`, `src/game/passage.ts` and `src/render/passage.ts`; in development, `?pas=dunes|moon|hive|home`, with `&at=belt|end` to start later. Their ring gates are `makeRing` in `src/level/gate.ts`. The trench run along the mothership, between sectors 18 and 19, is a flight too (`?pas=ark`): `trench.ts` in `src/level`, `src/game` and `src/render`. What stands on the hive's open worlds (crashed ships, temples, rings and so on) is laid out in `src/level/land.ts` and drawn in `src/render/land.ts`. `?crow=1` starts just before the Storm Crow's entrance.

The Dune sea (sector 11, `src/level/dunes.ts`) is laid out by hand: the worm that hunts you across it is `src/game/worm.ts` (its body `wormShape.ts`, its drawing `src/render/worm.ts`). In development, `?sector=11&worm=far|swim|bore|leap|maw|end` starts just before each of its appearances (`bore`: its tunnel).

The Frozen moon (sector 12, `src/level/moon.ts`) is laid out by hand too: the Icebreaker is `src/game/ice.ts` (its shape `iceShape.ts`, its way in `iceFar.ts`), and the drawing `src/render/ice.ts`. In development, `?sector=12&ice=cross|end` starts just before the Icebreaker crosses, or its fight.

The Ice caves (sector 13, `src/level/caves.ts`) are laid out by hand too: the ice that falls, blocks your way and buries enemies is `src/game/caveIce.ts` (drawn in `src/render/caves.ts`), and the Whiteout is `src/game/whiteout.ts` (its shape `whiteoutShape.ts`; its fight's cavern `src/render/whiteout.ts`; its model `src/render/yeti.ts`). In development, `?sector=13&cave=first|two|fall|end` starts at the first cavern, the second, the cave-in, or its entrance.

The Hive city (sector 14, `src/level/hive.ts`) is laid out by hand as well: its towers, walls and iris doors are drawn in `src/render/hive.ts` (the doors are gates with `iris` set, `src/game/gate.ts`; its bridges fall like the moon's, `src/game/iceArch.ts`), the carrier with the key is `src/game/hiveCity.ts`, and the Hive Queen is `src/game/hiveQueen.ts` (her shape `hiveQueenShape.ts`; her model is `src/render/brood.ts`). In development, `?sector=14&hive=ribs|door|street|chase|door3|end` starts just before each part.

Orbit and the Ark Citadel (sectors 18 and 19) are laid out by hand in `src/level/orbit.ts`, not from the seed: the `space`, `bay`, `coil` and `works` landscapes are theirs. Their bosses, Nightfall and the Matriarch, are in `src/game/ark.ts` (shapes in `arkShape.ts`, models in `src/render/nightfall.ts` and `matriarch.ts`), the places they're fought and everything seen on the way in `src/render/ark.ts`, and the race out in `src/game/flee.ts`.

The scenes between worlds are `src/game/arriveFilm.ts`, drawn in `src/render/arriveFilm.ts`; `src/level/descend.ts` lowers the ground at the start of a sector you come down to. Dev link: `?sector=12&arrive=1` (11, 12, 14, 15 or 18).
