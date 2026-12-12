# Another Rail Shooter: mech and weapon art brief

Prompts to paste into Gemini. Use the **style block** at the start of every prompt so all the art matches.

## Style block (paste first, every time)

> Neon vector art for a first-person sci-fi rail shooter. A modern take on a 1990s red-monochrome stereoscopic headset game, upgraded to full colour. Everything is built from glowing wireframe lines and thin bright edges with soft bloom, like light tubes or a vector arcade monitor. The main structure glows crimson red (#ff2e2e) with dimmer red for distant or shadowed edges, and accents in a single weapon colour. Pure black background (#000000) with no gradient, no stars, no floor. No text, no UI, no watermark, no logos. Crisp clean lines, slight chromatic glow, high contrast, 16:9.

**Why pure black:** the game adds art onto the screen with additive blending, so black disappears and only the glow shows. Without that you'd need transparent PNGs, and Gemini usually won't make them.

## 1. The hero: first-person giant mech cockpit (base look)

> [style block] First-person view from inside the cockpit of a giant combat mech, looking forward. Two massive mechanical forearms enter the frame from the bottom-left and bottom-right corners and angle inward toward the centre, each ending in a heavy twin-barrel plasma cannon. The arms show layered armour plates, hydraulic pistons, cable bundles and vents, all drawn as glowing red wireframe with dim inner edges. The cockpit canopy frame shows as thin angular struts at the very edges of the image, with faint corner brackets. The middle 60% of the image is empty black, where the action happens. The muzzles glow hot white-red. Heavy, industrial, about 20 metres tall in scale.

Variants to ask for once you like the base:
- **Firing frame:** the same view with the left cannon recoiled back about 10% and a bright white-hot muzzle flash.
- **Damaged:** the same view with cracked canopy struts, sparking cables and a flickering warning glow on one arm.
- **Full body (for the menu and box art):** a three-quarter view of the whole mech standing in a wireframe tunnel. Broad shoulders, a small armoured head with a single horizontal visor slit, digitigrade legs, and a backpack reactor that glows through vents.

## 2. Power-up weapons (each one swaps the forearm guns)

Each weapon gets its own colour so you can tell what's equipped at a glance, even in peripheral vision. Prompt pattern: *[style block] Same first-person mech cockpit view, but both forearms now carry* + the description.

| Weapon | Accent colour | What the arms look like | What it does in the game |
|---|---|---|---|
| **Twin plasma** (default) | crimson #ff2e2e | Twin stubby barrels with ring coils | Fast bolts, cannons alternate |
| **Furnace** (flamethrower) | orange #ff7a1a | Wide flared nozzles, fuel tanks on the forearms, pilot-light flames, heat-shimmer fins | Short-range cone of fire that burns enemies over time |
| **Cryo lance** (ice beam) | ice blue #7fe8ff | Long crystalline emitters with frost on the plates and coolant tubes | Steady beam that slows enemies, then freezes them; frozen ones shatter into shards |
| **Hydra** (spread) | gold #ffd23d | Three-barrel fan launchers on each arm | Every shot hits three targets |
| **Thresher** (rapid) | lime #b6ff3d | Six-barrel rotary gatlings with ammo belts and spinning glow | Double fire rate |
| **Arc coil** (lightning) | electric violet #b48cff | Tesla prongs and copper coils, sparks arcing between the fingers | Lightning that jumps across up to four enemies |
| **Rail lance** (railgun) | white #ffffff | A single huge rail barrel spanning both arms, with magnetic rings | Hold to charge; the shot pierces every enemy in a line |
| **Swarm pods** (homing missiles) | magenta #ff52ea | Forearm missile pods with hexagonal hatches open | Hold fire and sweep to mark up to eight targets, then release to launch |
| **Singularity** (gravity) | deep purple core, white rim | A spherical projector cradled between the hands, with a dark core and a bent-light ring | Fires a slow black-hole orb that drags enemies and shots inward |
| **Aegis** (deflector) | teal #2ee8d0 | One arm becomes a hex-grid energy shield | Blocks incoming shots and reflects them back at enemies |
| **Heat blade** (close range) | hot pink-white | Arm-mounted plasma blades folded along the forearms | Cuts imps that get close; good against chargers |

**Nova bomb** isn't a gun: the mech's **chest reactor** opens. Prompt: *Same cockpit view, the bottom edge of the frame shows the mech's chest plates opening, with a blinding gold-white reactor core firing a spherical shockwave outward.*

## 3. Pickup icons (the hexes you shoot to collect)

> [style block] A single glowing hexagonal pickup token floating in black space, gold outline, with a simple line icon in the centre for [flame / snowflake / triple fan / rotary barrel / lightning bolt / long rail / missile / black hole / shield / blade]. Centred, symmetrical, made of thin neon lines only.

## 4. More scenarios worth considering

- **Overheat:** sustained fire glows the barrels from red to white. Overheating locks the guns for 2 seconds, which gives you a reason not to hold fire all the time.
- **Weapon combos:** if you grab two power-ups close together they fuse, for example Furnace + Arc coil makes plasma storm, and Cryo + Rail makes an ice spear that shatters in a line.
- **Boss guns:** at the end of a sector, a giant enemy mech mirrors one of your weapons. Beating it unlocks that weapon as a permanent alternative to the default.
- **Mech upgrades between sectors:** pick one of three: armour plate (+1 shield cell), coolant (slower overheat), or targeting (bigger lock zone).
- **Cockpit damage states:** at low shield the canopy cracks, the HUD flickers and the arms spark. This is storytelling only, with no gameplay effect.
