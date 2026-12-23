# Calligraphy Stroboscope

A small, browser-based Canvas game set inside a parchment calligraphy studio.

## Run locally

Open `index.html` in a modern browser. No build step or external dependencies are required.

Level 1 is a controlled, hazard-free tutorial. It reveals one spinning gear at a time, teaches shutter alignment, then asks you to board each frozen gear through its safe gap.

Level 2 is a split-lane challenge with two visible spinning gears, narrower flash windows, and cycling ink spills that sweep across the platforms. Freeze the left gear in High friction and the right gear in Zero friction, then board both green gaps while avoiding the active spills.

## Controls

- **Move:** Left/Right Arrow or A/D
- **Jump:** Space, Up Arrow, or W while not aiming
- **Friction:** Press E or select the friction indicator to switch modes
- **Restart:** Press R at any time during a level to restart immediately
- **Level 2 friction challenge:** Freeze Gear 01 in High friction and Gear 02 in Zero friction
- **Aim:** Press F or select **Aim shutter**, then move the cursor over the active gear; use 1–2 to select a gear and Left/Right to fine-tune
- **Flash:** Click the aimed gear or press Space; the shutter must point at it while its green gap faces the shutter
- **Touch:** Drag across a gear to aim, then tap **Flash**
- **Movement with a mouse:** Hold and drag to steer; click above the character to jump

Correct flashes freeze the active gear at its safe boarding gap, tracked by the **GEARS X/Y FROZEN** badge in the HUD. In Level 1, land on each green-marked surface to reveal the next gear. In Level 2, both gears are visible at once; freeze them in their required friction modes, avoid the cycling ink spills, and land on both safe gaps. Misses explain whether the aim, timing, or friction was wrong. Touching an active ink spill triggers the lose screen (**Try again** or press **R**). Completing Level 1 unlocks **Next level** to advance to Level 2, or **Play again** to replay.

High friction gives the player responsive footing and slows the gears and shutters. Zero friction lets the player coast and speeds up the machinery.
