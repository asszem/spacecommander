# 005 · Space Commander — Rebuild the game around navigation

You are the gameplay engineer responsible for the first hands-on navigation playtest. **Rewrite the existing application so that launching Space Commander opens the M1 navigation sandbox directly.** Implement it, run it, verify the core interactions and leave it ready for me to play. Stop there. I will decide how it feels.

The question for this build is simple. Can I type a short order, predict where my ship will go, watch it move and deal with an interruption through a conversation with the crew?

## 1. Read the rules and establish scope

Read the applicable AGENTS.md instructions and locate `game-mechanics-plan.md` in the repository or task attachments. Read it in full before coding. This prompt targets version 0.1.0. Use the latest user-provided revision if newer and identify any material conflict before implementing the affected part. Keep the plan independent of implementation. Do not mark anything validated on my behalf.

- Implement M1 from sections 1–6. Use the trial rules as concrete defaults for this playtest. Section 8 supplies test scenarios. Section 7 preserves future mechanics and authorizes no work on them.
- This milestone supersedes 001–004 wherever their scope, UI or workflow conflicts. Inspect the actual app entry point, simulation, renderer, controls, storage and tests. Briefly state what you can reuse and what you will replace, then proceed without waiting for plan approval.
- You may substantially restructure the active application. Reuse sound hex geometry, time, energy, movement and rendering code where helpful. Remove obsolete screens and systems from the running experience. Disconnect old listeners, timers, background AI and shortcuts as well as their visible controls. Avoid deleting unrelated work or undertaking a repository-wide cleanup.
- Preserve the existing development workflow and relevant configuration conventions. Leave Git operations, deployment and publication to me.

## 2. First playable screen

A fresh start opens directly on the existing rectangular hex arena with **one human-controlled ship, S1, in the center**. No lobby, setup wizard or tutorial. A single ship is a valid, indefinitely playable scenario. Defeat or victory logic must never end the sandbox.

Give the map most of the viewport. Keep a compact messenger-style crew conversation to the right, a keyboard-first input with live interpretation directly above it, and unobtrusive phase controls. Keep the main input ready for consecutive orders. Display every ship's stable S-prefixed ID above its hull and make its remaining energy legible. Retain smooth movement. The destination and current order should be understandable from the board.

Remove fleet telemetry, tactical tabs, timelines, detailed tick and subtick presentations, formatted event logs, teams, combat, AI, grouping and training from the active build. Show just enough phase status to tell me when I can plan or execute. Keep **Restart scenario** large and always visible. Provide separate New sandbox and Reset local storage controls as defined in the plan.

Right-click an empty hex during planning for **Place ship here** or **Place asteroid here**. Allocate S2, S3 and onward, supporting more than one digit. All ships accept my orders. Asteroids occupy one hex, never move and cannot receive orders. Prevent duplicate occupancy. Preserve normal text editing and browser behavior outside the board.

## 3. Build the shortest useful command loop first

Start with S1, a working input and one complete move before expanding to additional ships. Then finish the full M1 rules without pausing for an intermediate review.

1. Default to Manual Command Phase on first use. Enter submits a command. A standalone `E` followed by Enter, or the Execute control, commits the tick for all ships together. In timed mode expiry does the same exactly once. Manual mode waits indefinitely. Return to planning after one tick. Keep Command Phase duration and Execution Phase playback duration independently adjustable and persistent.
2. Parse tokens by meaning in any order, case-insensitively. Support the plan's aliases, optional move verb, default distance and priority marker. Use a deterministic local parser. Recognize `S1 E` as east and standalone `E` as Execute. Interpret `S3` as an ID and `3` as distance. Do not intercept ordinary typing with global game shortcuts.
3. While typing, show the recognized ship, action, heading, distance and any missing component. Suggest legal completions. For `3 m s1 n` the preview reads “Ship S1 · Move 3 hexes north”. Show **Immediately!** for a priority order. Highlight the ship, projected route, endpoint, obstructions and any lethal energy cost. Preview and actual movement must use the same path rules. Previewing never changes the simulation.
4. Commit valid input once, acknowledge it, clear the field and preserve focus. Keep invalid text editable with a useful correction. Distinguish queued orders from replacements. A normal order waits behind unfinished movement. Prefix or suffix `!` replaces the current order at the first legal command boundary and preserves later queued orders. No mid-execution interruption, premature tick or bonus movement.
5. Apply the six native directions plus alternating north/south movement exactly as specified. Preserve diagonal alternation across repeated one-step orders. Keep momentum, braking, real energy costs and failed-move behavior. Use the existing fair conflict rules. No permanent priority for S1 or the first submitted order.
6. Verify that surviving ships can recover energy and that the last-point rule is real. If the last ship dies, keep scenario editing and restart available. Never silently grant extra energy to make the experiment easier.

## 4. Let the captain answer the crew

The crew channel is the main way to recover from an interruption. Make it feel like a short exchange with a person on the bridge. Keep reports concrete and actionable. Do not fill the conversation with a message for every successful step.

When movement is blocked, stop the ship, preserve the uncompleted route and report the obstacle at the next Command Phase. Include the ship ID, remaining distance and available replies. For example:

> **N1 · S1 · Helm**  
> Asteroid ahead. Two hexes east remaining. Awaiting orders.  
> **Wait** · **Stop** · **Navigate**

Typing `N1` shows the exact report above the input. Tab attaches its reference and places the caret after it. Typing `navigate` and pressing Enter resolves the report for the correct ship, acknowledges the new plan and returns keyboard focus. Also accept `N1 navigate`, `S1 navigate` and the matching clickable reply. Use the same command handling for all paths. A response acts on the suspended route even if other orders are queued.

Implement Wait, Stop, Navigate and unanswered reports according to section 6. Provide a clear way to resume a held queue after Stop. Navigate uses deterministic pathfinding only when requested. Preserve the original endpoint and preview detour length, energy cost and remaining reserve. An impossible route leaves the ship stopped with a useful explanation.

Reassign short notification numbers each Command Phase. Internally bind replies to their original report, ship and order. Test the case where a timed phase expires after Tab but before Enter. A stale draft must never reach another ship. Do not repeat unresolved messages every tick.

## 5. Make experiments easy to repeat

Persist the starting layout, stable IDs, starting energy, scenario seed and both playback preferences in namespaced browser local storage. Map edits update the saved starting layout. Moving, waiting and losing ships only affect the live run.

- **Restart scenario** immediately restores that layout and clears runtime state. No confirmation needed. Cancel active animation callbacks and timers so a late event cannot affect the new run.
- **New sandbox** restores one centered S1 and retains playback settings.
- **Reset local storage** confirms once, removes only this sandbox's saved data and preferences, then restores one S1 and initial defaults. Never clear all origin storage.
- Reload from the saved starting layout. Handle corrupt or unavailable storage gracefully. Keep old battle saves isolated. Use isolated browser test storage so automated checks cannot erase my experiments.

## 6. Functional verification and manual handoff

Run the repository's relevant checks and production build. Exercise the real interface in a browser where available. Prioritize a small number of deterministic functional checks. Keep old battle-only assertions separate from sandbox requirements. Do not silence unrelated test failures. Do not run balance sweeps, training, win-rate benchmarks or AI optimization.

Verify these cases and correct functional defects before handing over.

| Check | Expected observation |
| --- | --- |
| Manual planning | Submit `S1 E 4`. Nothing moves until Execute. Each execution advances at most one hex. |
| Vertical route | From the same starting position compare `S1 up 4` with four consecutive `S1 up` orders. The same cells are visited. |
| Priority | Start `S1 E 4`, execute once and submit `S1 NW 2`. Repeat from restart with `S1 NW 2!`. Verify the next step differs. |
| Crew loop | Put an asteroid three hexes east of S1. Order `S1 E 4`. After two successful steps and a blocked attempt, the crew reports two remaining. Resolve through the actual report ID, Tab and Navigate. Repeat with Wait and Stop. |
| Two ships | Have S1 and S2 contest the same empty destination. Verify unique occupancy, the correct losing ship's report and no energy change on its failed attempt. |
| Energy | Check resting, near-exhaustion preview and destruction at zero. |
| Persistence | Restart, reload, create a new sandbox and clear sandbox storage. Verify the distinct outcomes and unchanged unrelated storage. |
| Timed mode | Check automatic execution, stale notification protection and no duplicate action when the timer and Execute coincide. |

**Mandatory stopping point.** Once M1 is runnable and functional checks are complete, start the local development server if possible and leave it running for me. Verify that its URL opens the sandbox. Report the actual URL and restart command, a brief summary, checks run, known limitations and a short hands-on script for the asteroid encounter. If browser access is unavailable, state what remains unverified. If a genuine blocker prevents play, report it clearly.

End the turn and wait for my playtest feedback. **Do not proceed to M2, adjust balance, tune AI, redesign the interface again or declare the gameplay enjoyable.** My next decision will be based on how it feels to command the ship.
