# RTB Auction Simulator

A simulated real-time bidding exchange that makes the core tradeoff in
programmatic advertising visible: how bid strategy determines win rate,
cost per impression, and whether you buy the impressions that actually
matter.

**[Live demo →](https://rtb-simulator.vercel.app/)**

![RTB Auction Simulator at 1.25x bid multiplier](public/01.png)

---

## The problem

An advertiser has a budget and a window — say $30 over 24 hours. That
budget gets spent one impression at a time, through tens of thousands of
separate auctions. Every auction, the bidder has ~10ms to answer one
question:

**What is this specific impression worth, and what should I bid?**

Three forces pull against each other:

**Win rate vs. cost.** Bid higher, win more, pay more per impression. Bid
lower, pay less, but lose the good inventory and risk not spending the
budget at all.

**Impressions aren't equal.** A returning user on desktop at 8pm is worth
more than an unknown user on mobile at 3am. A bidder that pays the same
for both is wasting money.

**Pacing.** Bid aggressively and the budget is gone by noon — dark for
the entire evening, which is when traffic peaks and users are worth the
most. Spend too slowly and the budget goes unused.

There's no single correct bid. There's a curve, and where you sit on it
determines the outcome.

## The solution

A controlled environment where bidding strategies can be compared
honestly.

The core idea: run every strategy against the **same** stream of bid
requests, with the same budget, in the same auctions. Any difference in
outcome is then attributable to the strategy itself and nothing else.

Four pieces make that work:

**1. A seeded synthetic request stream.** Bid requests are generated from
a seeded PRNG (mulberry32) — user segment, device, hour of day, publisher
floor price. Volume follows a daypart curve peaking at 20:00. Seeding
matters: every strategy faces an identical sequence, so the comparison
isn't measuring luck. A given seed replays the exact same day, byte for
byte.

**2. Hidden ground truth, enforced by the compiler.** Each request
carries a `trueValue` that bidders never observe. This isn't convention —
`Bidder.computeBid` takes `Omit<BidRequest, "trueValue">`, so a strategy
that peeks at ground truth doesn't type-check. Segment-aware bidders work
from a ±20% noisy estimate, the way a real model would.

**3. Competitive auctions.** Alongside the three strategies, four
background bidders in sliding bid bands ($0.30–3.50, 60% participation)
keep auctions contested. Without them every strategy wins everything and
the comparison is meaningless. Each bidder draws from its own PRNG
derived from the sim seed, so tuning one strategy can't reshuffle
another's random draws.

**4. An interactive tradeoff curve.** The bid multiplier slider scales
all strategy bids and re-runs the full simulation. Rather than reading
that overbidding hurts ROI, you drag a slider and watch it happen.

### Metrics

| Metric | What it answers |
|---|---|
| Win rate | How often did this bidder win? |
| Effective CPM | What did it pay per thousand impressions? |
| Utilization | Did it spend the budget, or leave money unused? |
| **ROI** | **Value acquired per dollar — the one that matters** |

The first three can each be maximized by a bad strategy. Bid high enough
and win rate approaches 60%. Bid low enough and eCPM looks excellent.
Only ROI resists gaming, which is why it's the headline number — and why
utilization sits immediately beside it.

## Reading the interface

The screenshot above is the simulation at **1.25×**, where all three
strategies spend their full $30 and the differences are purely strategic.

**Summary table.** Flat won 12,796 impressions at a $2.34 eCPM — roughly
twice the volume at half the price of either informed strategy — and
returned $0.50 of value per dollar. Paced won a third of that volume at
$3.57 and returned $1.16. Cheap and plentiful lost to expensive and
selective by a factor of 2.3×.

**Cumulative spend by hour.** The mechanism behind those numbers. Flat's
line goes flat at 14:00, Segment-aware at 18:00, Paced holds out to
20:00. Everything to the right of a flatline is the evening peak that
bidder wasn't present for — the most valuable inventory of the day, sold
while its budget was already gone.

**Win rate vs. eCPM.** The tradeoff made spatial. Flat sits alone in the
bottom-right: cheap, high-volume, indiscriminate. The informed strategies
cluster upper-left: fewer wins, higher prices, better inventory. Position
on this plot is the strategy; ROI is the verdict on it.

## Findings

Sweeping the bid multiplier across its full range:

| Multiplier | Flat ROI | Segment ROI | Paced ROI | Paced − Segment | Seg exhausts | Paced exhausts |
|---|---|---|---|---|---|---|
| 0.6 | 1.089 | 1.635 | 1.644 | +0.01 | never | never |
| 0.8 | 0.804 | 1.304 | 1.296 | −0.01 | never | 23:00 |
| 1.0 | 0.652 | 1.076 | 1.084 | +0.01 | 21:00 | 22:00 |
| 1.2 | 0.518 | 0.918 | 1.155 | +0.24 | 18:00 | 20:00 |
| 1.4 | 0.461 | 0.800 | 1.167 | +0.37 | 16:00 | 20:00 |
| 1.6 | 0.433 | 0.712 | 1.158 | +0.45 | 14:00 | 19:00 |
| 1.8 | 0.413 | 0.640 | 1.129 | +0.49 | 13:00 | 19:00 |
| 2.0 | 0.392 | 0.581 | 1.110 | +0.53 | 12:00 | 18:00 |

**1. More spend made the naive bidder worse.** Raising Flat's bid from
$1.80 to $2.40 took its budget utilization from 21% to 100% — and its ROI
*fell* from 0.85 to 0.65. The additional budget bought marginal
impressions at prices that exceeded their value. Spending more of a
budget is not the same as spending it well.

**2. Optimal bidding isn't honest bidding.** Flat and Segment-aware ROI
decrease monotonically as bids rise — for them, cheaper is always better.
Paced is non-monotonic: it dips to 1.084 at 1.0× and peaks at **1.167
around 1.4×**. Slight overbidding combined with throttling beats bidding
true value, because the throttle converts raw aggression into selective
aggression. It buys hard when inventory is good and holds back otherwise.

**3. Pacing is worthless until it's decisive.** Below 1.0× no budget
binds and pacing is statistically indistinguishable from plain
segment-awareness. From 1.2× the gap opens and never closes, reaching
+0.53 at 2.0× — where Segment-aware loses 42¢ on the dollar and Paced
still clears break-even. Budget management only matters once the budget
is actually a constraint.

**4. High ROI can mean an unspent budget.** At 0.6× every strategy looks
efficient (Segment-aware hits 1.64) while leaving three-quarters of the
budget unspent. A metrics table showing ROI alone would make 0.6× look
optimal. It isn't — an advertiser wants maximum total value within
budget, not the best ratio on a fraction of it. This is why utilization
sits directly beside ROI in the summary.

## The strategies

| Strategy | Behavior |
|---|---|
| **Flat** | Constant $2.40 bid on everything. Ignores segment, device, hour. |
| **Segment-aware** | Estimates value from segment × device × hour, bids that estimate with ±20% noise. |
| **Paced** | Segment-aware, plus throttling by expected-vs-actual spend ratio (clamped 0.5–1.5) against a daypart-weighted schedule. |

## How auctions resolve

Second-price: the highest bidder wins but pays the runner-up's bid plus
one cent. Bids below the publisher's floor are discarded; a lone
qualifying bidder pays the floor exactly. If nothing clears, no
impression is sold.

Second-price makes truthful bidding optimal — you can't overpay for what
you win — which is why the interesting problem is *estimating value
accurately* rather than bidding low and hoping.

> **Note:** the industry largely moved to first-price auctions around
> 2019, where you pay what you bid. That change made *bid shading*
> necessary — deliberately bidding below your true value. Adding a
> first-price mode is the most natural extension of this project, and
> Finding #2 above hints at why: once the auction rules change, the
> optimal relationship between value and bid changes with them.

## What's real and what isn't

**Simulated:** bid requests, competing bidders, auction outcomes. No real
auction data was used — competing bids are the most commercially
sensitive number in the industry, and no public dataset contains them.

**Calibrated to published benchmarks:** CPM ranges, floor prices by
inventory quality, hourly traffic distribution, open-exchange win rates.

The upside of full simulation is that ground truth is known. With real
data you never observe the counterfactual, so you can't tell whether a
strategy found value or got lucky. Here, every strategy can be scored
against what each impression was actually worth.

## Stack

Next.js (App Router) · TypeScript · Tailwind · Recharts

50,000 requests resolve in ~40ms, so slider interaction re-runs the full
simulation instantly. Runs are deterministic — the same seed produces
identical output every time.

## Structure
/lib
types.ts domain models; enforces bidder information asymmetry
config.ts segments, devices, daypart curve, floor ranges
random.ts mulberry32 PRNG + weighted sampling
generator.ts synthetic bid request stream
auction.ts second-price resolution
bidders.ts three strategies + background bidders
simulate.ts main loop + metrics
/app
page.tsx slider, charts, summary table

## Running locally

```bash
npm install
npm run dev
```

Tuning lives in `lib/config.ts` — segment values, floor ranges, budgets,
and background bidder bands are all in one object.

## Next steps

- First-price auctions with bid shading
- Value estimator trained on the Criteo CTR dataset instead of a
  hardcoded prior
- Viewability modeling — roughly 30% of paid impressions are never
  actually seen, so winning them delivers nothing
- Frequency capping and its effect on reach