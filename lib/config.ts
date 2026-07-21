import type { Device, Segment } from "./types";

/**
 * All tunable numbers live in this one object. Prices are CPM dollars.
 *
 * Rough calibration at 50k requests: an average impression is worth ~$1.8 CPM,
 * so a perfectly-informed bidder winning a third of the day would spend around
 * $30. Strategy budgets are set near that so budget management actually binds.
 */
export const SIM_CONFIG = {
  totalRequests: 50_000,
  seed: 1130,

  /**
   * Relative request volume per hour 0–23. Low overnight, climbing through
   * the workday, peaking at 20:00 (index 20).
   */
  daypartCurve: [
    0.25, 0.18, 0.14, 0.12, 0.12, 0.15, 0.25, 0.45,
    0.65, 0.75, 0.8, 0.85, 0.9, 0.85, 0.8, 0.8,
    0.85, 0.95, 1.1, 1.25, 1.35, 1.2, 0.85, 0.5,
  ],

  /**
   * Audience segments. `weight` is the share of traffic, `baseValue` the
   * ground-truth CPM before device/hour multipliers, and `floorRange` the
   * uniform range publishers set floors in — pricier floors guard pricier
   * audiences.
   */
  segments: {
    // Floors are deliberately low enough that the flat bidder ($1.80) can
    // clear them on premium inventory — it should lose on efficiency (paying
    // the same for good and bad impressions), not by being priced out of the
    // game entirely. Stricter alternative for A/B once the sim runs:
    //   returning: { weight: 0.1, baseValue: 6.0, floorRange: [1.0, 3.0] },
    returning: { weight: 0.1, baseValue: 6.0, floorRange: [0.8, 2.0] },
    engaged: { weight: 0.2, baseValue: 3.5, floorRange: [0.8, 2.0] },
    casual: { weight: 0.35, baseValue: 1.6, floorRange: [0.4, 1.2] },
    unknown: { weight: 0.35, baseValue: 0.7, floorRange: [0.2, 0.8] },
  } satisfies Record<
    Segment,
    { weight: number; baseValue: number; floorRange: [number, number] }
  >,

  devices: {
    desktop: { weight: 0.35, valueMultiplier: 1.15 },
    mobile: { weight: 0.55, valueMultiplier: 1.0 },
    tablet: { weight: 0.1, valueMultiplier: 0.85 },
  } satisfies Record<Device, { weight: number; valueMultiplier: number }>,

  /**
   * Hour-of-day multiplier on impression value (0–23). Evenings convert
   * better; the small overnight discount keeps 3am inventory cheap.
   */
  hourValueCurve: [
    0.85, 0.8, 0.8, 0.8, 0.8, 0.85, 0.9, 0.95,
    1.0, 1.0, 1.0, 1.0, 1.05, 1.05, 1.0, 1.0,
    1.0, 1.05, 1.1, 1.15, 1.15, 1.1, 1.0, 0.9,
  ],

  /**
   * Multiplicative noise on ground-truth value: trueValue is scaled by a
   * uniform draw from [1 - x, 1 + x]. Two identical-looking requests are
   * not worth identical amounts.
   */
  trueValueNoise: 0.35,

  /** Second-price increment added to the clearing price, in CPM dollars. */
  priceIncrement: 0.01,

  strategies: {
    /** Shared daily budget for the three strategy bidders, in dollars. */
    budget: 30,
    /**
     * Flat bidder's constant CPM bid. Calibrated so flat exhausts its budget
     * (~100% utilization) like the other strategies — the comparison then
     * isolates strategy, not spend level. Original value, which left ~60% of
     * the budget unspent: flatBid: 1.8,
     */
    flatBid: 2.4,
    /** Segment-aware estimate error: ±20% uniform noise. */
    estimateNoise: 0.2,
    /** Paced bidder's throttle multiplier is clamped to this range. */
    pacingClamp: [0.5, 1.5] as [number, number],
  },

  /**
   * Background bidders keep auctions contested. Each bids a uniform draw
   * from its range on a random subset of requests.
   */
  backgroundBidders: {
    count: 4,
    budget: 45,
    /** Probability a background bidder participates in a given auction. */
    participation: 0.6,
    /** CPM bid range; each bidder gets its own sub-range within this. */
    bidRange: [0.3, 3.5] as [number, number],
  },
} as const;

export type SimConfig = typeof SIM_CONFIG;
