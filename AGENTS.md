# Space Commander
Follow global engineering and read-only Git instructions. Preserve bootstrap.md as the product brief. This is a static desktop-first Vite game in strict TypeScript with Canvas 2D and native controls. Keep src/board, simulation, combat, commands governing policy, and ai deterministic and DOM-free. Rendering and audio consume events. UI owns transient input and playback. Use stable IDs and tick-indexed orders. Keep modules cohesive and near or below 500 lines.

In chat, group commanders and ship captains speak in plain, natural English. Acknowledge actions and explain their effects in complete sentences. Keep ship IDs, group names and command examples exact. Lists may support a reply. Highlight key IDs, names, values and actions in every chat message. Use line breaks to separate related details and orders. Always use the map’s ship color for each ship ID, with a contrasting background where needed.

Root configuration/ contains human-edited JSON. match sets board, setup and tick defaults, combat sets surplus, ai defines available strategies and weights, controls maps keys and aliases, presentation sets branding, colors, sound and motion. Update src/config.ts validation and tests with any schema change. $comments is metadata. No environment overrides or secrets. Snapshot settings at launch and bump the rules version on incompatible changes.

Use npm ci, npm run dev, npm run typecheck, npm run lint, npm test and npm run build. Run npm run browser on the build for interface changes. For balance work use npm run simulate and npm run compare. Keep tests in tests/, experiment drivers in scripts/, decisions and measurements in docs/. Verify real victories, reproducible events, integer energy accounting and keyboard-only play before release.

Keep [docs/commands.md](docs/commands.md) updated whenever commands, shortcuts, alert replies, autocomplete behavior or ambiguities change.
