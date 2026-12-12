# Vector Run

A first-person rail shooter in glowing vector graphics. You pilot a giant mech along an auto-generated track through tunnels, grid halls, open ranges and mountain crevasses, blasting neon enemies and a boss at the end of every sector.

It's a single HTML file with no libraries or build step. Open `index.html` in a browser to play.

## Controls

| Action | Keyboard | Mouse / touch |
|---|---|---|
| Aim | Arrow keys or WASD | Move the mouse, or tap where you want to hit |
| Fire | Space or J | Click or tap |
| Dodge left / right | Left Shift / Right Shift (hold to stay on that side) | Dodge button |
| Dodge the way you're steering | K | Dodge button |
| Nova bomb | B | Nova button |
| Music on/off | M | Options menu |
| Pause | Esc or P | |

Where a tunnel forks, aim left or right as you approach to choose a path. The gold glow marks the bonus path.

## Features

- Procedural sectors that morph smoothly between tunnels, grid halls, open ranges and mountain crevasses, with tunnel forks that let you pick a path (one has a bonus).
- Each sector has its own colour theme: Crimson, Cobalt, Amber, then Silver.
- Four cannon Marks (Mk II 20 shots, Mk III 30, Mk IV 40), charged by shooting crystals.
- Power-ups: spread, rapid, shield and nova bomb.
- Four bosses (Bastion, Maw, Widow and Reaper) that retreat along the rail ahead of you. They return as Prime and Omega versions in later sectors.
- Checkpoint gates in every sector, including one just before the boss. If you die, you can retry from the last gate.
- An original metal soundtrack, generated live with Web Audio: a riff for each sector colour and a blast-beat riff for bosses.

## Accessibility

- Fully playable by keyboard, with visible focus and real button names.
- Separate on/off switches for sound effects and music, with a music volume slider.
- Options for game speed (down to 55%), aim assist, auto-fire, reduced motion (on automatically if your system asks for less motion) and a "Bone white" colour scheme.
- Support for Windows high-contrast (forced colours) mode.
- Screen-reader announcements for sector changes, hits, ammo and game over.
- A page that still explains the game when JavaScript is off.

Tested by keyboard in Chrome. Screen readers, zoom and reflow, touch devices and other browsers haven't been verified yet.

## Art

`art/mech-art-brief.md` holds the prompts used to generate concept art for the mech, its weapons and power-ups.
