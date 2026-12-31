# 011 · Vim Commander — Game Setup

Build a simple map editor for the active human-controlled game after 010. Read the applicable AGENTS.md files, prompts 007 and 010, docs/commands.md and the current roster, map input, simulation, chat and persistence code. Run the game, inspect the active paths and briefly state your approach before implementing. Preserve unrelated work. Leave Git writes and deployment to me.

**The experience to test** — I choose **New Game** and see an empty map with setup cards on the right. I select a player, place three ships, switch to another player and place two opponents. I add an asteroid between the fleets and right-click to remove a misplaced one. I close setup. My XO tells me the game is paused and how to resume. Later I reopen **Game Setup** to change the live battle without starting over.

## 1. Two ways into the same editor

- Rename **New sandbox** to **New Game** and **Players** to **Game Setup** in the top menu.
- **New Game** starts a fresh, paused game and opens setup immediately. Clear ships, asteroids and previous game progress. Do not spawn a centered S1. Keep the existing player settings, enabled slots, active player and speed. Start fresh numbering. Allow an empty map to be closed, saved, loaded and restarted.
- **Game Setup** pauses at a safe simulation boundary and edits the current live board. Show ships where they are now. Preserve the tick, damage, energy, orders, groups and private crew state for unaffected ships and players.
- Replace the right-hand chat and command panel in place while editing. Keep the map visible and interactive. Replace the old Players dialog. Avoid a separate page, wizard or modal covering the map.
- Freeze simulation time throughout setup, including movement, combat, charging and timers. Block resume, stepping and gameplay shortcuts while editing. Never catch up elapsed setup time.

## 2. Four player cards and one asteroid card

Show four stable player slots in the normal editor. Each card has an enable switch, editable name and color, live ship count and a clear selection control. Reuse existing name and color validation. Give unused slots sensible defaults. Make the selected card obvious without relying on color alone. Editing a field or switch must not accidentally select a placement tool.

- Keep at least one player enabled. Disable the last enabled player's switch and explain why. An enabled player may have zero ships.
- Initially select the active player's card. Selecting another card changes only the placement owner. Keep the current crew perspective and private channel.
- Disabling a player removes all their live and starting ships permanently. If ships or private progress would be lost, confirm with the player's name, affected counts and consequences. Cancellation leaves everything intact. Reuse existing removal cleanup for orders, contacts, groups and private state. Keep the slot's name and color. Re-enabling starts with no ships and never revives old orders.
- If the active player is disabled, switch to the next enabled player in slot order, wrapping as needed. If the selected placement owner is disabled, select the active player. Exclude disabled players from placement, crew switching and command suggestions.
- Add one **Asteroids** card with the same selection treatment and a live count. Asteroids are neutral. They need no player settings.

## 3. Edit directly on the map

Show a short hint beside the cards, such as **Left-click to place · Right-click to remove**. Keep the selected tool active for repeated edits.

| Selected card | Left-click an empty hex | Right-click an occupied hex |
| --- | --- | --- |
| Enabled player | Place one fully initialized ship for this player. | Remove only this player's ship at that hex. |
| Asteroids | Place one neutral asteroid. | Remove only the asteroid at that hex. |

Never overwrite an occupant. Ignore off-board clicks and removal on empty cells. Explain mismatched targets or reserved starting cells briefly in the panel. Update the board and counts immediately. Do not trigger combat rewards, explosions or casualty reports for editor deletions.

During setup, suppress the browser context menu on the map, the old placement menu, command insertion, targeting previews and the mouse rejection animation. Restore ordinary gameplay interactions on close. Keep keyboard navigation and visible focus throughout. Provide keyboard equivalents for selecting a hex, placing and removing, with a visible hint. Keep text editing shortcuts local to the fields.

## 4. Close and stay paused

Apply valid edits immediately. Provide a visible **Close** button and support Escape when no nested control is handling it. Show validation errors inline. Restore the normal right panel and command focus on close. Preserve the current crew's draft when it is still valid.

**Always remain paused**, even if the game was running before setup. Send exactly one closing message from the active crew's **First Officer (XO)** in the regular chat, including when nothing changed. Use the existing sender and highlighting conventions.

> The game is **paused**. Select **Resume** or press **Shift+Space** to continue.

Make the message visible without requiring a simulation tick. Avoid duplicate generic pause notices. Resume only on an explicit player action.

## 5. Preserve scenario and save integrity

Apply additions and removals to both live state and the restart layout, following existing placement rules. Removing a moved ship removes its original starting entry by stable identity. Leave other starting positions unchanged. Restart must not resurrect deleted objects. Keep surviving ship, contact and asteroid numbers stable. Never redirect a queued action to a newly placed object that inherited an old identifier. Clean up affected targets and refresh predictions.

Persist slot settings, ownership and edits across reload and game-file round trips. Preserve older saves. For legacy games with more than four players, retain existing extra players in accessible overflow cards until removed. Do not silently truncate the roster or allow new overflow slots. Follow project versioning and validation rules for schema changes.

Keep simulation mutations deterministic and DOM-free. Keep tool selection, focus and presentation in the UI. Reuse existing game mechanics and player controls where possible. Leave AI, ship customization and unrelated command behavior alone.

## 6. Acceptance and verification

- Test an empty New Game, repeated placement, mixed ownership, invalid clicks, asteroid removal, stable numbering and a restart after deleting a moved ship.
- Exercise all four slots, invalid names and colors, last-player protection, cancellation, disabling the active player and re-enabling an empty slot. Check private crew isolation and old saves.
- Open setup during movement and combat and while already paused. Verify frozen time, preserved unaffected orders, no mouse rejection, keyboard editing, both close paths, one correct XO message and explicit resume without a time jump.
- Verify reload, save/load and restart. Inspect the panel at desktop and narrower supported sizes. Keep all cards and Close reachable.
- Update README.md and affected controls in docs/commands.md. Add focused automated and browser regression coverage. Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` and `npm run browser` on the build.

Leave the game running for manual testing. Return the verified local URL, checks, limitations and a short two-player playtest.
