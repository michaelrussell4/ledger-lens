import { useState } from 'react';
import type { MonthlyBucket } from '../types/ledger';
import { formatCurrency, formatPercent } from '../utils/format';

interface MonthlyChartProps {
  data: MonthlyBucket[];
}

export function MonthlyChart({ data }: MonthlyChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return (
      <div className="panel flex h-[320px] items-center justify-center p-6 text-sm" style={{ color: 'var(--ink-subtle)' }}>
        No monthly cash flow data for the selected filter.
      </div>
    );
  }

  const width = 680;
  const height = 286;
  const padL = 56;
  const padR = 46;
  const padT = 22;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxDollar = Math.max(
    100,
    ...data.flatMap((d) => [d.income, d.expenses])
  ) * 1.12;

  const minRate = Math.min(0, ...data.map((d) => d.savingsRate));
  const maxRate = Math.max(40, ...data.map((d) => d.savingsRate)) * 1.1;
  const rateRange = Math.max(10, maxRate - minRate);

  const slotW = plotW / data.length;
  const barW = Math.min(26, Math.max(8, slotW * 0.28));
  const gap = Math.min(6, barW * 0.24);

  const yDollar = (val: number) => padT + plotH - (Math.max(0, val) / maxDollar) * plotH;
  const yRate = (rate: number) => padT + plotH - ((rate - minRate) / rateRange) * plotH;
  const xCenter = (idx: number) => padL + slotW * idx + slotW / 2;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => maxDollar * t);
  const ratePath = data
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${xCenter(i).toFixed(1)} ${yRate(d.savingsRate).toFixed(1)}`)
    .join(' ');

  const hovered = hoveredIdx !== null ? data[hoveredIdx] : null;

  return (
    <div className="panel flex flex-col p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
            Monthly Cash Flow &amp; Savings Rate
          </h2>
          <p className="text-xs" style={{ color: 'var(--ink-subtle)' }}>
            Grouped inflows vs. outflows with net savings rate overlay
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: '#10B981' }} />
            Income
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: '#64748B' }} />
            Expenses
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-3.5 rounded-full" style={{ backgroundColor: '#0284C7' }} />
            Savings %
          </span>
        </div>
      </div>

      <div className="relative w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-auto w-full overflow-visible"
          role="img"
          aria-label="Monthly income, expense bars and savings rate line chart"
          onMouseLeave={() => setHoveredIdx(null)}
        >
          {/* Horizontal gridlines & left dollar labels */}
          {yTicks.map((tick, i) => {
            const y = yDollar(tick);
            return (
              <g key={i}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="var(--border)"
                  strokeDasharray={i === 0 ? undefined : '3 3'}
                />
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fill="var(--ink-subtle)"
                  fontSize="10"
                  className="font-mono-num"
                >
                  {formatCurrency(tick, { compact: true })}
                </text>
              </g>
            );
          })}

          {/* Right axis labels for savings rate */}
          {[minRate, (minRate + maxRate) / 2, maxRate].map((r, i) => (
            <text
              key={i}
              x={width - padR + 7}
              y={yRate(r) + 3.5}
              textAnchor="start"
              fill="var(--steel)"
              fontSize="10"
              className="font-mono-num"
            >
              {Math.round(r)}%
            </text>
          ))}

          {/* Hover band */}
          {hoveredIdx !== null && (
            <rect
              x={padL + slotW * hoveredIdx + 2}
              y={padT}
              width={slotW - 4}
              height={plotH}
              rx={4}
              fill="var(--surface-subtle)"
              opacity={0.9}
            />
          )}

          {/* Bars */}
          {data.map((d, i) => {
            const cx = xCenter(i);
            const incY = yDollar(d.income);
            const expY = yDollar(d.expenses);
            const baseY = padT + plotH;
            const active = hoveredIdx === i;
            return (
              <g key={d.month}>
                <rect
                  x={cx - barW - gap / 2}
                  y={incY}
                  width={barW}
                  height={Math.max(1, baseY - incY)}
                  rx={3}
                  fill="#10B981"
                  opacity={hoveredIdx === null || active ? 0.92 : 0.45}
                />
                <rect
                  x={cx + gap / 2}
                  y={expY}
                  width={barW}
                  height={Math.max(1, baseY - expY)}
                  rx={3}
                  fill="var(--ink-subtle)"
                  opacity={hoveredIdx === null || active ? 0.85 : 0.35}
                />
                <text
                  x={cx}
                  y={height - 10}
                  textAnchor="middle"
                  fill={active ? 'var(--ink)' : 'var(--ink-subtle)'}
                  fontSize="10.5"
                  fontWeight={active ? 600 : 400}
                >
                  {d.label}
                </text>
                {/* Invisible hit target */}
                <rect
                  x={padL + slotW * i}
                  y={padT}
                  width={slotW}
                  height={plotH + padB}
                  fill="transparent"
                  onMouseEnter={() => setHoveredIdx(i)}
                />
              </g>
            );
          })}

          {/* Savings rate line */}
          {data.length > 1 && (
            <path
              d={ratePath}
              fill="none"
              stroke="var(--steel)"
              strokeWidth={2.2}
              strokeLinejoin="round"
              strokeLinecap="round"
              pointerEvents="none"
            />
          )}

          {/* Line nodes */}
          {data.map((d, i) => (
            <circle
              key={`pt-${d.month}`}
              cx={xCenter(i)}
              cy={yRate(d.savingsRate)}
              r={hoveredIdx === i ? 5 : 3.2}
              fill="var(--surface)"
              stroke="var(--steel)"
              strokeWidth={2}
              pointerEvents="none"
            />
          ))}
        </svg>

        {/* Crisp tooltip bar below or floating */}
        {hovered && hoveredIdx !== null && (
          <div
            className="pointer-events-none absolute top-1 z-10 min-w-[180px] rounded-lg border px-3 py-2 text-xs shadow-md"
            style={{
              backgroundColor: 'var(--surface-elevated)',
              borderColor: 'var(--border-strong)',
              left: hoveredIdx > data.length / 2 ? '12px' : undefined,
              right: hoveredIdx <= data.length / 2 ? '12px' : undefined,
            }}
          >
            <div className="mb-1 flex items-center justify-between gap-4 font-semibold" style={{ color: 'var(--ink)' }}>
              <span>{hovered.label}</span>
              <span className="font-mono-num" style={{ color: 'var(--steel)' }}>
                {formatPercent(hovered.savingsRate)}
              </span>
            </div>
            <div className="space-y-0.5 font-mono-num text-[11px]">
              <div className="flex justify-between gap-4">
                <span style={{ color: 'var(--ink-subtle)' }}>Income</span>
                <span style={{ color: 'var(--emerald)' }}>{formatCurrency(hovered.income)}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span style={{ color: 'var(--ink-subtle)' }}>Expenses</span>
                <span style={{ color: 'var(--ink)' }}>{formatCurrency(hovered.expenses)}</span>
              </div>
              <div className="flex justify-between gap-4 border-t pt-0.5" style={{ borderColor: 'var(--border)' }}>
                <span style={{ color: 'var(--ink-subtle)' }}>Net</span>
                <span style={{ color: hovered.net >= 0 ? 'var(--emerald)' : 'var(--rose)' }}>
                  {formatCurrency(hovered.net, { signed: true })}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
