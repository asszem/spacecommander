# 007 · Space Commander — Players, ownership and contacts

Implement local human players in the existing M1 navigation sandbox. Start with the working application after 006, including subsequent changes to groups, commands, alerts and persistence. Run it, inspect the active paths, briefly state your approach and proceed through Phase A. Leave the game running for manual testing and stop.

**The experience to test:** I command András's S1 to follow Anna's ship with `S1 f C1`. I type `Player Anna`. Now the ship being followed is my S1 and the pursuing ship is C1. I can send my ship east, switch back and watch my original order continue. Each crew speaks only to its own player. I can recognize the owner of every ship by color from either seat.

Read the applicable AGENTS.md files, docs/game-mechanics-plan.md, prompts 005 and 006, docs/commands.md and the actual code. This milestone supersedes the single-player assumption, proposed player prefixes and individual ship colors where they conflict with the rules below. Preserve unrelated work and leave Git writes and deployment to me. Work on the active sandbox only. All players are human. Keep one shared map and simulation clock. No networking, accounts, AI, Hybrid control, teams, combat, diplomacy, fog of war or ownership transfers.

# Phase A — Playable implementation and functional verification

## 1. Players and command authority

Support any number of players with zero or more ships each, subject to available board space. Avoid fixed player slots, fleet sizes and palette limits. Start with one default player owning the existing starting ship. Keep at least one player and exactly one active player. Losing the last ship leaves that player available for selection and placement.

- Give players and objects stable internal identities independent of names, colors, list positions and visible numbers. Each ship and group has one owner. Use the same ownership convention for future owned objects. Asteroids remain neutral.
- Bind each submitted command to its issuing player. Validate ownership in the command and simulation logic, including paths that bypass suggestions. Only the owner can command, rename, group, inspect private status or answer alerts for an object. Preserve the existing shared sandbox editing controls.
- Resolve ship and group names within the issuing player's fleet. Each player may have a G1 and a group called Blue Wing. Overlapping groups remain legal within a fleet. Scope `G1 add all`, `G list`, `XO`, multi-ship selection and all equivalent shortcuts to that player. Reject a mixed or unauthorized command line before applying any part of it.
- Continue all players' movements, queues, group operations, recovery and alerts on the same deterministic timeline. Switching players never reissues, cancels or redirects an order. Keep the existing collision and occupancy rules across all owners. Changing the view, name or color must not affect movement or tie-breaks.

## 2. Ships and Contacts

Give each player an independent ship sequence S1, S2, … and a separate **Contact** registry C1, C2, … for all other players' ships. The entire board is visible. A contact is another player's actual ship seen from this player's perspective. Never duplicate a simulated ship. Use one contact sequence per observer across all foreign owners.

| Physical ship in placement order | András sees | Anna sees | Bea sees |
| --- | --- | --- | --- |
| András's first ship | S1 | C1 | C1 |
| Anna's first ship | C1 | S1 | C2 |
| Bea's first ship | C2 | C2 | S1 |
| András's second ship | S2 | C3 | C3 |

Assign contacts deterministically when players or ships are added, including existing ships for a new observer. Keep the mappings stable across switches, movement, rename, recoloring, losses, reload and scenario restart. Never close gaps or reuse a retired number for another ship in the same scenario. Preserve historical references. A new ship always gets its owner's next S number regardless of contact count.

Resolve visible references in the issuer's registry at submission. Store immutable internal target references in orders, events, reports and saved bindings. Render references in the recipient's perspective, including delayed messages while another player is active. Never expose internal IDs or another player's private S number as the contact's label.

- Accept Contacts wherever Move or Follow accepts a ship target, including group orders, compact forms, previews, autocomplete and applicable alert replies. Exercise `S1 f C1`, `S2 m C1`, `G1 f C2` and `S1FC12`. Preserve the distinction between Move to the recorded hex and Follow a moving target.
- Offer live contacts in target positions only. Reject `C1 m E`, `C1 status`, `G1 add C1` and equivalent indirect attempts. Explain that a contact belongs to another player. Never expose its private queue, route, crew reports or energy through selection, hints or overlays.
- If a target disappears, invalidate stale actions and apply the existing missing-target behavior safely. Tell the affected owner which contact was lost. Never silently follow a replacement.

## 3. Players menu and placement

Add **Players** to the top menu. Opening it pauses at a safe simulation boundary and freezes motion, energy and timers. Show all players, their colors, names, live ship counts and the active player. Provide Add, Edit and Remove. Make the dialog usable by keyboard, restore focus on close and restore the prior running or paused state without catching up elapsed wall time.

- Let me choose a name and color. Suggest an unused color. Require distinct colors and nonempty names unique after trimming and case-insensitive comparison. Preserve spelling, accents and internal spaces. Explain validation errors before applying changes. Renaming and recoloring preserve identity, ships, contacts, groups, orders and messages.
- Confirm removal with the player's name, the consequences and affected counts. Cancel changes nothing. Remove the player, their live and starting ships, groups, orders, scheduled actions, alerts and private channel state. Clean up other players' references safely, including pending and queued orders. Restart must never resurrect a removed player or their ships. If the active player is removed, select the next remaining player in list order, wrapping as needed. Prevent removal of the last player.
- Right-click a free hex to choose **Add ship** and its owner from the current roster, showing names and colors. Default to the active player. Keep single-player placement quick and preserve asteroid placement, pause behavior and starting-cell conflict checks. Adding a ship for someone else keeps the current perspective. Update the starting layout, live board and all registries together.

## 4. Owner colors and private Crew channels

Use the owner's chosen color for the ship on the map and for **every** displayed player name, ship ID, contact ID, group ID, group name and other owned object ID. A blue ship stays blue whether labeled S1 or C3. Apply this across map labels, menus, channel text, command previews and suggestions, details, status, alerts, history and help examples that refer to live objects. Keep identifiers readable against contrasting backgrounds. Preserve the existing conversational style and emphasis. Show selection, warnings and alert severity with separate cues that preserve ownership color. Keep S and C prefixes legible without relying on color.

Show the active player's colored name in the **Crew channel** header as a clickable, keyboard-accessible selector. List players with their colors and unread alert counts. Keep other crews' message content private. Switching is immediate and preserves the current clock state and speed.

- Route reports, acknowledgements and actionable alerts to the correct player even while inactive. Retain incoming messages for their return. Opening a channel may mark alerts read but never resolves them. Keep unresolved alerts actionable.
- Give each player their own transcript, command history, alert references and reply bindings. Two crews may both have an A1. Validate the recipient and immutable report binding on every reply. A stale click, recycled number or previously attached reply must never answer another crew's alert.
- On switch, refresh map labels, selection, footer, channel, suggestions, history, status and route overlays together. Clear transient input, plotted routes and pending reply attachments so nothing carries into another player's command field. Return focus to command entry. Use the same switch logic for the selector and chat.

## 5. Player commands

When multiple players are available, offer **Player** at the root of the Command Panel. Support exactly these two forms in this milestone.

| Input | Effect |
| --- | --- |
| `Player Anna` | Switch to the existing player Anna, exactly as with the Crew selector. |
| `Player Anna Maria rename` | Change the **active player's** name to Anna Maria. Stay with that player. |

For a switch, match the roster case-insensitively, including full multiword names. Prefer exact matches. Offer matching colored names as I type and support Tab and Shift+Tab. Accept a unique prefix. For ambiguous or unknown names, explain the problem and leave the active player unchanged. Selecting the current player is harmless.

For rename, the text between Player and the final standalone `rename` is the proposed new name. It need not exist. Never switch first or rename another player. Show the effect in the preview and use the same validation, persistence and acknowledgement as the dialog. Reject commas, `!` and a trailing standalone `rename` in player names in both the dialog and chat to avoid conflicts with batch, urgent and rename syntax. Ensure every accepted name can be entered through chat, including names with spaces. Keep roster editing available through Players with only one player.

Treat both forms as standalone commands. Reject combinations with comma-separated orders, Execute or urgent replacements without partial execution. Neither command consumes simulation time or changes pause state. Keep the submitted command in the issuing player's history. Confirm a switch in the destination channel without copying the previous crew's conversation. Preserve existing contextual shortcuts, especially `S1 p` for Patrol. Do not implement or suggest control-mode commands.

Update docs/commands.md, the in-game guide, contextual hints and relevant README instructions for players, Contacts, examples, name matching, privacy and command ambiguities.

## 6. Save, reload and restart

Extend the existing namespaced sandbox storage. Keep the authored scenario separate from live progress. Persist the roster, stable identities, names, colors, active player, ownership, number allocation and registries, private transcripts, histories, unread state, groups, orders and pending alert bindings. Save management changes and switches immediately, including while paused. Keep the existing simulation checkpoint behavior.

- Migrate existing single-player scenarios and progress to one default human player. Preserve existing ship and group numbers, names, layout, queues, targets, history and outstanding reports. Check both layout-only and live saves. Validate references before replacing saved data. Handle invalid or unavailable storage gracefully and leave unrelated storage alone.
- **Restart scenario** restores the authored ships, owners and identifiers with the current roster and colors. Clear live orders, groups, alerts and run-specific messages. Keep the active player and contact mappings.
- **New sandbox** keeps players, colors, active player and preferences. Start a fresh numbering scope and clear previous scenario objects and bindings. Retain the existing centered S1 for the active player. Other players start without ships.
- **Reset local storage** clears sandbox player data as well as existing sandbox data and returns to the single-player default.

## 7. Functional checks and manual handoff

Add focused deterministic tests and exercise the running interface with isolated browser storage. Preserve my actual saves.

| Check | Expected observation |
| --- | --- |
| Three perspectives | Reproduce the table in section 2. Add another player after placement. Every observer has stable, correctly colored references and no duplicate ships. |
| Shared pursuit | András sends `S1 f C1`. Switch to Anna, move her S1 and switch back. Verify the same physical ships, uninterrupted pursuit and identical motion with or without extra switches. |
| Ownership | Give two players identically named ships and groups. Test XO, Add all, multi-selection, foreign targets, invalid mixed batches and direct unauthorized simulation requests. |
| Player input | Test single-player suggestions, exact and ambiguous prefixes, mixed case, accented multiword names, Tab cycling, rename to a new name, duplicate rejection and unchanged Patrol shortcuts. |
| Private crews | Raise alerts for two players while one is inactive. Switch with a draft reply open. Verify unread counts, separate A1 replies, history, route overlays and correct recipient after reload. |
| Management | Open Players mid-leg and while paused. Edit colors, cancel removal, remove an active owner whose ship is being followed, restart and add a ship for a player with none. Check for stale actions and reused IDs. |
| Persistence | Load a pre-007 save. Switch, rename, pause, reload, restart, create a new sandbox and reset. Verify each distinct outcome and unrelated storage. |

Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` and `npm run browser` on the build. Verify keyboard-only switching, player management, real command entry, right-click placement and readable ownership colors in the running game. Fix functional regressions.

**Stop after a manually playable Phase A.** Start the local development server if possible, verify its URL and leave it running. Return the URL, restart command, checks performed, limitations and a short two-player playtest using actual names and reachable IDs. Include switching during pursuit, renaming the active player and returning to an unanswered alert. Wait for my feedback.

# Phase B — Deferred until explicit approval

Only after my manual playtest and approval, revisit switching speed, contact readability, color choices and inactive crew notifications. Player control modes such as `Player <name> human|AI|Hybrid` are future work requiring separate instructions. Passing tests does not authorize Phase B.
