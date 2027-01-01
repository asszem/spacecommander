# Vim Commander

Give fleets to human or AI commanders in the live sandbox. See [mechanics](docs/game-mechanics-plan.md#7-laser-combat-in-the-continuous-sandbox) and the [command guide](docs/commands.md). Use Node 26 and npm (tested with 26.15 and 12.2).

```sh
npm ci
npm run dev
```

## Watch a battle

Open **Game Setup**, choose **New Game**, place one ship per player and switch each brain to a robot. Select **Resume**. Click a name above chat to watch that commander type. Use **Alt+P** to reach the player buttons by keyboard. **Inspector** shows the current plan. Click the robot to take over, then click the brain to hand control back.

For a reproducible four-player match, run `npm run ai:simulate -- --seed 42 --save /tmp/four_sc-save.json`. Open the resulting file with **Load game** and resume. See [AI matches](docs/ai-matches.md) for settings, timing, batch results and limitations.

## GitHub Pages

In [Pages settings](https://github.com/asszem/vimcommander/settings/pages), set **Build and deployment → Source** to **GitHub Actions**. Each push to `master` runs the [deployment workflow](.github/workflows/pages.yml) with Node 26 and publishes only `dist/` to [Vim Commander](https://asszem.github.io/vimcommander/). Keep the relative Vite base so assets load under the repository path.

## Players and contacts

Open **Game Setup** at the right of the header for **Save game**, **Load game**, **Restart game** and **New Game**.

**Restart game** restores the starting layout and pauses at time zero. Select **START!** or press **Shift+Space** to start playing.

Enable **Allow Mouse** under **Game Setup → Command panel options** to keep the cursor visible over the board and skip the animated pointer and message. It defaults to off.

**New Game** opens an empty map with fresh numbering, keeping player settings and speed. **Game Setup** pauses the current game for live editing with no placement tool selected. Select a player or **Asteroids**, then left-click empty hexes to place objects or right-click any ship or asteroid to remove it. The cursor previews placement in the selected color. Drag any ship or asteroid onto a free hex to move it. Hover over a ship or use the arrow keys on the board to inspect its owner, type and live stats in the bottom bar. Setup hides hex numbers and restores your display preference on close. Edits apply immediately to both play and restart. Outside setup, right-click a free hex for quick placement.

**Generate Scenario** replaces the board and orders while keeping players, controls and speed. **Parameters** opens the fleet and asteroid settings in the same panel. Choose **Back to setup** to return to the player cards. The defaults are 8–24 asteroids (0–60 allowed) and mixed clustering.

In **Fleet composition**, enter a count under **All players** to fill P1–P4, or edit individual player counts. Hover over a colored header to see the player’s name. The shared field is blank while counts differ and returns when they match. Use zero to skip a type. Each player can have 0–15 ships in total. One ship anywhere on the board is enough to start. Starting energy (0–160) and laser capacity (1–40) apply to the entire type. Lasers start full and refill up to their individual limits. Battery capacity is 100 or the starting energy, whichever is higher. Select a ship icon above the player names, select a player and place ships on the map. Edit energy, laser capacity, hull (1–10000) and shield (0–10000) below the selected ship icon. The values apply to new placements and generated fleets. Existing ships keep their stats. Zero disables shields.

Set defaults in `configuration/match.json` under `scenario.types` with `name`, `count`, `energy`, `maxCharge`, `hull` and `shield`. VC7 codes also snapshot the effective Vector Combat preset. VC1–VC6 use uniform mobility. VC6 codes include hull and shield capacities. VC4 codes store shared counts. VC5 codes preserve individual counts in player order. VC3 replays the original Scout, Frigate, Destroyer and Cruiser lineup. VC1 and VC2 codes replay their original fleets with a 20-point laser limit. The editor uses current fleet defaults for those older codes.

**Clear board** empties the board while keeping player settings. **Copy seed** copies the selected scenario code to the clipboard. Click the generated seed or use **×** to empty just the field. Paste it into **Seed** and press **Enter** or **Load seed** to restore starting positions, counts and generator settings on the same board size. Names, colors and AI modes stay local. **Modified** means manual placements differ from the seed. Use **Save game** to share edits or progress. The green glow moves from **Generate Scenario** to **Resume** when you add a ship or generate a fleet. **Preserve last command** is below the cards.

The four player slots start enabled with distinct colors. **Resume** closes setup and starts play. **Escape** returns to chat and leaves the game paused. Press **Shift+Space** to resume.

Each player sees their own S1 and other players’ ships as numbered contacts. Scout, Fighter, Frigate and Destroyer each have a shared silhouette. The circle color identifies the player. In guinea pig mode, a thick ring shows the same color around the portrait. Try `S1NFC1`, switch using the player buttons or `Player Anna`, then move Anna’s S1. Both crews continue operating on one shared clock. With multiple players, `Player Anna Maria rename` changes the active player’s name to Anna Maria. See the [command reference](docs/commands.md) for matching, privacy and shortcuts.

Reload restores the active player and private channels. Restart keeps the roster, starting ships and contact numbers. New slots default to Human. Older rosters update Captain and numbered Player placeholders in their original slots once, unless a name conflicts. Custom names and colors stay intact.

## Save and load

**Save game** asks for a file name, appends `_sc-save.json` and downloads a JSON snapshot of the sandbox. The `metadata.savedAt` field records the save time in UTC. It includes the starting board, live ships and groups, pending orders, alerts, clock and speed, active player and channel, display preferences, and every player’s chat and command history. Keep the file private if the conversations are private.

**Load game** pauses play while you choose a file. Confirm to replace the current game and local autosave. The saved clock resumes only if it was running when saved. Cancel or choose another file if validation fails. Saves include AI typing progress and human drafts protected during handover. Finish other edits before saving.

Rules 16 saves include physical targeting, active tracking, committed shots and the effective balance settings. Previously supported saves resume under Vector Combat with uniform mobility. Existing step deadlines and committed launch bearings are preserved. Pending orders are rechecked and old cosmetic beams expire. Use the original build to reproduce earlier battle outcomes.

Rules 12 preserves disabled slots and retired ship and asteroid numbers. Version 11 saves remain readable, including extra player cards for older rosters above four.

Rules 11 adds hull, shield, component health, fractional work and allocation state. Older autosaves are copied under `space-commander.run.v1.pre-components` before conversion. Battery, stored laser and refill levels are capped at the new capacities. Pre-9 runs start with a full laser and automatic charging. Compatible version 10 stored shots keep their amounts. Incompatible pending charges, oversized shots, lethal approvals and low-energy decisions require the old version. Use the original file there, clear incompatible work, stop any unaffordable step and export again. For a backed-up autosave, restore its raw value to `space-commander.run.v1` with the matching original layout in the old version. The current game falls back to the authored layout if autosave migration fails. File imports leave the current game untouched on failure.

## Fire!

Hull damage progressively cracks and chips the colored marker behind the ship. The ship icon stays intact. Shield-only hits leave them intact. Destroyed ships scatter debris that remains on the map across saves. Debris does not block movement or fire.

Place Anna’s S1 east of Bram’s S1. From Bram’s seat, `S1FFC1` follows Anna and fires once. Check `S1WQ` as the laser refills and try `S1WFC1FE` to target the engines. Press **Shift+Enter** to submit and clear. The left gauge shows hull and the right gauge shows shield. The numbers below the ship show free energy and stored laser charge. `S1S` reports the effects of damage. See [lasers and the weapon queue](docs/commands.md#lasers-and-the-weapon-queue).

## Command Panel

Type `S1` to inspect Status, Navigation, Weapons, Management and Help. Follow and Fire appears when a target is available. Use Tab or Shift+Tab to cycle and Space to accept. Enter submits a complete order. Shift+Space pauses or resumes. A white border marks a paused simulation.

Try `S1NTE3` or use the keypad after `S1N`. Charge while traveling with `S1WC10`, inspect `S1NQ` and `S1WQ`, then fire stored energy east with `S1WFE`. Use `G1MAA` to form a group and `G1NTW2` to travel west. See the [command reference](docs/commands.md) for plotting, alerts, queue controls and migration from 008.

## Operate the battle

**Manual** waits for **Execute tick**. Choose 0–10 seconds in Command Phase for automatic decisions. Execution Phase controls the duration of a complete tick independently, from 0.5 to 30 seconds. The initial setting is 10 seconds. New commands during execution wait for the following tick. Pause and use Next batch to inspect a timestamp.

Click a linked ship to select its formation and click a member again to inspect that ship. Split formations clear selection. Fleet Telemetry selects all living members. The console tabs use **O** Overview, **T** Timeline, **I** Orders, **Y** Strategy and **V** Analysis. Use the arrow keys on a focused tab. Timeline opens when you pause with one ship selected. Its tick picker only changes the report. On narrow screens use Intel and Back to map.

See [Phase A manual checks](docs/phase-a.md) for staged exchanges, expected timing and screenshots.


- **1–6** inspects a fleet. **C** assumes command and **F** selects that whole fleet. Click a ship or roster button, Shift-click to toggle, use **J K** to cycle and **G** to select a linked group. Shift+digit stores a selection and Q then digit recalls it.
- **A P S D** choose Focus Fire, Phalanx, Skirmish or Preserve for a fleet. With ships selected these choose Line Hunter, Battery, Finisher or Withdraw. **L H** choose Lifeline or Recharge. **R** clears the selected overrides.
- **Space** pauses or resumes. **Shift+Space** starts timed execution from planning or finishes execution immediately. **.** advances one tick and pauses. Timeline ms labels count logical subticks. **− +** adjust saved profile speeds.
- **/** or Enter opens the console. Tab completes, arrows navigate suggestions or history, Enter submits, Esc dismisses suggestions and then exits typing. **?** opens the rules and command list. Leave focused controls with Tab or Esc if they consume gameplay keys.

Select your ship and open **Orders → Navigation & weapons** or type `A1, move three hexes northeast`, `charge 120`, `fire NE 4`, `discharge NE` or `recharge energy`. Use `cancel movement` or `cancel charging` at the next Command Phase. Select a fleet to set a fire policy, or select ships to override it. Click a charge warning to inspect its lanes and use `concentrate fire on that one`. During the locked Execution Phase, pause and use **Next batch** with **Event timeline** to inspect one timestamp.

### Watch, command and practice

With development playback off or during practice, Watch starts at 1.25×. Taking command switches to 0.5×. The slider, speed command and shortcuts adjust the active profile for this session. Spectate restores Watch. Help mode freezes playback while you explore. Escape leaves it. Field Manual opens the reference.

Drag a rectangle to select allies or paint over hulls with the right button. Shift adds to a box and Shift+right-click removes one ship. Gold collects at a charging emitter. Green pulses flow inward during recharge. Solid fleet-colored beams attack and segmented beams heal. White circles show selection.

Press **N** for the next available tutorial action or to advance one tick. Choose Practice and step through Read your ship. In Change its mind select A1 with K and press A then period. Retry, press K then H and period. Compare the decisions and energy totals from the same TRAIN position. Preferences bias real decisions. Complete five lessons to unlock a sandbox with editable starting positions. Lesson progress is saved locally when available.

See [pacing measurements](docs/pacing.md). Replay seed discards orders, Exact replay repeats them read-only and New battle changes the seed.

## Development

```sh
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium
npm run browser
npm run browser -- --watch
npm run preview
```

Build emits a static `dist/` with relative asset paths. Serve over HTTP from any directory. The browser test serves the build at a temporary localhost subpath and writes screenshots under /tmp. Rebuild before testing changes. The speaker controls effects and the musical note controls battle music. Both start muted and remember their settings locally. After reload, click or press a key to unlock audio. Battle music ramps from 120 to 170 BPM with shots, hits and losses. Pause freezes the score. Kavics swaps laser effects for synthesized guinea pig squeaks. After `npm run build`, open `dist/sound-test.html` directly or use [Sound test](sound-test.html) on the dev server to audition effects over the score. Move the intensity slider to start music and change the target. Layers enter on bar boundaries. Ship sounds follow the smallest-to-largest order in `match.scenario.types`. Untyped ships use the first profile. Adjust the master gain with `volume` in `configuration/presentation.json`. If Chromium is missing, install the browser for the locked Playwright version with the command above.

```sh
npm run simulate -- ORION-42
npm run simulate -- ORION-42 demo
npm run simulate -- ORION-42 adaptive
npm run pace
npm run simulate -- matrix 100
npm run compare -- 25
```

Single runs emit JSON with initial profiles, settings, orders and a final state digest. Matrix and comparison reports include a complete example. See [rules and decisions](docs/rules.md) and [experiment notes](docs/experiments.md).

### Configuration

Edit JSON in `configuration/` and rebuild. Startup and tests use `src/config.ts`. Metadata in `$comments` has no gameplay effect.

| File | Settings |
| --- | --- |
| balance/*.json | Live targeting range, travel and turn speed, and body diameter. Select `differentiated` or `uniform` with `match.json` → `balance`. See [Vector Combat](docs/game-mechanics-plan.md#vector-combat--rules-16). |
| ships.json | Sandbox hull, battery, laser and shield capacities, production, transfer rates, step cost and damage ratios. See [units and limits](docs/game-mechanics-plan.md#7-laser-combat-in-the-continuous-sandbox). |
| match.json | Board dimensions (150–200 cells), players 2–6, ships 1–10, energy 1–500, seed of 1–32 letters/digits/underscores/hyphens, 1–5000 ticks, tick length in ms |
| combat.json | Pierce or Refund, subtick timing, crew bonuses and alert thresholds. See [rules](docs/rules.md). |
| ai.json | Default fire policy and doctrine overrides, AI burst and volley limits, doctrine and tactic descriptions, preferred range, dwell, inactivity threshold, policy bonus, variation and adaptation |
| controls.json | Single-key bindings by scope, short aliases, recall timeout in ms |
| presentation.json | gameSpeeds sets four increasing speed multipliers including 1 (default 0.5×, 1×, 1.5× and 3×). Older saves keep their recorded speed until you select a new one. playerNames sets four distinct default slot names (Bram, Ozzel, Piett and Pickard). colors supplies eight distinct #RRGGBB swatches. During play the grid hides the cursor and keeps the circular hover marker. On entry a decorative pointer flies to the command field unless reduced motion is enabled. mouseFlightMs controls the duration (positive whole milliseconds). mouseCooldownMs sets the minimum interval (nonnegative whole milliseconds). mouseMessages supplies one or more nonblank quips. On reload, pause or restart, favoriteTaglineChance (0–1) sets the probability of drawing from the first favoriteTaglineCount entries in taglines. Leave at least one entry in each group. Lines must be distinct and nonblank. Immediate repeats are excluded. The hexNumbers object controls fontSize and matchFontSize (8–32 whole pixels at base scale), color, matchColor and glowColor (#RRGGBB). On ships and asteroids, occupiedColor and occupiedMatchColor override the regular and matching outlines. Watch and Command rates, display title, six original fleet names, particles and volume. groupColors lists blue shades as #RRGGBB values for navigation groups, starting at G1. Active groups use different hull shades, with additional blues generated when the palette runs out. Boolean developmentPlayback enables phase controls and fixtures. Boolean enemySchedule enables predicted incoming launches. historyTicks keeps 0–50 completed ticks (default 5). |
