import { SIM_CONFIG } from "./config";
import type { AuctionResult, Bid } from "./types";

/**
 * Resolve a second-price auction.
 *
 * Bids below the floor are filtered out. The highest surviving bid wins and
 * pays max(second-highest bid, floor) + increment; if it was the only bid to
 * clear, it pays exactly the floor. Returns null when nothing clears.
 *
 * Ties go to whichever bid arrived first in the array — bid order is fixed
 * per simulation run, so resolution stays deterministic.
 */
export function runAuction(
  bids: Bid[],
  floorPrice: number,
  increment: number = SIM_CONFIG.priceIncrement
): AuctionResult | null {
  let best: Bid | null = null;
  let secondPrice = -Infinity;

  for (const bid of bids) {
    if (bid.price < floorPrice) continue;
    if (best === null || bid.price > best.price) {
      if (best !== null) secondPrice = best.price;
      best = bid;
    } else if (bid.price > secondPrice) {
      secondPrice = bid.price;
    }
  }

  if (best === null) return null;

  const clearingPrice =
    secondPrice === -Infinity
      ? floorPrice
      : Math.max(secondPrice, floorPrice) + increment;

  return { winnerId: best.bidderId, clearingPrice };
}
