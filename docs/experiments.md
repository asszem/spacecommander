> Historical 001 measurements. See [current pacing](pacing.md) for updated defaults.

# Playtest and AI notes

Run `npm run simulate -- matrix 100` on v1 defaults for seeds 0–99. Duration and first damage are in ticks, using nearest-rank percentiles. Spawn columns refer to the winner's starting corner. Pooled counts include allied funding of a relay.

| Rule | Wins | Mutual | Limit | NW / NE / SW / SE | Median / p95 | First damage median | Pooled | Friendly damage |
| --- | ---: | ---: | ---: | --- | --- | ---: | ---: | ---: |
| Pierce | 96 | 4 | 0 | 29 / 22 / 25 / 20 | 20 / 30 | 3 | 776 | 2 |
| Refund | 99 | 1 | 0 | 24 / 27 / 28 / 20 | 21 / 32 | 3 | 919 | 0 |

All 200 matches included pooling. Multiple beams from one emitter occurred in 26 Pierce ticks and 32 Refund ticks. Median first loss was tick 3 and eight ships remained at tick 6 in the median run. Early tuning exposed cross-board opening volleys and symmetric two-point duels. Restricting preferred range to five cells, penalizing dangerous exchanges and varying patience improved completion. After seven quiet ticks pursuit relaxes range. Safety draws never award a win.

The southeast corner looked weak in the first sample. Expanding to seeds 0–499 yielded NW / NE / SW / SE wins of 129 / 114 / 108 / 136 in Pierce and 134 / 120 / 121 / 117 in Refund. No limit draws occurred. That sample does not support a consistent southeast disadvantage.

## Learning

`npm run compare -- 25` pairs seeds 0–24 across four rotations with adaptive A/C versus fixed B/D, then swaps learning assignments for each pair. The 200 matches gave 100 adaptive wins, 91 fixed wins, 9 mutual draws, 0 stalemates, median 20 ticks, p95 33, 3,677 casualties, 1,642 pooled beams and zero friendly damage. Repeated seeds are correlated. Treat an advantage as an open hypothesis.

Profiles hold v1 seed, strategy IDs, normalized aggression and cohesion and an adaptive flag. The match clones profiles. Each surviving adaptive participant gets at most one update per tick using only that tick's events. Taking at least three damage decreases aggression by 0.04, otherwise a pooled enemy kill increases contributor and emitter cohesion by 0.04, clamped to 0–1. Transfers, idle time, excess damage and empty shots earn nothing. For adaptive ORION-42, B5's pooled kill of C3 at T3 raises cohesion from 0.52891 to 0.56891.

For future import, validate complete fleet IDs, numeric bounds, strategy availability and version before calling init with supplied profiles. Migrate known versions explicitly and reject unknown versions. Export only approved profile fields, excluding observations and operator orders. Compare trained and fresh profiles with the same rotated crossover. Keep unlock availability separate from scoring.

## Next decision

Try a slower opening phase against the current setup, tracking time to first loss and successful human interventions. At 1× the median battle loses twelve ships by tick six. This leaves little time to type several orders without pausing. Keep Pierce provisional while testing this independently of surplus handling.
