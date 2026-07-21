"use client";

import { useMemo, useState } from "react";
import {
  CartesianGrid,
  LabelList,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { runSimulation } from "@/lib/simulate";
import type { BidderMetrics } from "@/lib/types";

// Paced gets the one saturated color; Flat and Segment-aware are muted so the
// eye lands on the strategy that wins.
const STRATEGY_COLORS: Record<string, string> = {
  flat: "#6b7280",
  segment: "#c2410c",
  paced: "#2563eb",
};

const STRATEGY_LABEL_POSITIONS: Record<string, "right" | "top" | "bottom"> = {
  flat: "right",
  segment: "top",
  paced: "bottom",
};

const GRID = "#e5e7eb";
const AXIS = "#9ca3af";
const TICK = { fill: "#6b7280", fontSize: 12 };

const money = (v: number) => `$${v.toFixed(2)}`;
const pct = (v: number) => `${(v * 100).toFixed(1)}%`;

export default function Home() {
  const [multiplier, setMultiplier] = useState(1.0);

  const result = useMemo(() => runSimulation(multiplier), [multiplier]);
  const strategies = result.metrics.filter((m) => m.bidderId in STRATEGY_COLORS);

  const spendData = Array.from({ length: 24 }, (_, hour) => {
    const row: Record<string, number> = { hour };
    for (const m of strategies) row[m.name] = m.cumulativeSpendByHour[hour];
    return row;
  });

  return (
    <main className="mx-auto w-full max-w-3xl px-6 py-10 text-gray-900">
      <header className="mb-8">
        <h1 className="text-2xl font-semibold">RTB Auction Simulator</h1>
        <p className="mt-2 text-sm text-gray-600">
          Three bidding strategies compete in 50,000 second-price auctions over
          a simulated day, scored on ROI against hidden ground-truth impression
          values. The multiplier scales every strategy&apos;s bids, trading
          cheap-but-scarce wins against aggressive overspending.
        </p>
      </header>

      <section className="mb-10">
        <div className="flex items-center gap-4">
          <label htmlFor="multiplier" className="text-sm font-medium">
            Bid multiplier
          </label>
          <input
            id="multiplier"
            type="range"
            min={0.5}
            max={2.0}
            step={0.05}
            value={multiplier}
            onChange={(e) => setMultiplier(Number(e.target.value))}
            className="flex-1 accent-blue-600"
          />
          <span className="w-14 text-right font-mono text-sm tabular-nums">
            {multiplier.toFixed(2)}×
          </span>
        </div>
        <p className="mt-2 text-xs text-gray-500">
          Below 1.0× budgets don&apos;t bind and pacing is irrelevant. Above
          1.2× it becomes decisive.
        </p>
      </section>

      <section className="mb-10">
        <h2 className="mb-1 text-sm font-semibold">Cumulative spend by hour</h2>
        <p className="mb-3 text-xs text-gray-500">
          Flatlines mean an exhausted budget — money that missed the evening
          peak.
        </p>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={spendData}
              margin={{ top: 4, right: 8, left: 0, bottom: 0 }}
            >
              <CartesianGrid stroke={GRID} vertical={false} />
              <XAxis
                dataKey="hour"
                stroke={AXIS}
                tick={TICK}
                tickLine={false}
                ticks={[0, 4, 8, 12, 16, 20, 23]}
              />
              <YAxis
                stroke={AXIS}
                tick={TICK}
                tickLine={false}
                tickFormatter={(v: number) => `$${v.toFixed(0)}`}
                width={44}
              />
              <Tooltip
                formatter={(value) => money(Number(value))}
                labelFormatter={(hour) => `${hour}:00`}
                contentStyle={{
                  border: `1px solid ${GRID}`,
                  borderRadius: 6,
                  fontSize: 12,
                }}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              {strategies.map((m) => (
                <Line
                  key={m.bidderId}
                  dataKey={m.name}
                  stroke={STRATEGY_COLORS[m.bidderId]}
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="mb-10">
        <h2 className="mb-1 text-sm font-semibold">Win rate vs eCPM</h2>
        <p className="mb-3 text-xs text-gray-500">
          Down-right is cheap, plentiful inventory; up-left is selective,
          expensive inventory.
        </p>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 20, right: 100, left: 0, bottom: 4 }}>
              <CartesianGrid stroke={GRID} />
              <XAxis
                type="number"
                dataKey="winRate"
                name="Win rate"
                domain={[0, "auto"]}
                stroke={AXIS}
                tick={TICK}
                tickLine={false}
                tickFormatter={(v: number) => `${(v * 100).toFixed(0)}%`}
                label={{
                  value: "Win rate",
                  position: "insideBottom",
                  offset: -2,
                  fontSize: 12,
                  fill: "#6b7280",
                }}
              />
              <YAxis
                type="number"
                dataKey="ecpm"
                name="eCPM"
                domain={[0, "auto"]}
                stroke={AXIS}
                tick={TICK}
                tickLine={false}
                tickFormatter={(v: number) => `$${v.toFixed(0)}`}
                width={44}
                label={{
                  value: "eCPM",
                  angle: -90,
                  position: "insideLeft",
                  fontSize: 12,
                  fill: "#6b7280",
                }}
              />
              <Tooltip
                formatter={(value, name) =>
                  name === "Win rate" ? pct(Number(value)) : money(Number(value))
                }
                contentStyle={{
                  border: `1px solid ${GRID}`,
                  borderRadius: 6,
                  fontSize: 12,
                }}
              />
              {strategies.map((m) => (
                <Scatter
                  key={m.bidderId}
                  data={[m]}
                  fill={STRATEGY_COLORS[m.bidderId]}
                  isAnimationActive={false}
                >
                  {/* Fixed distinct positions: Segment-aware and Paced sit on
                      nearly the same point at 1.0x, so shared positioning
                      would overprint their labels. */}
                  <LabelList
                    dataKey="name"
                    position={STRATEGY_LABEL_POSITIONS[m.bidderId]}
                    offset={10}
                    style={{ fontSize: 12, fill: "#374151" }}
                  />
                </Scatter>
              ))}
            </ScatterChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold">Summary</h2>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm tabular-nums">
            <thead>
              <tr className="border-b border-gray-300 text-left text-xs text-gray-500">
                <th className="py-2 pr-4 font-medium">Strategy</th>
                <th className="py-2 pr-4 text-right font-medium">Impressions</th>
                <th className="py-2 pr-4 text-right font-medium">Spent</th>
                <th className="py-2 pr-4 text-right font-medium">Win rate</th>
                <th className="py-2 pr-4 text-right font-medium">eCPM</th>
                <th className="bg-blue-50/60 py-2 pr-4 text-right font-medium">
                  ROI
                </th>
                <th className="py-2 pr-4 text-right font-medium">Utilization</th>
                <th className="py-2 text-right font-medium">Exhausted at</th>
              </tr>
            </thead>
            <tbody>
              {strategies.map((m: BidderMetrics) => (
                <tr key={m.bidderId} className="border-b border-gray-200">
                  <td className="py-2 pr-4">
                    <span
                      className="mr-2 inline-block h-2.5 w-2.5 rounded-full align-baseline"
                      style={{ backgroundColor: STRATEGY_COLORS[m.bidderId] }}
                    />
                    {m.name}
                  </td>
                  <td className="py-2 pr-4 text-right">
                    {m.impressions.toLocaleString()}
                  </td>
                  <td className="py-2 pr-4 text-right">{money(m.spent)}</td>
                  <td className="py-2 pr-4 text-right">{pct(m.winRate)}</td>
                  <td className="py-2 pr-4 text-right">{money(m.ecpm)}</td>
                  <td className="bg-blue-50/60 py-2 pr-4 text-right text-base font-semibold">
                    {m.roi.toFixed(2)}
                  </td>
                  <td className="py-2 pr-4 text-right">
                    {pct(m.budgetUtilization)}
                  </td>
                  <td className="py-2 text-right">
                    {m.exhaustionHour === null ? "—" : `${m.exhaustionHour}:00`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-gray-500">
          ROI is value acquired per dollar spent, against ground truth. Read it
          next to utilization: high ROI on low utilization means efficiency on
          money that never entered the market.
        </p>
      </section>
    </main>
  );
}
