import { runAuction } from "./auction";
import {
  createBackgroundBidders,
  createFlatBidder,
  createPacedBidder,
  createSegmentBidder,
} from "./bidders";
import { SIM_CONFIG, type SimConfig } from "./config";
import { generateRequests } from "./generator";
import { mulberry32 } from "./random";
import type {
  Bid,
  Bidder,
  BidderMetrics,
  BidderState,
  SimulationResult,
} from "./types";

function freshState(): BidderState {
  return {
    spent: 0,
    wins: 0,
    bidsSubmitted: 0,
    valueAcquired: 0,
    spendByHour: new Array(24).fill(0),
    exhaustionHour: null,
  };
}

/**
 * Run one full simulated day. Pure and synchronous: same multiplier + config
 * always returns the same result. The request stream and every bidder PRNG
 * are re-seeded from config.seed on each call, so runs at different
 * multipliers face an identical world.
 */
export function runSimulation(
  multiplier: number,
  config: SimConfig = SIM_CONFIG
): SimulationResult {
  const requests = generateRequests(mulberry32(config.seed), config);

  const bidders: Bidder[] = [
    createFlatBidder(multiplier, config),
    createSegmentBidder(multiplier, config.seed + 1, config),
    createPacedBidder(multiplier, config.seed + 2, config),
    ...createBackgroundBidders(config.seed + 100, config),
  ];

  const states = new Map<string, BidderState>(
    bidders.map((b) => [b.id, freshState()])
  );
  const budgets = new Map<string, number>(bidders.map((b) => [b.id, b.budget]));

  const bids: Bid[] = [];
  for (const request of requests) {
    bids.length = 0;
    for (const bidder of bidders) {
      const state = states.get(bidder.id)!;
      const price = bidder.computeBid(request, state);
      if (price === null) continue;
      state.bidsSubmitted++;
      bids.push({ bidderId: bidder.id, price });
    }

    const result = runAuction(bids, request.floorPrice, config.priceIncrement);
    if (result === null) continue;

    const state = states.get(result.winnerId)!;
    const cost = result.clearingPrice / 1000;
    state.spent += cost;
    state.wins++;
    state.valueAcquired += request.trueValue / 1000;
    state.spendByHour[request.hour] += cost;
    if (
      state.exhaustionHour === null &&
      state.spent >= budgets.get(result.winnerId)!
    ) {
      state.exhaustionHour = request.hour;
    }
  }

  const metrics: BidderMetrics[] = bidders.map((bidder) => {
    const s = states.get(bidder.id)!;
    const cumulativeSpendByHour: number[] = [];
    let acc = 0;
    for (const spend of s.spendByHour) {
      acc += spend;
      cumulativeSpendByHour.push(acc);
    }
    return {
      bidderId: bidder.id,
      name: bidder.name,
      impressions: s.wins,
      spent: s.spent,
      winRate: s.bidsSubmitted > 0 ? s.wins / s.bidsSubmitted : 0,
      ecpm: s.wins > 0 ? (s.spent / s.wins) * 1000 : 0,
      roi: s.spent > 0 ? s.valueAcquired / s.spent : 0,
      budgetUtilization: s.spent / bidder.budget,
      exhaustionHour: s.exhaustionHour,
      cumulativeSpendByHour,
    };
  });

  return { totalRequests: requests.length, metrics };
}
