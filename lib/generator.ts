import { SIM_CONFIG, type SimConfig } from "./config";
import { uniform, weightedIndex, type Rand } from "./random";
import type { BidRequest, Device, Segment } from "./types";

/**
 * Generate the day's synthetic bid request stream, in hour order.
 *
 * All randomness comes from the caller-supplied `rand`, so the same seed
 * always yields the identical stream. Requests are allocated to hours by
 * cumulative rounding of the daypart curve, which guarantees the counts sum
 * exactly to `totalRequests`.
 */
export function generateRequests(
  rand: Rand,
  config: SimConfig = SIM_CONFIG
): BidRequest[] {
  const segmentNames = Object.keys(config.segments) as Segment[];
  const deviceNames = Object.keys(config.devices) as Device[];
  const segmentWeights = segmentNames.map((s) => config.segments[s].weight);
  const deviceWeights = deviceNames.map((d) => config.devices[d].weight);

  const curveTotal = config.daypartCurve.reduce((a, b) => a + b, 0);
  const requests: BidRequest[] = [];
  let assigned = 0;
  let cumWeight = 0;
  let id = 0;

  for (let hour = 0; hour < 24; hour++) {
    cumWeight += config.daypartCurve[hour];
    const target = Math.round((cumWeight / curveTotal) * config.totalRequests);
    const count = target - assigned;
    assigned = target;

    for (let i = 0; i < count; i++) {
      const segment = segmentNames[weightedIndex(rand, segmentWeights)];
      const device = deviceNames[weightedIndex(rand, deviceWeights)];
      const seg = config.segments[segment];
      const floorPrice = uniform(rand, seg.floorRange[0], seg.floorRange[1]);
      const noise = uniform(
        rand,
        1 - config.trueValueNoise,
        1 + config.trueValueNoise
      );
      const trueValue =
        seg.baseValue *
        config.devices[device].valueMultiplier *
        config.hourValueCurve[hour] *
        noise;

      requests.push({ id: id++, segment, device, hour, floorPrice, trueValue });
    }
  }

  return requests;
}
