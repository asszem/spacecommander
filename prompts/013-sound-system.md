# 013 · Vim Commander — Sound system

Implement a first playable sound pass for the live sandbox after 012. Read AGENTS.md and trace the live playback, chat and Kavics controls. Leave simulation rules, AI timing, saves and Git writes alone.

## Experience

- Put a keyboard-accessible speaker switch beside Preserve last command. Show both states clearly and remember the choice locally. Start muted on first visit. Enable audio from a user gesture and handle unavailable Web Audio gracefully.
- Start a low shipboard hum with the simulation. Layer in electric buzz and intermittent static while running. Fade back to the quiet hum when paused. Add engine noise during travel and let it die away at rest.
- Collect a small bank of distinct laser samples. Vary consecutive shots even from one ship. With Kavics portraits enabled, substitute several guinea pig squeaks. Keep other sounds unchanged.
- Give newly displayed chat messages a soft cue. Avoid replaying old messages or shots on repaint, switching players, loading or unmuting.
- Generate original placeholder effects for this pass. Prioritize working triggers and audible differences. Leave final sound design and mix refinement for later.

## Performance and verification

Use one lazy Web Audio context. Generate short mono buffers once and reuse them. Crossfade a fixed number of looping layers on state changes, share travel audio across ships and limit simultaneous effects and burst rates. Avoid per-frame synthesis, network requests and timers per ship. Stop playback when muted or hidden. Keep randomness outside the simulation.

Test the sample bank for signal and variation. In the built game verify keyboard toggling, pause/resume, travel, chat, repeated fire, model changes and mute. Check the voice limit under bursts. Run typecheck, lint, tests, build and browser checks. Report what was measured and what still needs listening.
