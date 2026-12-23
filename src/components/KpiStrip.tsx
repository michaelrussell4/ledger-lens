import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Percent,
  PiggyBank,
  Repeat,
} from 'lucide-react';
import type { KpiSummary } from '../types/ledger';
import { formatCurrency, formatPercent } from '../utils/format';

interface KpiStripProps {
  kpis: KpiSummary;
  onInspectAnomalies: () => void;
}

export function KpiStrip({ kpis, onInspectAnomalies }: KpiStripProps) {
  const cards = [
    {
      label: 'Total Income',
      value: formatCurrency(kpis.totalIncome),
      sub: 'Excl. transfers',
      icon: ArrowUpRight,
      tone: 'var(--emerald)',
      bg: 'var(--emerald-soft)',
    },
    {
      label: 'Total Expenses',
      value: formatCurrency(kpis.totalExpenses),
      sub: 'Excl. transfers',
      icon: ArrowDownRight,
      tone: 'var(--ink-muted)',
      bg: 'var(--surface-subtle)',
    },
    {
      label: 'Net Savings',
      value: formatCurrency(kpis.netSavings, { signed: true }),
      sub: kpis.netSavings >= 0 ? 'Positive cash flow' : 'Net deficit',
      icon: PiggyBank,
      tone: kpis.netSavings >= 0 ? 'var(--emerald)' : 'var(--rose)',
      bg: kpis.netSavings >= 0 ? 'var(--emerald-soft)' : 'var(--rose-soft)',
    },
    {
      label: 'Savings Rate',
      value: formatPercent(kpis.savingsRate),
      sub: 'Net ÷ Income',
      icon: Percent,
      tone: kpis.savingsRate >= 20 ? 'var(--emerald)' : kpis.savingsRate >= 0 ? 'var(--steel)' : 'var(--rose)',
      bg: kpis.savingsRate >= 20 ? 'var(--emerald-soft)' : kpis.savingsRate >= 0 ? 'var(--steel-soft)' : 'var(--rose-soft)',
    },
    {
      label: 'Recurring Burn',
      value: `${formatCurrency(kpis.recurringMonthlyBurn)}`,
      sub: 'Per month est.',
      icon: Repeat,
      tone: 'var(--steel)',
      bg: 'var(--steel-soft)',
    },
    {
      label: 'Flagged Anomalies',
      value: String(kpis.anomalyCount),
      sub: kpis.anomalyCount > 0 ? 'Review hikes & dupes →' : 'All clear',
      icon: AlertTriangle,
      tone: kpis.anomalyCount > 0 ? 'var(--rose)' : 'var(--emerald)',
      bg: kpis.anomalyCount > 0 ? 'var(--rose-soft)' : 'var(--emerald-soft)',
      clickable: kpis.anomalyCount > 0,
    },
  ];

  return (
    <section aria-label="Key financial metrics" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {cards.map((card) => {
        const Icon = card.icon;
        const inner = (
          <>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-subtle)' }}>
                {card.label}
              </span>
              <span
                className="inline-flex h-6 w-6 items-center justify-center rounded-md"
                style={{ backgroundColor: card.bg, color: card.tone }}
              >
                <Icon className="h-3.5 w-3.5" />
              </span>
            </div>
            <div
              className="font-mono-num mt-2 text-lg font-semibold tracking-tight sm:text-[19px]"
              style={{
                color: card.label === 'Flagged Anomalies' && kpis.anomalyCount > 0 ? 'var(--rose)' : card.label === 'Net Savings' ? card.tone : 'var(--ink)',
              }}
            >
              {card.value}
            </div>
            <div className="mt-1 text-[11px]" style={{ color: card.clickable ? 'var(--rose)' : 'var(--ink-subtle)' }}>
              {card.sub}
            </div>
          </>
        );

        if (card.clickable) {
          return (
            <button
              key={card.label}
              type="button"
              onClick={onInspectAnomalies}
              className="panel flex cursor-pointer flex-col justify-between p-3.5 text-left transition-colors hover:border-[var(--rose-border)]"
              style={{ borderColor: 'var(--rose-border)' }}
            >
              {inner}
            </button>
          );
        }

        return (
          <div key={card.label} className="panel flex flex-col justify-between p-3.5">
            {inner}
          </div>
        );
      })}
    </section>
  );
}
