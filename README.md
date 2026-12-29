# Space Commander

[008 Phase A](prompts/008-fire.md) laser combat sandbox with [007 Phase A](prompts/007-players-and-ownership.md) local players and [006 Phase A](prompts/006-continuous-navigation-and-persistent-orders.md) superseding the timing and order rules in [mechanics 0.1.2](docs/game-mechanics-plan.md). Use Node 26 and npm (tested with 26.15 and 12.2).

```sh
npm ci
npm run dev
```

## Players and contacts

Open **Players** to pause and manage human players. Give each a distinct name and color. Closing the dialog restores the previous clock state. Right-click a free hex, select an owner and choose **Add ship**. Removing a player deletes their starting and live ships, groups and private channel, even after restart.

Each player sees their own S1 and other players’ ships as numbered contacts. Colors follow owners. Try `S1 f C1`, switch using the **Crew channel** selector or `Player Anna`, then move Anna’s S1. Both crews continue operating on one shared clock. With multiple players, `Player Anna Maria rename` changes the active player’s name to Anna Maria. See the [command reference](docs/commands.md) for matching, privacy and shortcuts.

Reload restores the active player and private channels. Restart keeps the roster, starting ships and contact numbers. New sandbox keeps the players and gives the active player one centered S1 with fresh numbering. Reset local storage returns to a single Captain. Existing single-player saves belong to Captain.

## Fire!

Place an asteroid to the east of S1 on the same row. Try `S1FiO1P60` and `S1FiO1P40` and resume with `E`. The two hits destroy a fresh asteroid. Restart restores it. Use `S1QW` to inspect shots and `S1Di` to return stored energy immediately.

Try `S1FFC1P30` with a second player. Your ship follows C1, turns its nose while moving and fires once when aligned. Free energy and stored charge appear below the hull, separated by a vertical bar. Only free energy absorbs hits. Follow continues until interrupted or the target is destroyed. See [lasers and the weapon queue](docs/commands.md#lasers-and-the-weapon-queue).

## Navigation

Open the printed URL. Send `S1 E 4` with Enter, then press Space in the empty field to pause or resume. Send `E` to resume from pause. Prefix or suffix an order with `!` to replace the current order and clear all previously queued orders for each addressed ship. A step already in flight finishes first. Orders entered afterward remain queued. Right-click a free hex to pause and add a ship or asteroid. Yellow chat messages start with a highlighted alert ID. Group orders identify the issuing commander and the ship that needs a reply. Type the alert ID or click its heading to highlight the sending ship. For a blocked order type the alert ID (for example `A1`), press Tab and enter `wait`, `stop` or `navigate`. Use `S1 resume` after Stop to continue queued orders.

Press ↑ for older commands or ↓ for newer ones. History wraps in both directions. Edit a recalled command or press Enter to send it. Escape restores the draft you were typing. While plotting a route, arrows still move the map cursor. The browser keeps the last 100 accepted commands across reloads (`commandHistoryLimit` in `configuration/presentation.json`, a positive integer). Reset local storage clears them.

Dotted underlines show available parameters as you type. Type `XO help` (or `xoh`) for the command guide with underlined shortcuts or `S1 help` for commands and replies available to that ship. After `XO help`, press Tab to cycle topics. Use `XO help group` (or `xohg`) for groups alone or `XO help move` for movement examples. Ask `S1 status` for the ship’s current hex, energy, activity and queue. After you press Enter, ship status marks move destinations, follow targets and patrol waypoints on the map in queue order. Solid lines show the current order. Dashed lines are projections that can change, especially after continuous orders. Press Escape or start typing another command to clear the map labels. Ask the First Officer (XO) for a summary of all live ships with `XO status` or simply `XO`.

Start an order with multiple ship IDs to highlight and command them once. `S1S2`, `S1 S2`, `S1,S2`, `S1-S2` and `Ship1S2` select the same ships. Repeated IDs count once. Use `S1S2 m NE 3` to move both ships, `S1S2 f S3` to follow S3 or `S1S2G2A` to add both to G2. Use an explicit `m` before a ship destination.

Create a group with `G1 add S2,S3`, `g1as2s3` or `g1as2-s3`. Append a name in the same command with `g1as2s3s4nGroupName` or `G1 add S2,S3,S4 name Blue Wing`. Repeat to add members. `G4 add all` adds every live ship in your fleet. Groups can overlap within a fleet and survive reloads until disbanded or the scenario restarts. Typing `G1` highlights its ships in gold until submission or clearing. Use `G list` (or `gl`) to ask the XO for every group and its live ships. Send `G1` to list members, `G1 status` for their reports or `G1 m E 2` to order them together. Start a command with `h`, as in `hs1m92` or `h xo status`, to show hex numbers until Enter or Escape. Submit `h` alone with Enter to toggle permanent hex numbers. Alt+H, Alt+X and the Hex IDs button toggle the same setting. The button lights up when enabled, and the setting survives reloads. Typing `G1 m` shows hex IDs just like `S1 m`. With `G1 m H92`, the first ship takes H92 and the others stop on free neighboring hexes. A ship that cannot reach a free neighbor raises an alert. Use `G1 n Blue Wing` to name a group (up to 20 characters). Address a named group with `G` followed by at least four characters of its name, ignoring case. With three characters, press Tab to complete the ID. For example, `gand` followed by Tab, `gGlorious` and `gArmy status` can address András Glorious Army. Exact names take priority over partial matches. Use Tab to choose between ambiguous matches. Numeric IDs and commands such as `g list` and `gl` take precedence. Type `G1 n` again to select the name for replacement, or use the arrow keys to edit it. `G1 d` disbands the group and leaves ship orders intact.

Separate commands with commas to submit them together, for example `s1m23, s2fs1, s3p12-14`. Tab completes the current command. Enter validates the whole line and submits it at one simulation time. While paused, append `, E` to resume on submission. Orders for one ship keep their queue order. A direction and distance alone after a comma continue the preceding plotted route.

With Move or Patrol, hex numbers can omit H. `s1m23` targets H23, while `s1 m ne 3` travels three hexes northeast. Use spaces, hyphens or no separator between distinct tokens, as in `s3mh12` and `s1ph12h13`. Use `S1 s` for status and `S1 m s` to move south. Type `m` to see cell numbers. Use `S1 m H12` to route automatically, `S1 f S2` or `S1 f O1` to maintain adjacency, and `S1 p H92` to patrol from the activation cell. With several waypoints the purple approach runs once. Patrols reverse the actual route. Navigate authorizes a detour to rejoin it. Stop holds the remaining queue.

At 1×, 1,000 simulation units take 900 ms. Existing playback milliseconds are reused. The old planning timer is ignored. In `configuration/match.json`, `recoveryReserve` is the integer recharge target (minimum 2, default 12) and `reportCooldown` is the positive delay before number reuse (default 2,000 simulation units). Follow and Patrol ask before spending the last point. Recharge resumes at the target, Remain holds the order and Cancel drops it.

Move to an entity with `S1 m S2` or `S1 m O1`. The order remembers its hex at submission. If still occupied by the target, the ship stops adjacent. If the target moved, the captain offers Follow, Move to its new location or Stop on arrival.

After `S1 p`, use arrows or the keypad to position a waypoint. Space pins it and Enter submits the route including the current waypoint. You can also type `S1 p H12-H14 H5`.

Type `S1` or `S1 M`, then plot a route with the arrow keys or keypad (7 northwest, 9 northeast, 1 southwest, 3 southeast). Backspace or the opposite direction retraces one step. Enter queues the displayed legs. A queued route starts at the planned endpoint. Use `! S1 M` to plot from the ship instead. The cursor rejects occupied, off-board and fatal steps. The number row still enters distances.

Tab expands a case-insensitive prefix or accepts the suggested distance. Tab cycles the displayed options and Shift+Tab reverses direction. The empty field offers Ship, Group and XO, plus Execute while paused. Space accepts a highlighted option. After accepting Ship, type either `12` or `S12` for Ship12. The footer tracks the last selected ship. Green text expands recognized shortcuts and gray text shows missing parameters. Escape clears the draft and route preview. With an empty field, Escape moves focus to Restart scenario.

The browser saves progress after accepted commands and completed orders, when ships raise reports or are lost, and when you pause, resume, change speed or edit the board. Reloading restores the last save, including ship positions, energy, queues, groups, pending alerts and playback state. Intermediate steps and ongoing patrols or follows can rewind to that save. Pause before closing to save the current position.

Restart clears progress and restores the starting layout. New sandbox keeps timing preferences. Reset local storage removes the sandbox layout, progress, hex number preference and command history. Starting energy and seed come from `configuration/match.json` when creating a layout. Run `npm run build` then `npm run browser` for the navigation checks.

---

**Archived battle documentation** · The following sections describe the previous build and its offline tools.

Use **Exit simulation** to return to setup during a battle. Open the printed URL and press **Enter** to start. Choose a fleet in setup or leave all fleets autonomous. Advanced settings include per-fleet opening doctrines, learning, surplus handling, energy and the safety limit.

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

Build emits a static `dist/` with relative asset paths. Serve over HTTP from any directory. The browser test serves the build at a temporary localhost subpath and writes screenshots under /tmp. Rebuild before testing changes. If audio is blocked, click the sound toggle to unlock it. If Chromium is missing, install the browser for the locked Playwright version with the command above.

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
| match.json | Board dimensions (150–200 cells), players 2–6, ships 1–10, energy 1–500, seed of 1–32 letters/digits/underscores/hyphens, 1–5000 ticks, tick length in ms |
| combat.json | Pierce or Refund, subtick timing, crew bonuses and alert thresholds. See [rules](docs/rules.md). |
| ai.json | Default fire policy and doctrine overrides, AI burst and volley limits, doctrine and tactic descriptions, preferred range, dwell, inactivity threshold, policy bonus, variation and adaptation |
| controls.json | Single-key bindings by scope, short aliases, recall timeout in ms |
| presentation.json | Watch and Command rates, display title, six fleet names and colors, particles and volume. groupColors lists blue shades as #RRGGBB values for navigation groups, starting at G1. Active groups use different hull shades, with additional blues generated when the palette runs out. Boolean developmentPlayback enables phase controls and fixtures. Boolean enemySchedule enables predicted incoming launches. historyTicks keeps 0–50 completed ticks (default 5). |
