# Live AI matches

Run from the repository root with Node 26 and installed dependencies.

```sh
npm run ai:simulate -- --seed 42 --trace
npm run ai:simulate -- --seed 42 --save /tmp/four_sc-save.json
npm run ai:simulate -- --matches 100 --seed 42
npm run ai:simulate -- --scenario symmetric --seed 42
```

**Load game** accepts the paused file written by `--save`. Choose an unused filename. **Resume** starts all four commanders. Select a name to watch its orders, open **Inspector** for the plan or press **Shift+Space** to freeze typing. Restart restores the starting layout, seed and modes and pauses at time zero. Older saves without a control mode use Human.

The runner uses the browser's live Run, parser, commander and clock. Scenarios in `scripts/deathmatch.ts` are `four`, `symmetric`, `teams` and `duel`. The header lists zero-based starting cells in player order. The default has one S1 each at H2, H27, H88 and H110. Each match increments the seed by one. Use the same rules and configuration to replay. Trace lines show simulation time, player ID, typed order and acceptance.

Movement, power and simultaneous fire resolve before typing at a shared deadline. Due commanders edit in slot order. Each has one serial draft and separate seeded spelling/timing and initial ship selection. Later decisions rotate among ships. Only Enter commits a validated order. A battle ends when combat leaves one fleet or destroys all fleets together. The runner stops at 180,000 clock units. An unfinished run with no shot in the last 30,000 units is a stall. Other unfinished runs are timeouts. Neither counts as a win.

The live profile in `configuration/ai.json` is snapshotted at launch. Under `commander`, `think`, `key` and `pause` are inclusive positive integer ranges up to 60,000 game milliseconds. A tick has 1,000 clock units. `pauseChance`, `typoChance`, `compact` and `mixed` are probabilities from 0 to 1. Expanded spelling uses the remainder after compact and mixed. The default typo rate is 5%. Corrections consume time.

## Movement and firing

Under `commander`, `moveChance` (0–1, default 0.7) is the chance an idle, armed ship chooses travel when it also has a clear shot. The live commander checks the same physical range and first contact as a player. Its existing destination bonus now applies to positions in targeting range. `travelLength` (positive integer, default 5) limits the distance in hexes when picking a destination. Ships can shoot while traveling. An occupied travel destination triggers cancellation on a blockage alert so the ship can choose a fresh route. Older profiles use the current defaults for missing movement settings.

The runner counts hex changes as `moves` and individual beams as `shots`. Under rules 16 the default four-player seed 42 accepted 203 commands with zero rejections, 319 moves, 142 shots and two losses before the 180,000-unit timeout. The longer deterministic regression reached a player 3 victory at 459,926. This fixture uses untyped ships with uniform mobility.

## Earlier movement results before Vector Combat

Across all four layouts and seeds 42–46, the first 60,000 clock units per game recorded 2,326 moves and 541 shots, compared with 340 moves and 1,376 shots before the change. In the longer four-player scenario, seed 42 ended at 138,940 with player 1 surviving. Of seeds 42–61, one finished, six stalled and thirteen timed out.

## Earlier rules 12 results before the movement change

The 100-match command above used seeds 42–141. Player 1 won 59 and player 4 won 8. Players 2 and 3 had no wins. There were 33 timeouts, no draws and no inactive stalls. The batch recorded 11,638 accepted orders, zero rejected, 11,048 shots, 100,956 damage including shields, 267 destroyed ships and zero friendly hits. The fixed layout strongly favors one starting position.

Seed 42 finished at 50,929 with player 1 surviving, 72 accepted orders and 67 shots. Seed 43 timed out. In the symmetric scenario seed 42 fired 311 shots without a kill. The last penetrating hit occurred at 41,748. All four ships ran out of free energy and shield recovery absorbed subsequent small shots. The strategy continues taking clear shots and does not coordinate volleys. Combat and ship parameters are unchanged.
