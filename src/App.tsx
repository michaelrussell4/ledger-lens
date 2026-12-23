import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, Sparkles } from 'lucide-react';
import type { CategorizationRule, CategoryId, Transaction } from './types/ledger';
import { matchCategoryByRules } from './data/categories';
import { buildSampleLedger } from './data/sampleLedger';
import {
  computeExpenseBreakdown,
  computeKpis,
  computeMonthlySeries,
  computeSankeyFlow,
} from './analytics/cashflow';
import { analyzeSubscriptionsAndAnomalies } from './analytics/subscriptions';
import { clearLedgerState, loadLedgerState, saveLedgerState } from './utils/storage';
import { createId, formatCurrency, formatDateShort, transactionFingerprint } from './utils/format';
import { Header, type TabId } from './components/Header';
import { EmptyState } from './components/EmptyState';
import { KpiStrip } from './components/KpiStrip';
import { MonthlyChart } from './components/MonthlyChart';
import { SankeyChart } from './components/SankeyChart';
import { LedgerTable } from './components/LedgerTable';
import { SubscriptionsView } from './components/SubscriptionsView';
import { RulesView } from './components/RulesView';
import { ImportModal } from './components/ImportModal';
import { VaultModal } from './components/VaultModal';
import { Footer } from './components/Footer';

export function App() {
  const initial = useMemo(() => loadLedgerState(), []);
  const [transactions, setTransactions] = useState<Transaction[]>(initial.transactions);
  const [rules, setRules] = useState<CategorizationRule[]>(initial.rules);
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [importOpen, setImportOpen] = useState(false);
  const [vaultOpen, setVaultOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    saveLedgerState({ transactions, rules });
  }, [transactions, rules]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(t);
  }, [toast]);

  const monthsAvailable = useMemo(() => {
    const set = new Set<string>();
    for (const tx of transactions) {
      if (/^\d{4}-\d{2}/.test(tx.date)) set.add(tx.date.slice(0, 7));
    }
    return Array.from(set).sort().reverse();
  }, [transactions]);

  const scopedTransactions = useMemo(() => {
    if (monthFilter === 'all') return transactions;
    return transactions.filter((t) => t.date.startsWith(monthFilter));
  }, [transactions, monthFilter]);

  // Subscriptions & anomalies run on full history so cadence detection stays accurate
  const subAnalysis = useMemo(
    () => analyzeSubscriptionsAndAnomalies(transactions),
    [transactions]
  );

  const kpis = useMemo(
    () =>
      computeKpis(
        scopedTransactions,
        subAnalysis.monthlyBurn,
        subAnalysis.anomalies.length
      ),
    [scopedTransactions, subAnalysis]
  );

  const monthlySeries = useMemo(() => computeMonthlySeries(transactions), [transactions]);
  const sankeyData = useMemo(() => computeSankeyFlow(scopedTransactions), [scopedTransactions]);
  const breakdown = useMemo(() => computeExpenseBreakdown(scopedTransactions), [scopedTransactions]);

  const handleLoadSample = () => {
    const sample = buildSampleLedger();
    setTransactions(sample);
    setMonthFilter('all');
    setActiveTab('overview');
    setToast(`Loaded ${sample.length} sample transactions across 6 months (incl. price hike & duplicate flags).`);
  };

  const handleImportTransactions = (incoming: Transaction[], skipDuplicates: boolean): number => {
    let added = 0;
    setTransactions((prev) => {
      if (!skipDuplicates) {
        added = incoming.length;
        return [...incoming, ...prev].sort((a, b) => (a.date < b.date ? 1 : -1));
      }
      const seen = new Set(prev.map(transactionFingerprint));
      const unique: Transaction[] = [];
      for (const tx of incoming) {
        const fp = transactionFingerprint(tx);
        if (!seen.has(fp)) {
          seen.add(fp);
          unique.push(tx);
        }
      }
      added = unique.length;
      const skipped = incoming.length - unique.length;
      setToast(
        `Imported ${unique.length} transaction${unique.length === 1 ? '' : 's'}${
          skipped > 0 ? ` (${skipped} duplicate${skipped === 1 ? '' : 's'} skipped)` : ''
        }.`
      );
      return [...unique, ...prev].sort((a, b) => (a.date < b.date ? 1 : -1));
    });
    return added;
  };

  const handleUpdateCategory = (id: string, category: CategoryId) => {
    setTransactions((prev) =>
      prev.map((t) => (t.id === id ? { ...t, category, manualCategory: true } : t))
    );
  };

  const handleDeleteTransaction = (id: string) => {
    setTransactions((prev) => prev.filter((t) => t.id !== id));
    setToast('Transaction removed.');
  };

  const handleAddTransaction = (tx: Transaction) => {
    setTransactions((prev) => [tx, ...prev].sort((a, b) => (a.date < b.date ? 1 : -1)));
    setToast('Added transaction to ledger.');
  };

  const handleCreateRuleFromMerchant = (description: string, category: CategoryId) => {
    const clean = description
      .replace(/#\s*\d+/g, '')
      .replace(/\*[A-Z0-9]+/gi, '')
      .replace(/\b\d{4,}\b/g, '')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .join(' ');
    if (!clean) return;
    const rule: CategorizationRule = {
      id: createId('rule'),
      pattern: clean,
      isRegex: false,
      category,
      enabled: true,
    };
    setRules((prev) => [rule, ...prev]);
    setToast(`Rule created: "${clean}" → ${category}`);
  };

  const handleReapplyRules = (includeManual: boolean): number => {
    let changed = 0;
    setTransactions((prev) =>
      prev.map((tx) => {
        if (tx.manualCategory && !includeManual) return tx;
        const nextCat = matchCategoryByRules(tx.description, tx.amount, rules, tx.category);
        if (nextCat !== tx.category) {
          changed++;
          return { ...tx, category: nextCat, manualCategory: false };
        }
        return tx;
      })
    );
    return changed;
  };

  const handleRestoreVault = (
    vaultTxns: Transaction[],
    vaultRules: CategorizationRule[],
    mode: 'replace' | 'merge'
  ) => {
    if (mode === 'replace') {
      setTransactions(vaultTxns);
      setRules(vaultRules);
      setMonthFilter('all');
    } else {
      handleImportTransactions(vaultTxns, true);
      setRules((prev) => {
        const seen = new Set(prev.map((r) => r.pattern.toLowerCase()));
        const extras = vaultRules.filter((r) => !seen.has(r.pattern.toLowerCase()));
        return [...prev, ...extras];
      });
    }
  };

  const handleClearLedger = () => {
    clearLedgerState();
    setTransactions([]);
    setMonthFilter('all');
  };

  return (
    <div className="flex min-h-dvh flex-col" style={{ backgroundColor: 'var(--bg)' }}>
      <Header
        activeTab={activeTab}
        onTabChange={setActiveTab}
        anomalyCount={subAnalysis.anomalies.length}
        transactionCount={transactions.length}
        onOpenImport={() => setImportOpen(true)}
        onOpenVault={() => setVaultOpen(true)}
      />

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 pt-5 sm:px-6">
        {toast && (
          <div
            role="status"
            className="mb-4 flex items-center justify-between rounded-lg border px-3.5 py-2 text-xs font-medium"
            style={{
              backgroundColor: 'var(--emerald-soft)',
              borderColor: 'var(--emerald-border)',
              color: 'var(--emerald)',
            }}
          >
            <span>{toast}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="cursor-pointer opacity-75 hover:opacity-100"
              aria-label="Dismiss notification"
            >
              ✕
            </button>
          </div>
        )}

        {transactions.length === 0 ? (
          <EmptyState
            onLoadSample={handleLoadSample}
            onOpenImport={() => setImportOpen(true)}
            onOpenVault={() => setVaultOpen(true)}
          />
        ) : (
          <>
            {activeTab === 'overview' && (
              <div className="space-y-4">
                {/* Filter & quick actions bar */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h1 className="text-base font-semibold tracking-tight" style={{ color: 'var(--ink)' }}>
                      Executive Overview
                    </h1>
                    <span className="font-mono-num text-xs" style={{ color: 'var(--ink-subtle)' }}>
                      {scopedTransactions.length} txns
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={monthFilter}
                      onChange={(e) => setMonthFilter(e.target.value)}
                      className="input-ctrl py-1 text-xs"
                      aria-label="Filter overview by month"
                    >
                      <option value="all">All Months ({monthsAvailable.length})</option>
                      {monthsAvailable.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleLoadSample}
                      className="btn py-1 text-xs"
                      title="Reload 6-month sample family ledger"
                    >
                      <Sparkles className="h-3.5 w-3.5" style={{ color: 'var(--emerald)' }} />
                      <span className="hidden sm:inline">Sample Data</span>
                    </button>
                  </div>
                </div>

                {/* KPI Strip */}
                <KpiStrip
                  kpis={kpis}
                  onInspectAnomalies={() => setActiveTab('subscriptions')}
                />

                {/* Anomaly Banner */}
                {subAnalysis.anomalies.length > 0 && (
                  <div
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-2.5"
                    style={{
                      backgroundColor: 'var(--rose-soft)',
                      borderColor: 'var(--rose-border)',
                    }}
                  >
                    <div className="flex items-center gap-2.5 text-xs" style={{ color: 'var(--rose)' }}>
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      <span>
                        <strong>{subAnalysis.anomalies.length} anomal{subAnalysis.anomalies.length === 1 ? 'y' : 'ies'} detected:</strong>{' '}
                        {subAnalysis.anomalies.slice(0, 2).map((a) => `${a.displayName} (${a.type === 'duplicate' ? 'duplicate' : `+${a.deltaPct}%`})`).join(' · ')}
                        {subAnalysis.anomalies.length > 2 ? ` · +${subAnalysis.anomalies.length - 2} more` : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('subscriptions')}
                      className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold hover:underline"
                      style={{ color: 'var(--rose)' }}
                    >
                      Review Anomalies <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {/* Charts Grid */}
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                  <SankeyChart data={sankeyData} />
                  <MonthlyChart data={monthlySeries} />
                </div>

                {/* Bottom Grid: Category Breakdown + Recent Transactions */}
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
                  <section className="panel p-4 lg:col-span-2">
                    <div className="mb-3 flex items-center justify-between">
                      <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                        Spending by Category
                      </h2>
                      <span className="font-mono-num text-xs" style={{ color: 'var(--ink-subtle)' }}>
                        {formatCurrency(kpis.totalExpenses)}
                      </span>
                    </div>
                    <div className="space-y-2.5">
                      {breakdown.map((item) => (
                        <div key={item.category} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: 'var(--ink)' }}>
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: item.color }}
                              />
                              {item.label}
                              <span style={{ color: 'var(--ink-subtle)' }}>({item.count})</span>
                            </span>
                            <span className="font-mono-num" style={{ color: 'var(--ink-muted)' }}>
                              {formatCurrency(item.amount)} · {item.share.toFixed(1)}%
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--surface-subtle)' }}>
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.min(100, item.share)}%`,
                                backgroundColor: item.color,
                              }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>

                  <section className="panel overflow-hidden lg:col-span-3">
                    <div
                      className="flex items-center justify-between border-b px-4 py-3"
                      style={{ borderColor: 'var(--border)' }}
                    >
                      <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                        Recent Activity
                      </h2>
                      <button
                        type="button"
                        onClick={() => setActiveTab('ledger')}
                        className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium hover:underline"
                        style={{ color: 'var(--emerald)' }}
                      >
                        Full Ledger <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Date</th>
                            <th>Merchant</th>
                            <th>Category</th>
                            <th className="text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody>
                          {scopedTransactions.slice(0, 9).map((tx) => (
                            <tr key={tx.id}>
                              <td className="font-mono-num whitespace-nowrap text-xs" style={{ color: 'var(--ink-subtle)' }}>
                                {formatDateShort(tx.date)}
                              </td>
                              <td className="font-medium" style={{ color: 'var(--ink)' }}>
                                {tx.description}
                              </td>
                              <td className="text-xs capitalize" style={{ color: 'var(--ink-muted)' }}>
                                {tx.category}
                              </td>
                              <td
                                className="font-mono-num whitespace-nowrap text-right font-medium"
                                style={{
                                  color:
                                    tx.category === 'transfer'
                                      ? 'var(--steel)'
                                      : tx.amount >= 0
                                        ? 'var(--emerald)'
                                        : 'var(--ink)',
                                }}
                              >
                                {formatCurrency(tx.amount, { signed: tx.amount > 0 })}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </div>
              </div>
            )}

            {activeTab === 'ledger' && (
              <LedgerTable
                transactions={transactions}
                anomalies={subAnalysis.anomalies}
                onUpdateCategory={handleUpdateCategory}
                onDeleteTransaction={handleDeleteTransaction}
                onAddTransaction={handleAddTransaction}
                onCreateRuleFromMerchant={handleCreateRuleFromMerchant}
              />
            )}

            {activeTab === 'subscriptions' && (
              <SubscriptionsView
                recurring={subAnalysis.recurring}
                anomalies={subAnalysis.anomalies}
                monthlyBurn={subAnalysis.monthlyBurn}
                annualizedTotal={subAnalysis.annualizedTotal}
                onRemoveTransaction={handleDeleteTransaction}
              />
            )}

            {activeTab === 'rules' && (
              <RulesView
                rules={rules}
                transactions={transactions}
                onChangeRules={setRules}
                onReapplyAll={handleReapplyRules}
              />
            )}
          </>
        )}
      </main>

      <Footer />

      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        rules={rules}
        onImportTransactions={handleImportTransactions}
        onLoadSample={handleLoadSample}
      />

      <VaultModal
        open={vaultOpen}
        onClose={() => setVaultOpen(false)}
        transactions={transactions}
        rules={rules}
        onRestoreVault={handleRestoreVault}
        onClearLedger={handleClearLedger}
      />
    </div>
  );
}

export default App;
