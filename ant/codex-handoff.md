# Handoff: y-labz.github.io fixes, and a simpler ant model

## Spirit of the work

This is a hobby site. The ant page exists to show patterns emerging from simple rules, for a single ant and for whole colonies. Elegance matters more than balance.

- Every rule should be statable in one sentence and apply to every ant or every colony alike.
- Species differ only by numbers in a trait table. No rule may name a species.
- Prefer deleting a mechanism to adding one.
- It's fine if a colony sometimes loses, and fine if a check fails. Don't tune toward pass thresholds.
- No heavy testing. See "Checks" at the end.

## Site-wide

1. **Favicon 404s on topic pages (desktop layout).** `index.html` links icons with relative paths (`icon/favicon-32.png`). After the router changes the URL to `/ant/`, the browser requests `/ant/icon/...`. Fix without breaking the `file://` fallback: at the top of `js/core/shell.js`, before the router starts, pin each link to its resolved URL (`link.href = link.href`) for `link[rel~="icon"]`, `link[rel="apple-touch-icon"]` and `link[rel="manifest"]`.
2. **Stray files in the served folder.** Delete `ant/ant-handoff.md` (superseded by this file). Keep `ant/bench.mjs` but shrink it (ant item 8).

Nothing else site-wide needs fixing: all scripts parse, imports resolve, and all 12 pages plus home load without JavaScript errors in both layouts.

## Ant model (`ant/sim.js`)

Background from a review of commit `1f2e6a7`:

- A well-fed colony sits at about 450–500 ants because the spawn cooldown bottoms out near 0.4 s (about 2.4 births/s) against a lifespan of about 190 s. Food is not what limits it.
- Stores then pile up without limit (over 5,000 for harvesters in a 30-minute two-colony run), so a colony can never bust and there are no waves.
- With three colonies, fighters collapse to the queen-trickle floor in most runs: they forage no better than anyone and gain nothing from winning fights.

Changes, in order:

1. **Make food the only limit on births.** Replace the cooldown formula with one rule: the nest converts surplus into brood at a rate proportional to the surplus, e.g. `births per second = k * max(0, food - spawnThreshold)`, accumulated across steps. No floor, no ceiling other than the colony cap.
2. **Remove the `upkeepK` (N²) term** if populations stay bounded without it. Upkeep, the paid nest refill and food regrowth should be enough. Keep it only if colonies run into their cap.
3. **Add spoilage only if stores still pile up** after item 1: `food -= spoil * food * dt`. Skip it otherwise.
4. **A dead ant leaves a crumb.** Any ant that dies drops one food (plus whatever it carried) in its cell. One universal rule; it also gives fighters a payoff for winning.
5. **Fights use trait numbers, not species names.** Delete `_buildDefaultFightMatrix` and the `fight` matrix. Contact drain on an ant becomes `contactRate * sum over nearby rivals of (rival fightStr / own fightStr)`, times the existing home-turf multiplier. This puts the currently unused `fightStr` trait to work.
6. **Start runs cleanly.** Initial ants spawn at 65–100% energy and the paid refill drains the store from 70 to about 10 in two seconds, so every reset opens with "draining". Spawn initial ants at full energy.
7. **Keep the queen trickle**, as the one rule that lets a beaten colony return.
8. **Shrink `bench.mjs` to one quick command:** given a preset and seed, run 5 simulated minutes at fixed `dt = 1/60` and print ant count and food store per colony every 30 s. Remove the `part1`/`part2`/`part3` pass/fail machinery.

After these, re-pick trait numbers by eye if needed, but keep the table small: speed, wander, upkeep, carry, deposit, eavesdrop, fightStr.

## Ant page (`ant/app.js`)

9. **Notes tab:** rewrite "economy" and "competing species" to match the rules above, one sentence per rule. Drop the "cyclic Rock-Paper-Scissors ecosystem" claim unless you actually see the lead rotate.
10. **Optional:** in the amber and green themes the three colony colours are hard to tell apart; pick more separated hues if easy.

## Leave alone

Pheromone fields and diffusion, Weber steering, traffic lanes, path integration, the no-entry repellent, home-turf avoidance, food regrowth, the six presets, the visual style, and the SPA shell and router apart from site item 1.

## Checks (light only)

- `node --check` on changed files.
- Open the site locally, load the ant page, click through the six presets, and confirm no console errors.
- One 5-minute `bench.mjs` run each for `open`, `duel` and `tri`, read by eye.

Report in a few lines what you changed and what the three short runs looked like: rough population ranges, whether stores stay bounded, whether any colony sat at the floor. No pass/fail verdict needed.
