import { useState } from 'react';
import type { SankeyData } from '../analytics/cashflow';
import { formatCurrency, formatPercent } from '../utils/format';

interface SankeyChartProps {
  data: SankeyData;
}

interface PositionedNode {
  id: string;
  label: string;
  value: number;
  color: string;
  y: number;
  h: number;
}

function ribbonPath(
  x0: number,
  y0Top: number,
  y0Bot: number,
  x1: number,
  y1Top: number,
  y1Bot: number
): string {
  const mx = (x0 + x1) / 2;
  return [
    `M ${x0} ${y0Top}`,
    `C ${mx} ${y0Top}, ${mx} ${y1Top}, ${x1} ${y1Top}`,
    `L ${x1} ${y1Bot}`,
    `C ${mx} ${y1Bot}, ${mx} ${y0Bot}, ${x0} ${y0Bot}`,
    'Z',
  ].join(' ');
}

export function SankeyChart({ data }: SankeyChartProps) {
  const [hoverId, setHoverId] = useState<string | null>(null);

  const hasFlow = data.sources.length > 0 && data.targets.length > 0 && data.totalInflow > 0;
  if (!hasFlow) {
    return (
      <div className="panel flex h-[320px] items-center justify-center p-6 text-sm" style={{ color: 'var(--ink-subtle)' }}>
        Import both income and expense transactions to render the Sankey cash-flow diagram.
      </div>
    );
  }

  const width = 680;
  const height = 286;
  const padT = 18;
  const padB = 18;
  const usableH = height - padT - padB;
  const nodeW = 12;

  const xLeft = 148;
  const xMid = width / 2 - nodeW / 2;
  const xRight = width - 178;

  const sourceGap = 10;
  const targetGap = 7;

  const sourceTotal = data.sources.reduce((s, n) => s + n.value, 0);
  const targetTotal = data.targets.reduce((s, n) => s + n.value, 0);
  const scaleBase = Math.max(sourceTotal, targetTotal, 1);

  const maxSrcH = usableH - Math.max(0, data.sources.length - 1) * sourceGap;
  const maxTgtH = usableH - Math.max(0, data.targets.length - 1) * targetGap;

  let curY = padT;
  const srcNodes: PositionedNode[] = data.sources.map((s) => {
    const h = Math.max(10, (s.value / scaleBase) * maxSrcH);
    const node = { ...s, y: curY, h };
    curY += h + sourceGap;
    return node;
  });
  const totalSrcSpan = srcNodes.length > 0 ? curY - sourceGap - padT : 0;
  const srcOffset = (usableH - totalSrcSpan) / 2;
  srcNodes.forEach((n) => (n.y += srcOffset));

  curY = padT;
  const tgtNodes: PositionedNode[] = data.targets.map((t) => {
    const h = Math.max(8, (t.value / scaleBase) * maxTgtH);
    const node = { ...t, y: curY, h };
    curY += h + targetGap;
    return node;
  });
  const totalTgtSpan = tgtNodes.length > 0 ? curY - targetGap - padT : 0;
  const tgtOffset = (usableH - totalTgtSpan) / 2;
  tgtNodes.forEach((n) => (n.y += tgtOffset));

  const midH = Math.max(totalSrcSpan, totalTgtSpan, 40);
  const midY = padT + (usableH - midH) / 2;

  // Compute ribbon attachment slices along middle node
  const midSrcTotal = srcNodes.reduce((s, n) => s + n.value, 0);
  const midTgtTotal = tgtNodes.reduce((s, n) => s + n.value, 0);
  const midLeftSpan = Math.min(midH, (midSrcTotal / scaleBase) * midH);
  const midRightSpan = Math.min(midH, (midTgtTotal / scaleBase) * midH);

  let midLeftCursor = midY + (midH - midLeftSpan) / 2;
  const leftLinks = srcNodes.map((n) => {
    const slice = (n.value / midSrcTotal) * midLeftSpan;
    const link = {
      node: n,
      d: ribbonPath(xLeft + nodeW, n.y, n.y + n.h, xMid, midLeftCursor, midLeftCursor + slice),
    };
    midLeftCursor += slice;
    return link;
  });

  let midRightCursor = midY + (midH - midRightSpan) / 2;
  const rightLinks = tgtNodes.map((n) => {
    const slice = (n.value / midTgtTotal) * midRightSpan;
    const link = {
      node: n,
      d: ribbonPath(xMid + nodeW, midRightCursor, midRightCursor + slice, xRight, n.y, n.y + n.h),
    };
    midRightCursor += slice;
    return link;
  });

  const hoveredItem =
    hoverId === 'mid'
      ? { label: 'Total Income Pool', value: data.totalInflow, pct: 100, color: '#059669' }
      : [...srcNodes, ...tgtNodes]
          .filter((n) => n.id === hoverId)
          .map((n) => ({
            label: n.label,
            value: n.value,
            pct: data.totalInflow > 0 ? (n.value / data.totalInflow) * 100 : 0,
            color: n.color,
          }))[0] ?? null;

  return (
    <div className="panel flex flex-col p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
            Cash-Flow Sankey
          </h2>
          <p className="text-xs" style={{ color: 'var(--ink-subtle)' }}>
            Income sources → category buckets &amp; net savings
          </p>
        </div>
        {hoveredItem ? (
          <div
            className="font-mono-num inline-flex items-center gap-2 rounded-md border px-2.5 py-1 text-[11px] font-medium"
            style={{
              backgroundColor: 'var(--surface-subtle)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink)',
            }}
          >
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: hoveredItem.color }} />
            <span>{hoveredItem.label}:</span>
            <span>{formatCurrency(hoveredItem.value)}</span>
            <span style={{ color: 'var(--ink-subtle)' }}>({formatPercent(hoveredItem.pct)})</span>
          </div>
        ) : (
          <span className="font-mono-num text-[11px]" style={{ color: 'var(--ink-subtle)' }}>
            Hover any ribbon to inspect
          </span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full overflow-visible"
        role="img"
        aria-label="Sankey diagram showing income sources flowing to spending categories and net savings"
        onMouseLeave={() => setHoverId(null)}
      >
        {/* Left ribbons */}
        {leftLinks.map(({ node, d }) => {
          const dimmed = hoverId !== null && hoverId !== node.id && hoverId !== 'mid';
          return (
            <path
              key={`ll-${node.id}`}
              d={d}
              fill={node.color}
              opacity={dimmed ? 0.08 : hoverId === node.id ? 0.58 : 0.28}
              style={{ transition: 'opacity 140ms ease', cursor: 'pointer' }}
              onMouseEnter={() => setHoverId(node.id)}
            />
          );
        })}

        {/* Right ribbons */}
        {rightLinks.map(({ node, d }) => {
          const dimmed = hoverId !== null && hoverId !== node.id && hoverId !== 'mid';
          return (
            <path
              key={`rl-${node.id}`}
              d={d}
              fill={node.color}
              opacity={dimmed ? 0.08 : hoverId === node.id ? 0.62 : 0.3}
              style={{ transition: 'opacity 140ms ease', cursor: 'pointer' }}
              onMouseEnter={() => setHoverId(node.id)}
            />
          );
        })}

        {/* Source nodes */}
        {srcNodes.map((n) => (
          <g key={n.id} style={{ cursor: 'pointer' }} onMouseEnter={() => setHoverId(n.id)}>
            <rect x={xLeft} y={n.y} width={nodeW} height={n.h} rx={2.5} fill={n.color} />
            <text
              x={xLeft - 8}
              y={n.y + n.h / 2 - 4}
              textAnchor="end"
              fill="var(--ink)"
              fontSize="11"
              fontWeight={hoverId === n.id ? 600 : 500}
            >
              {n.label}
            </text>
            <text
              x={xLeft - 8}
              y={n.y + n.h / 2 + 9}
              textAnchor="end"
              fill="var(--ink-subtle)"
              fontSize="10"
              className="font-mono-num"
            >
              {formatCurrency(n.value, { compact: true })}
            </text>
          </g>
        ))}

        {/* Middle Income Pool Node */}
        <g style={{ cursor: 'pointer' }} onMouseEnter={() => setHoverId('mid')}>
          <rect x={xMid} y={midY} width={nodeW} height={midH} rx={3} fill="#059669" />
          <text
            x={xMid + nodeW / 2}
            y={Math.max(10, midY - 6)}
            textAnchor="middle"
            fill="var(--ink-muted)"
            fontSize="10"
            fontWeight={600}
          >
            Income Pool · {formatCurrency(data.totalInflow, { compact: true })}
          </text>
        </g>

        {/* Target nodes */}
        {tgtNodes.map((n) => (
          <g key={n.id} style={{ cursor: 'pointer' }} onMouseEnter={() => setHoverId(n.id)}>
            <rect x={xRight} y={n.y} width={nodeW} height={n.h} rx={2.5} fill={n.color} />
            <text
              x={xRight + nodeW + 8}
              y={n.y + n.h / 2 - 2}
              textAnchor="start"
              fill="var(--ink)"
              fontSize="10.5"
              fontWeight={hoverId === n.id || n.id === 'cat-savings' ? 600 : 500}
            >
              {n.label}
            </text>
            <text
              x={xRight + nodeW + 8}
              y={n.y + n.h / 2 + 10}
              textAnchor="start"
              fill="var(--ink-subtle)"
              fontSize="9.5"
              className="font-mono-num"
            >
              {formatCurrency(n.value, { compact: true })} ·{' '}
              {data.totalInflow > 0 ? formatPercent((n.value / data.totalInflow) * 100, 0) : '0%'}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
