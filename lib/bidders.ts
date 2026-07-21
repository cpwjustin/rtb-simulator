import { SIM_CONFIG, type SimConfig } from "./config";
import { mulberry32, uniform } from "./random";
import type { Bidder, BidderState, ObservableBidRequest } from "./types";

/**
 * Bidder factories. Each strategy bidder gets its own PRNG seeded from the
 * sim seed, so one bidder's draws never perturb another's — a change to one
 * strategy leaves everyone else's behavior bit-for-bit identical.
 *
 * `multiplier` is the UI slider: it scales the three strategy bidders' bids
 * (not the background field).
 */

function clamp(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x));
}

/**
 * The estimate shared by the segment-aware and paced strategies: the same
 * segment x device x hour structure the generator uses for ground truth, but
 * without the per-request noise term — plus the strategy's own +/-20% error,
 * so it's directionally right and reliably imperfect.
 */
function estimateValue(
  request: ObservableBidRequest,
  rand: () => number,
  config: SimConfig
): number {
  const structural =
    config.segments[request.segment].baseValue *
    config.devices[request.device].valueMultiplier *
    config.hourValueCurve[request.hour];
  const n = config.strategies.estimateNoise;
  return structural * uniform(rand, 1 - n, 1 + n);
}

/** Strategy 1: constant bid on everything, blind to context. */
export function createFlatBidder(
  multiplier: number,
  config: SimConfig = SIM_CONFIG
): Bidder {
  const { budget, flatBid } = config.strategies;
  return {
    id: "flat",
    name: "Flat",
    budget,
    computeBid: (_request, state) =>
      state.spent < budget ? flatBid * multiplier : null,
  };
}

/** Strategy 2: bids its noisy estimate of impression value. */
export function createSegmentBidder(
  multiplier: number,
  seed: number,
  config: SimConfig = SIM_CONFIG
): Bidder {
  const rand = mulberry32(seed);
  const { budget } = config.strategies;
  return {
    id: "segment",
    name: "Segment-aware",
    budget,
    computeBid: (request, state) =>
      state.spent < budget
        ? estimateValue(request, rand, config) * multiplier
        : null,
  };
}

/**
 * Strategy 3: segment-aware estimate, throttled to track the daypart curve.
 * If spend is running ahead of the expected schedule the bid is scaled down,
 * if behind, scaled up — clamped so pacing nudges rather than dominates.
 */
export function createPacedBidder(
  multiplier: number,
  seed: number,
  config: SimConfig = SIM_CONFIG
): Bidder {
  const rand = mulberry32(seed);
  const { budget, pacingClamp } = config.strategies;

  // Expected cumulative share of daily spend through the end of each hour,
  // proportional to request volume.
  const curveTotal = config.daypartCurve.reduce((a, b) => a + b, 0);
  const expectedShare: number[] = [];
  let acc = 0;
  for (const w of config.daypartCurve) {
    acc += w;
    expectedShare.push(acc / curveTotal);
  }

  return {
    id: "paced",
    name: "Paced",
    budget,
    computeBid: (request, state) => {
      if (state.spent >= budget) return null;
      const actualRatio = state.spent / budget;
      const throttle =
        actualRatio === 0
          ? pacingClamp[1]
          : clamp(
              expectedShare[request.hour] / actualRatio,
              pacingClamp[0],
              pacingClamp[1]
            );
      return estimateValue(request, rand, config) * throttle * multiplier;
    },
  };
}

/**
 * Background field: `count` bidders that each join a random subset of
 * auctions with a uniform bid from their own band. Bands slide upward across
 * the configured range so the field covers cheap and premium inventory.
 */
export function createBackgroundBidders(
  seed: number,
  config: SimConfig = SIM_CONFIG
): Bidder[] {
  const { count, budget, participation, bidRange } = config.backgroundBidders;
  const span = bidRange[1] - bidRange[0];
  const bandWidth = span * 0.5;

  return Array.from({ length: count }, (_, i) => {
    const rand = mulberry32(seed + i * 7919);
    const lo = bidRange[0] + (i / Math.max(count - 1, 1)) * (span - bandWidth);
    const hi = lo + bandWidth;
    return {
      id: `bg-${i + 1}`,
      name: `Background ${i + 1}`,
      budget,
      computeBid: (_request: ObservableBidRequest, state: BidderState) => {
        if (state.spent >= budget) return null;
        if (rand() > participation) return null;
        return uniform(rand, lo, hi);
      },
    };
  });
}
