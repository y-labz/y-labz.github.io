# Handoff: ant colony sim, from one colony to balanced 2–3 colonies

## What this is

A browser ant colony simulation in `y-labz.github.io/ant/`. It currently runs one colony. The goal is two, then three, competing colonies that stay in a dynamic balance: population share swings back and forth, nobody gets wiped out permanently.

Work in three parts, in order. Each part has a pass condition; don't start the next part until the current one passes.

All numeric values below are starting guesses, not tuned. Nothing in this plan has been run yet.

## The code today

- `sim.js`: the engine, class `AntSim`. Pure headless, no DOM. Keep it that way.
- `app.js`: UI module (canvas render, brushes, sliders, commands). Mounted by the site's SPA shell via `mount(ctx)`.
- `style.css`, `index.html`: leave alone unless a step needs them.

Engine facts you need:

- Grid 160×110 cells (`CELL = 2`, world 320×220). Shared `wall` and `food` grids (`food` max 20 per cell).
- Ants are structure-of-arrays typed arrays (`ax`, `ay`, `ah`, `astate`, ...), swap-removed in `_killAnt`. `MAX_ANTS = 1000`.
- Two trail fields: `homePher` (laid by searching ants) and `foodPher` (laid by carrying ants), plus a short-lived `noEntryPher` repellent and an inbound traffic field `inVx`/`inVy`.
- Steering is 3-sensor Weber contrast (`_sampleSensor`, `_steerWeber`). `_sampleSensor` already accepts a negative field and weight.
- Colony economy, all scalars on the sim: `colonyFood`, upkeep `count * 0.0052` per second, spawn when `colonyFood >= 20` (costs 2.5, cooldown 0.22–0.9 s), +1 food per delivery, lifespan 150–230 s.
- Per-ant energy drains 0.0085/s searching and 0.0105/s carrying outside the nest, and is reset to 1 in the nest for free.
- `Math.random()` is used everywhere. `app.js` steps with a variable `dt` capped at 0.04.

Already good, don't rework: pheromone deposits clamp at 1 and steering is contrast-based (so trails can't run away), traffic lanes, path integration, the no-entry repellent.

## Ground rules

- One step per commit, small and reviewable.
- Keep the typed-array, zero-allocation style in `step()`.
- The existing one-colony presets and UI must keep working after every step.
- Tune with the headless test, not by eye. Report numbers (seeds, pass rate) with each step.
- Write N-colony loops from the start of Part 2. No `colonyA`/`colonyB` special cases.
- Don't change the visual style. Ask before adding UI beyond what a step names.

## Part 1: improve the single colony

The one-colony model has no steady state yet, and balance is impossible without one.

1. **Seeded RNG and headless runner.** Replace `Math.random()` in `sim.js` with a seedable generator on the sim (e.g. mulberry32, `this.rand()`). Add a small Node script that imports `sim.js`, steps at fixed `dt = 1/60`, and prints a CSV time series (time, ants, colony food, food left on map). Check that Node imports `sim.js` as an ES module in this repo.
2. **Food regrowth.** Food is painted once and never returns, so every run ends in starvation. Add a patch spawner: every few seconds, drop a small cluster at a random open cell away from nests and walls, up to a cap on total map food. Drained spots get no special treatment, so they stay empty until a new patch lands there. Use `paintFood(..., respawn = false)`.
3. **Charge the nest refill.** Foraging is effectively free: an ant carries about 100 s of walking energy and refills at no cost. Where `energy = 1` is set in the nest and on delivery, deduct `(1 - energy) * refillCost` from `colonyFood` (start `refillCost = 1.0`). This makes distant food cost more and gives density-dependent damping without an artificial term.
4. **Brood delay.** A spawned ant is an instant worker. Make spawning enqueue a brood item that hatches after `broodTime` (start 30 s). This lag is what produces overshoot and waves later.
5. **Queen trickle.** If workers drop below a small floor (start 5), hatch one worker slowly for free, so a crushed colony is never permanently dead.
6. **Optional superlinear upkeep.** Add `upkeepK` so burn is `N * 0.0052 + upkeepK * N²`, default 0. Use only if step 3 doesn't cap the population.

**Pass:** on the `open` preset, 20 simulated minutes, 5 seeds: population settles into a bounded band well below `MAX_ANTS`, with no extinction and no permanent starvation.

## Part 2: two colonies

### Data model

- `acol`: `Uint8Array(MAX_ANTS)`, colony index per ant. Copy it in `_killAnt`.
- `colonies[]`: one struct per colony holding `nest`, `food`, `spawnCooldown`, brood queue, `count`, `births`, `deaths`, `delivered`, `netFoodFlow`, `hatchPulse`, and `traits` (speed, wander, deposit, carry, upkeep multipliers).
- Per colony: `homePher[c]`, `foodPher[c]`, `noEntryPher[c]`, `inVx[c]`, `inVy[c]`. Shared: `wall`, `food`.
- Per-colony population cap. The shared `MAX_ANTS` must not let a big colony block a small one's births; raise the array size to fit all caps.
- Presets place nests symmetrically with mirrored starting food, so neither colony has a positional edge.

### Rendering (minimum)

One hue per colony for trails, ants and nest ring; a status line per colony. Sliders stay global multipliers.

### Strategy, in stages

A colony coexists stably only if it grows when it is rare and the rival is common. Every stage is judged by that test.

- **Invasion test:** let colony A reach its steady population alone, then start B at 10% of that. Pass if B's population rises over the next 10 simulated minutes in at least 80% of seeds. Run it both ways round.
- **Share metric:** `s = N1 / (N1 + N2)` over 30 simulated minutes.

1. **Baseline.** Two identical colonies, interacting only through shared food. Record how often one goes extinct and how `s` drifts. Expect exclusion; this is the number to beat.
2. **Self-limitation.** With Part 1 in place (refill cost, regrowth, brood lag), rerun the invasion test. Tune `refillCost` and patch rate until it passes with identical colonies.
3. **Discovery–dominance trade-off.** Give the colonies different traits:

   | Trait | Scouts | Harvesters |
   |---|---|---|
   | Speed | ×1.25 | ×0.85 |
   | Wander | ×1.5 | ×0.7 |
   | Upkeep | ×0.8 | ×1.0 |
   | Carry per trip | 1 | 2 |
   | Trail deposit | ×0.8 | ×1.3 |
   | Follows rival food trail | no | yes, weight 0.5 |

   The eavesdropping row is the hijack mechanic: harvesters steer on their own `foodPher` plus a weighted share of the rival's. The trade-off only stabilizes with patch turnover, so the patch spawn rate is the main dial: too slow favours harvesters, too fast favours scouts.
4. **Home turf.** A rival's `homePher` is strongest near its nest, so use it as the territory map.
   - Searching ants treat rival `homePher` as a mild negative in steering, or slow down in it.
   - Contact cost: rebuild a per-colony ant-density grid each step (O(N), same pattern as `inVx`). Each ant loses energy in proportion to rival density in its cell, scaled up by rival `homePher` there. Both sides pay; the intruder pays more.
5. **Optional predator.** A roaming hazard that camps the busiest trail. Add only if stages 2–4 can't pass.

**Pass:** invasion test passes both ways, and over 30 simulated minutes in at least 80% of seeds `s` stays within 0.2–0.8 with no extinction. Report the oscillation period. If `s` freezes at a fixed border, lengthen `broodTime` or speed up patch turnover.

## Part 3: three colonies

If Part 2 used N-colony loops, this is mostly configuration.

- **Layout:** nests at the corners of a triangle, food mirrored three ways plus random patches.
- **Rock-paper-scissors traits**, so dominance is cyclic:
  - Scouts beat Harvesters to new patches.
  - Harvesters out-haul Fighters on established patches.
  - Fighters win contact against Scouts.
- **Implementation:** add a Fighter trait set (average foraging, high contact strength) and a pairwise matrix `fight[i][j]` that scales the contact energy drain from Part 2 stage 4.
- **Keep mixing local.** Cyclic dominance only survives when interactions are local. Don't raise speed or sensor range to the point where every ant reaches the whole map; if needed, make the world size configurable and enlarge it.

**Tests:**

1. Each pair alone, with the home-turf rules off: confirm the intended winner in each of the three pairings.
2. All three together, 30 simulated minutes: all persist in at least 80% of seeds, and the leading colony changes at least twice.

If it collapses to one winner, reduce mobility or enlarge the map before touching traits.

## What to report back

For each step: what changed, the headless command used, seeds, and the pass/fail numbers. Flag any step where the pass condition needed a parameter far from the starting guess.
