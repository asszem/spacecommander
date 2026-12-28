# Hex fleet tactics

A deterministic, local space battle with autonomous fleets and live AI policy commands. Use Node 26 and npm (tested with 26.15 and 12.2).

```sh
npm ci
npm run dev
```

Open the printed URL and press **Enter** to start. Choose a fleet in setup or leave all fleets autonomous. Advanced settings include per-fleet opening doctrines, learning, surplus handling, energy and the safety limit.

## Operate the battle

- **1–6** inspects a fleet. **C** assumes command and **F** selects that whole fleet. Click a ship or roster button, Shift-click to toggle, use **[ ]** to cycle and **G** to select a linked group. Shift+digit stores a selection and Q then digit recalls it.
- **A P S D** choose Focus Fire, Phalanx, Skirmish or Preserve for a fleet. With ships selected these choose Line Hunter, Battery, Finisher or Withdraw. **L H** choose Lifeline or Recharge. **R** clears the selected overrides.
- **Space** pauses or resumes. **.** finishes the current tick or advances one paused tick. **− +** adjust speed. The speed readout resets to 1×.
- **/** or Enter opens the console. Tab completes, arrows navigate suggestions or history, Enter submits, Esc dismisses suggestions and then exits typing. **?** opens the rules and command list. Leave focused controls with Tab or Esc if they consume gameplay keys.

### Reproduce a changed outcome

Use the default seed `ORION-42`. Press Space immediately after starting, before the first decision. Open the console and enter each line separately.

```text
control A
fleet A strategy phalanx
select group A2
selected cohesion 85
ship A2 strategy lifeline
step
resume
```

The first step applies all three policies at T1. Inspect A2 to see its scoring and why a transfer can be unavailable. With default rules C wins at T21. **Replay seed** starts fresh and D wins at T23. **Exact replay** reconstructs the commanded run read-only. **New battle** changes the seed. All experience and logs are in memory.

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
npm run simulate -- matrix 100
npm run compare -- 25
```

Single runs emit JSON with initial profiles, settings, orders and a final state digest. Matrix and comparison reports include a complete example. See [rules and decisions](docs/rules.md) and [experiment notes](docs/experiments.md).

### Configuration

Edit JSON in `configuration/` and rebuild. Startup and tests use `src/config.ts`. Metadata in `$comments` has no gameplay effect.

| File | Settings |
| --- | --- |
| match.json | Board dimensions (150–200 cells), players 2–6, ships 1–10, energy 1–100, seed of 1–32 letters/digits/underscores/hyphens, 1–5000 ticks, tick length in ms |
| combat.json | pierce or refund |
| ai.json | Doctrine and tactic descriptions, preferred range, dwell, inactivity threshold, policy bonus, variation and adaptation |
| controls.json | Single-key bindings by scope, short aliases, recall timeout in ms |
| presentation.json | Display title, six fleet names and colors, motion phase, particles and volume |
