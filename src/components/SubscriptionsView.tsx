import { AlertTriangle, CalendarClock, Copy, Repeat, Trash2, TrendingUp } from 'lucide-react';
import type { AnomalyFlag, RecurringItem } from '../types/ledger';
import { getCategoryColor, getCategoryLabel } from '../data/categories';
import { formatCurrency, formatDateShort, formatPercent } from '../utils/format';

interface SubscriptionsViewProps {
  recurring: RecurringItem[];
  anomalies: AnomalyFlag[];
  monthlyBurn: number;
  annualizedTotal: number;
  onRemoveTransaction: (id: string) => void;
}

export function SubscriptionsView({
  recurring,
  anomalies,
  monthlyBurn,
  annualizedTotal,
  onRemoveTransaction,
}: SubscriptionsViewProps) {
  const priceHikes = anomalies.filter((a) => a.type === 'price-hike');
  const duplicates = anomalies.filter((a) => a.type === 'duplicate');

  return (
    <div className="space-y-4">
      {/* Top summary row */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="panel p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-subtle)' }}>
            Recurring Merchants
          </div>
          <div className="font-mono-num mt-1.5 text-2xl font-semibold" style={{ color: 'var(--ink)' }}>
            {recurring.length}
          </div>
          <div className="mt-1 text-xs" style={{ color: 'var(--ink-subtle)' }}>
            Monthly &amp; annual detected
          </div>
        </div>

        <div className="panel p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-subtle)' }}>
            Monthly Burn
          </div>
          <div className="font-mono-num mt-1.5 text-2xl font-semibold" style={{ color: 'var(--steel)' }}>
            {formatCurrency(monthlyBurn)}
          </div>
          <div className="mt-1 font-mono-num text-xs" style={{ color: 'var(--ink-subtle)' }}>
            {formatCurrency(annualizedTotal)} / year
          </div>
        </div>

        <div className="panel p-4" style={priceHikes.length > 0 ? { borderColor: 'var(--rose-border)' } : undefined}>
          <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-subtle)' }}>
            Price Hikes
          </div>
          <div
            className="font-mono-num mt-1.5 text-2xl font-semibold"
            style={{ color: priceHikes.length > 0 ? 'var(--rose)' : 'var(--emerald)' }}
          >
            {priceHikes.length}
          </div>
          <div className="mt-1 text-xs" style={{ color: 'var(--ink-subtle)' }}>
            Later charge &gt; baseline
          </div>
        </div>

        <div className="panel p-4" style={duplicates.length > 0 ? { borderColor: 'var(--rose-border)' } : undefined}>
          <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-subtle)' }}>
            Possible Duplicates
          </div>
          <div
            className="font-mono-num mt-1.5 text-2xl font-semibold"
            style={{ color: duplicates.length > 0 ? 'var(--rose)' : 'var(--emerald)' }}
          >
            {duplicates.length}
          </div>
          <div className="mt-1 text-xs" style={{ color: 'var(--ink-subtle)' }}>
            Same merchant &amp; amt ≤ 3d
          </div>
        </div>
      </div>

      {/* Flagged anomalies */}
      <section className="panel overflow-hidden">
        <div
          className="flex items-center justify-between border-b px-4 py-3"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4" style={{ color: anomalies.length > 0 ? 'var(--rose)' : 'var(--emerald)' }} />
            <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
              Flagged Anomalies
            </h2>
          </div>
          <span className="font-mono-num text-xs" style={{ color: 'var(--ink-subtle)' }}>
            {anomalies.length} active flag{anomalies.length === 1 ? '' : 's'}
          </span>
        </div>

        {anomalies.length === 0 ? (
          <div className="px-4 py-8 text-center text-sm" style={{ color: 'var(--ink-subtle)' }}>
            No subscription price hikes or duplicate charges detected across your imported ledger.
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: 'var(--border)' }}>
            {anomalies.map((flag) => {
              const isDup = flag.type === 'duplicate';
              return (
                <div
                  key={flag.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="flex items-start gap-3">
                    <span
                      className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                      style={{
                        backgroundColor: 'var(--rose-soft)',
                        color: 'var(--rose)',
                        border: '1px solid var(--rose-border)',
                      }}
                    >
                      {isDup ? <Copy className="h-4 w-4" /> : <TrendingUp className="h-4 w-4" />}
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                          {flag.displayName}
                        </span>
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
                          style={{
                            backgroundColor: 'var(--rose-soft)',
                            color: 'var(--rose)',
                          }}
                        >
                          {isDup ? 'Duplicate Charge' : `Price Hike +${formatPercent(flag.deltaPct ?? 0)}`}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
                        {flag.message}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-num text-sm font-semibold" style={{ color: 'var(--rose)' }}>
                      {formatCurrency(flag.amount)}
                    </span>
                    {isDup && flag.transactionIds[1] && (
                      <button
                        type="button"
                        onClick={() => onRemoveTransaction(flag.transactionIds[1])}
                        className="btn btn-danger py-1 text-xs"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remove 2nd</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Recurring commitments table */}
      <section className="panel overflow-hidden">
        <div
          className="flex items-center justify-between border-b px-4 py-3"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-2">
            <Repeat className="h-4 w-4" style={{ color: 'var(--emerald)' }} />
            <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
              Detected Recurring Subscriptions &amp; Fixed Bills
            </h2>
          </div>
          <span className="text-xs" style={{ color: 'var(--ink-subtle)' }}>
            Normalized merchant matching · 25–35d monthly / 350–380d annual
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Merchant</th>
                <th>Category</th>
                <th>Cadence</th>
                <th className="text-right">Charges</th>
                <th className="text-right">Latest</th>
                <th className="text-right">Annualized</th>
                <th>Next Expected</th>
                <th>Trend</th>
              </tr>
            </thead>
            <tbody>
              {recurring.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm" style={{ color: 'var(--ink-subtle)' }}>
                    Import at least 2–3 months of statements to detect recurring commitments.
                  </td>
                </tr>
              ) : (
                recurring.map((item) => (
                  <tr key={item.id}>
                    <td className="font-medium" style={{ color: 'var(--ink)' }}>
                      {item.displayName}
                    </td>
                    <td>
                      <span className="inline-flex items-center gap-1.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: getCategoryColor(item.category) }}
                        />
                        {getCategoryLabel(item.category)}
                      </span>
                    </td>
                    <td>
                      <span
                        className="rounded px-2 py-0.5 text-[11px] font-medium capitalize"
                        style={{
                          backgroundColor: item.cadence === 'monthly' ? 'var(--steel-soft)' : 'var(--emerald-soft)',
                          color: item.cadence === 'monthly' ? 'var(--steel)' : 'var(--emerald)',
                        }}
                      >
                        {item.cadence}
                      </span>
                    </td>
                    <td className="font-mono-num text-right text-xs" style={{ color: 'var(--ink-muted)' }}>
                      {item.occurrences}
                    </td>
                    <td className="font-mono-num text-right font-medium" style={{ color: 'var(--ink)' }}>
                      {formatCurrency(item.lastAmount)}
                    </td>
                    <td className="font-mono-num text-right text-xs" style={{ color: 'var(--ink-muted)' }}>
                      {formatCurrency(item.annualizedCost)}
                    </td>
                    <td className="font-mono-num whitespace-nowrap text-xs" style={{ color: 'var(--ink-subtle)' }}>
                      <span className="inline-flex items-center gap-1">
                        <CalendarClock className="h-3 w-3" />
                        {formatDateShort(item.nextExpectedDate)}
                      </span>
                    </td>
                    <td>
                      {item.hasPriceHike ? (
                        <span
                          className="font-mono-num inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold"
                          style={{
                            backgroundColor: 'var(--rose-soft)',
                            color: 'var(--rose)',
                          }}
                        >
                          <TrendingUp className="h-3 w-3" />+{formatPercent(item.priceHikePct)}
                        </span>
                      ) : (
                        <span className="text-xs" style={{ color: 'var(--ink-subtle)' }}>
                          Steady
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
