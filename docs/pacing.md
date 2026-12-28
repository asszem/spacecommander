# Space Commander playtest 002

Run npm run pace for the current 100-seed Watch matrix. Seeds are decimal strings 0 through 99. Seconds include one opening interval plus every tick through settlement, excluding pauses. Percentiles use nearest ranks. First loss estimates use the impact interval midpoint. Contact means effective hostile damage.

| Build | Watch | Seconds p10 / median / p90 | In 120–240 s | Median contact tick | First ship lost, median seconds | A/B/C/D wins | Draws |
|---|---|---|---|---|---|---|---|
| 001 | 1× | 11.70 / 18.90 / 25.20 | 0% | 3 | 3.02 | 24/26/24/22 | 4 mutual |
| 002 | 1.25× | 118.08 / 143.28 / 170.64 | 87% | 3 | 33.37 | 25/17/25/32 | 1 limit |

ORION-42 finished at tick 238 in 172.085 seconds in Chromium against 172.08 estimated. The timer sampled results during live playback. Command defaults to 0.5×. Both rates are independently adjustable in presentation.json.

The old 52% movement hold synchronized every start and stop. Translation now spans the tick, with overlapping trails. Speed alone would shorten the original median to 15.12 seconds. Large lethal volleys against eight energy caused early collapses. Changing starting energy to 100 and limiting ordinary AI bursts to three still gave a 40.2 second median at 1.5×. One-point bursts at 180 energy produced 100 limit draws. The chosen 400 energy, burst three and lethal preference ceiling six retain legal shot costs and impact rules. This heavily favors attrition and can repeat low-power exchanges. Monitor fleet B and D over more seeds before attributing their difference to deployment.

The old selected rays used the original cell even while drawing an interpolated hull. Picking also changed cell at half travel. World-space hit testing now uses displayed poses. Move endpoints and beam origins retain committed coordinates. Decision Analysis remains separate.

## 003 · Command and execution

Ran the existing 002 benchmark before editing. It reproduced 143.28 s median, 87% in range, 25/17/25/32 wins and one limit draw. Run `npm run pace` to repeat the v2 matrix on decimal seeds 0–99 for each mode, unchanged Watch 1.25×. First loss now uses the destruction timestamp. Blocked counts individual denied arrivals. Interruptions count distinct preparation keys lost before launch.

| Mode | Seconds p10 / median / p90 | In 120–240 s | Median contact tick / first loss seconds | A/B/C/D wins | Stalemates / mutual | Blocked / interrupted |
| --- | --- | --- | --- | --- | --- | --- |
| Pierce | 112.32 / 135.36 / 156.24 | 83% | 3 / 33.92 | 22/18/36/24 | 0 / 0 | 5196 / 1 |
| Refund | 112.32 / 128.88 / 156.24 | 74% | 3 / 31.80 | 27/23/23/27 | 0 / 0 | 5192 / 6 |

Launch counts in ascending power order 1 through 6 were 577, 623, 128362, 699, 621, 713 for Pierce and 525, 534, 129739, 759, 697, 686 for Refund. Power three still dominates. Substantial charge warnings are more likely with operator commands. In Practice → Open sandbox → Charge alert · B3, TRAIN A1 at cell 84 recharges while B3 at 88 charges from 103 to 100 stored and 3 available. Click the report, enter “Fire all our power at that one” and step.

The first v2 pass hit the 600-tick limit on Pierce seed 15 with C2, C5 and D5 repeatedly recharging under mutual threat despite deep reserves. In late standoffs autonomous ships can now bank a burst instead. Waiting bonuses also expire on abandoned claims. The benchmark above includes both changes. ORION-42 took 158.512 s in a timed Chromium Watch run, against 158.4 predicted. Fleet B won on tick 219. The final waiting change preserved this seed's final state digest.

Fleet C's Pierce lead merits a larger fixed-profile study. The existing `npm run compare` rotates 25 seeds through four starts with alternating adaptive sides. It produced 47/53/57/41 victories and two stalemates. Spawn wins NW/NE/SW/SE were 48/43/54/53. Adaptive fleets won 187 versus 11 fixed. This is a different population and cannot isolate a deployment effect. The default matrix keeps learning off.
