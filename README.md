# Vector Run

A first-person rail shooter in glowing vector graphics. You pilot a giant mech along an auto-generated track through tunnels, grid halls, open ranges and mountain crevasses, blasting neon enemies and a boss at the end of every sector.

Written in TypeScript with no game libraries. Vite builds it into one self-contained page.

## Running it

You need Node.js 20 or newer.

```sh
npm install
npm run dev        # play at http://localhost:5173 with live reload
npm run build      # type-check, then write dist/: play.html (the game), bestiary.html, index.html (landing page)
npm run typecheck  # strict TypeScript check only
npm run format     # Prettier
```

## Code layout

| Folder | What's in it |
|---|---|
| `index.html` | The landing page (front page); its script and styles are in `src/site/` |
| `play.html` | The game page, served at /play: the game screen, HUD, menus, how-to-play and options |
| `src/main.ts` | Entry point and frame loop |
| `src/config.ts`, `src/types.ts` | Constants, palettes and shared types |
| `src/state.ts`, `src/settings.ts` | The run in progress, input state, options, best score and sector colour themes |
| `src/level/` | Seeded random numbers, the track curve and forks, and the sector generator |
| `src/game/` | Per-frame update, combat, bosses, and runs and checkpoints |
| `src/render/` | Camera, landscape, enemies, bosses, mech cannons, effects and the frame renderer |
| `src/audio/` | Synthesised sound effects and the glory-metal soundtrack |
| `src/ui/` | Menus, HUD and the options form |
| `src/input.ts` | Keyboard, mouse and touch |

## Controls

| Action | Keyboard | Mouse / touch |
|---|---|---|
| Aim | Arrow keys or WASD | Move the mouse, or tap where you want to hit |
| Fire | Space or J | Click or tap |
| Dodge left / right | Left Shift / Right Shift (hold to stay on that side) | Dodge button |
| Dodge the way you're steering | K | Dodge button |
| Barrel roll left / right | Z / X | Roll ⟲ / Roll ⟳ buttons |
| Barrel roll the way you're steering | R | |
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
- Decoy flares: when four or more shots are closing in, the mech fires a salvo on its own (3 a sector) and the incoming fire chases the flares instead of you.
- Care packages: before heavy fighting, a first-aid kit (white with a red cross: +2 shield) or an ammo crate (Mk I becomes Mk II, otherwise 1.5 loads) parachutes in, or in a tunnel rises out of a floor hatch on a scissor lift. Shoot it open to collect it; miss it and it goes past.
- A deflector shield you switch on and off to ride out heavy fire; it drains while on and recharges while off.
- Special weapons collected along the track: seeker missiles, swarm missiles, a laser cannon and a nuke.
- Power-ups: spread, rapid, shield and nova bomb. Novas also recharge, one every 25 seconds up to 3.
- Four bosses (Bastion, Maw, Widow and Reaper) that retreat along the rail ahead of you. They return as Prime and Omega versions in later sectors.
- Checkpoint gates in every sector, including one just before the boss. If you die, you can retry from the last gate.
- An original retro glory-metal soundtrack, generated live with Web Audio: galloping guitars and twin harmony leads, an anthem for each sector colour, and a faster, darker riff with double kick for bosses.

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

MIT. See [LICENSE](LICENSE).

The exception is the controller picture in `public/controls/`, which is Meta's controller line art. It's used under Meta's own terms, to show the VR controls (see `public/controls/NOTICE.txt`), and the MIT license doesn't cover it.
