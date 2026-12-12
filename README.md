# Another Rail Shooter

A first-person rail shooter in glowing vector graphics. You pilot a giant mech along an auto-generated track through tunnels, grid halls, open ranges and mountain crevasses, blasting neon enemies and a boss at the end of every sector.

It's a single HTML file with no libraries or build step. Open `rail-shooter.html` in a browser to play.

## Controls

| Action | Keyboard | Mouse / touch |
|---|---|---|
| Aim | Arrow keys or WASD | Move the mouse, or tap where you want to hit |
| Fire | Space or J | Click or tap |
| Dodge left / right | Left Shift / Right Shift (hold to stay on that side) | Dodge button |
| Dodge the way you're steering | K | Dodge button |
| Nova bomb | B | Nova button |
| Pause | Esc or P | |

Where a tunnel forks, aim left or right as you approach to choose a path. The gold glow marks the bonus path.

## Features

- Procedural sectors that morph smoothly between landscape types, with tunnel forks.
- Four cannon Marks (Mk II 20 shots, Mk III 30, Mk IV 40), charged by shooting red crystals.
- Power-ups: spread, rapid, shield and nova bomb.
- A boss that retreats along the rail ahead of you at the end of every sector.

## Accessibility

- Fully playable by keyboard, with visible focus and real button names.
- Options for game speed (down to 55%), aim assist, auto-fire, reduced motion (on automatically if your system asks for less motion) and a "Bone white" colour scheme.
- Support for Windows high-contrast (forced colours) mode.
- Screen-reader announcements for sector changes, hits, ammo and game over.
- A page that still explains the game when JavaScript is off.

Tested by keyboard in Chrome. Screen readers, zoom and reflow, touch devices and other browsers haven't been verified yet.

## Art

`art/mech-art-brief.md` holds the prompts used to generate concept art for the mech, its weapons and power-ups.
