/**
 * Domain models for the RTB auction simulator.
 *
 * Unit convention: every price in the system (bids, floors, clearing prices,
 * true values) is expressed in CPM dollars — dollars per 1000 impressions.
 * Winning a single impression therefore costs `clearingPrice / 1000` against
 * a bidder's budget, and eCPM = spent / impressions * 1000 recovers the
 * familiar number.
 */

export type Segment = "returning" | "engaged" | "casual" | "unknown";

export type Device = "desktop" | "mobile" | "tablet";

export interface BidRequest {
  id: number;
  segment: Segment;
  device: Device;
  /** Hour of day, 0–23. */
  hour: number;
  /** Publisher floor in CPM dollars. Bids below this are filtered out. */
  floorPrice: number;
  /**
   * Ground-truth value of this impression in CPM dollars. Known only to the
   * simulator, never to bidders — used to score strategies on ROI.
   */
  trueValue: number;
}

/**
 * What a bidder is allowed to see. Excluding `trueValue` at the type level
 * means a strategy that tries to cheat won't compile.
 */
export type ObservableBidRequest = Omit<BidRequest, "trueValue">;

/** Mutable per-bidder state threaded through the simulation loop. */
export interface BidderState {
  /** Dollars spent so far (per-impression dollars, not CPM). */
  spent: number;
  /** Impressions won so far. */
  wins: number;
  /** Auctions this bidder submitted a bid into (whether or not it cleared). */
  bidsSubmitted: number;
  /** Ground-truth value acquired so far, in dollars. */
  valueAcquired: number;
  /** Dollars spent in each hour of the day, index 0–23. */
  spendByHour: number[];
  /** Hour (0–23) the budget ran out, or null if it lasted the day. */
  exhaustionHour: number | null;
}

export interface Bidder {
  id: string;
  name: string;
  /** Total dollars available for the day. Bidding stops when exhausted. */
  budget: number;
  /**
   * Return a bid in CPM dollars, or null to sit the auction out.
   * Receives its own state so strategies like pacing can react to spend.
   */
  computeBid(request: ObservableBidRequest, state: BidderState): number | null;
}

export interface Bid {
  bidderId: string;
  /** CPM dollars. */
  price: number;
}

export interface AuctionResult {
  winnerId: string;
  /** Price paid, in CPM dollars: max(second bid, floor) + $0.01. */
  clearingPrice: number;
}

/** Final scorecard for one bidder. */
export interface BidderMetrics {
  bidderId: string;
  name: string;
  impressions: number;
  /** Total dollars spent. */
  spent: number;
  /** Impressions won / auctions entered. */
  winRate: number;
  /** spent / impressions * 1000. */
  ecpm: number;
  /** valueAcquired / spent — the headline strategy score. */
  roi: number;
  /** spent / budget. */
  budgetUtilization: number;
  /** Hour (0–23) the budget ran out, or null if it lasted the day. */
  exhaustionHour: number | null;
  /** Cumulative dollars spent by end of each hour, for the pacing chart. */
  cumulativeSpendByHour: number[];
}

export interface SimulationResult {
  totalRequests: number;
  metrics: BidderMetrics[];
}
