# Phase A manual checks

Use Node 26. Run `npm ci` on a fresh checkout, then `npm run build` and `npm run preview`. Open the printed address. For development use `npm run dev` instead. Append the query to the served game URL, for example [exchange](http://localhost:4173/?fixture=exchange) or [interruption](http://localhost:4173/?fixture=interruption) on the default preview port. Reload the fixture URL to restart it. The plain URL opens normal setup.

Both fixtures use the practice engine with seeded positions and carry-in charge deadlines. They open with control of A. The 003 timing defaults are assumed. These scenarios bypass setup and do not change ordinary deployments.

1. Open `?fixture=exchange`. Type `A4 recharge energy`, press Enter, then Escape. Wait as long as desired in Manual. Orders should say T1 pending. Choose 10 s and Execute tick. The next manual boundary should be T2.
2. Watch B1 fire a solid coral beam at 1.5 s. A2 starts a segmented cyan heal and B2 fires at 4.2 s. Pause with Space near 4.8 s. Select A1, the central cyan ship. For an exact stop pause just before 480 and press Next batch until 480. A1 accepted Fire E 50, stopped at 400 and has 32 available and 10 stored. B1 dealt 16 and A2 restored 3. The projected launch is 880. Expand entries for amounts and resolution order. B1 ends at 5.5 s. B3 launches at 8.7 s, B4 moves at 900 and subsequent healing misses. A1 fires at 880. Several beams continue into T2.
3. Before 900 click the leftmost ship in the upper chain twice to select the formation then A3. Select Vega in telemetry to see ten white circles. Click A3 again and resume. A5 moves at 900, splitting the chain and clearing the formation selection. Repeat with Shift-clicked IDs to keep an explicit set.
4. Switch tabs with O, T, I, Y and V outside input fields. Expand and collapse. At T2 use Timeline → Inspect tick → History · T1. Inspect A1 and return to Current tick. The map stays live. Period finishes one tick at a time. T1 expires after six completed ticks.
5. Compare A3's recharge at 3 available and 120 stored with A2's charging emitter and A8's 123 available and 120 stored. During T1 type `A1 recharge energy`. Orders should show T2 while Timeline retains Fire E 50. Cancel the queued order in Orders or let it apply at T2.
6. In `?fixture=interruption` select A1 and pause around 410. B1's hit at 430 destroys A1 with 2 stored and prevents launch. Press period, open Timeline and select T1, then A1 in the recorded roster to see the interruption.

## Verification

Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `npm run browser` and `npm run browser -- --timing`. The browser commands serve dist on a temporary local port. Normal, expanded and wide captures are written to `/tmp/exchange-normal.png`, `/tmp/exchange-expanded.png` and `/tmp/exchange-wide.png`. The narrow capture is `/tmp/fleet-narrow.png`.

The live Chromium run observed the 150, 420, 550 and 870 thresholds at 1.509, 4.209, 5.509 and 8.708 seconds. Cumulative sound starts were 1, 3, 3 and 4. The timing command saves the corresponding canvas frames as `/tmp/launch-<threshold>.png`. The automated clock checks additionally cover manual waiting, pause, help, timed planning, rate changes, replay, history and split selection.

The renderer previously used future shot outcomes and kept beams visible after transfer completion. The inspector projected future costs. The new views use commitment records and events through the displayed timestamp. Actual beam termination is recorded after transfer resolution, including early refund. Launch predictions assume current occupancy and can change. Game rules, AI priorities and combat values are unchanged.

Manual review remains useful for dense label collisions, screen reader behavior, audio quality and subjective readability. Timing measurements are from local Chromium. Stationary firing and tactical choices remain outside Phase A.
