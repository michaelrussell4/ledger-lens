import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { AnomalyFlag, CategoryId, Transaction } from '../types/ledger';
import { CATEGORIES, getCategoryColor } from '../data/categories';
import { createId, formatCurrency, formatDateShort } from '../utils/format';

interface LedgerTableProps {
  transactions: Transaction[];
  anomalies: AnomalyFlag[];
  onUpdateCategory: (id: string, category: CategoryId) => void;
  onDeleteTransaction: (id: string) => void;
  onAddTransaction: (tx: Transaction) => void;
  onCreateRuleFromMerchant: (description: string, category: CategoryId) => void;
}

type SortKey = 'date' | 'description' | 'category' | 'account' | 'amount';

export function LedgerTable({
  transactions,
  anomalies,
  onUpdateCategory,
  onDeleteTransaction,
  onAddTransaction,
  onCreateRuleFromMerchant,
}: LedgerTableProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'income' | 'expense' | 'transfer'>('all');
  const [onlyFlagged, setOnlyFlagged] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [showAddForm, setShowAddForm] = useState(false);

  // Manual entry state
  const [newDate, setNewDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newDesc, setNewDesc] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [newIsIncome, setNewIsIncome] = useState(false);
  const [newCategory, setNewCategory] = useState<CategoryId>('other');
  const [newAccount, setNewAccount] = useState('Manual');

  const flaggedMap = useMemo(() => {
    const map = new Map<string, AnomalyFlag['type']>();
    for (const a of anomalies) {
      for (const id of a.transactionIds) {
        if (!map.has(id) || a.type === 'duplicate') {
          map.set(id, a.type);
        }
      }
    }
    return map;
  }, [anomalies]);

  const accounts = useMemo(
    () => Array.from(new Set(transactions.map((t) => t.account))).sort(),
    [transactions]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = transactions.filter((tx) => {
      if (categoryFilter !== 'all' && tx.category !== categoryFilter) return false;
      if (accountFilter !== 'all' && tx.account !== accountFilter) return false;
      if (typeFilter === 'income' && (tx.amount <= 0 || tx.category === 'transfer')) return false;
      if (typeFilter === 'expense' && (tx.amount >= 0 || tx.category === 'transfer')) return false;
      if (typeFilter === 'transfer' && tx.category !== 'transfer') return false;
      if (onlyFlagged && !flaggedMap.has(tx.id)) return false;
      if (q) {
        const hay = `${tx.description} ${tx.account} ${tx.memo ?? ''} ${tx.date}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const mult = sortDir === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case 'date':
          cmp = a.date.localeCompare(b.date);
          break;
        case 'description':
          cmp = a.description.localeCompare(b.description);
          break;
        case 'category':
          cmp = a.category.localeCompare(b.category);
          break;
        case 'account':
          cmp = a.account.localeCompare(b.account);
          break;
        case 'amount':
          cmp = a.amount - b.amount;
          break;
      }
      return cmp * mult;
    });

    return list;
  }, [transactions, search, categoryFilter, accountFilter, typeFilter, onlyFlagged, flaggedMap, sortKey, sortDir]);

  const summary = useMemo(() => {
    let inflow = 0;
    let outflow = 0;
    for (const tx of filtered) {
      if (tx.category === 'transfer') continue;
      if (tx.amount >= 0) inflow += tx.amount;
      else outflow += Math.abs(tx.amount);
    }
    return { inflow, outflow, net: inflow - outflow };
  }, [filtered]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'date' || key === 'amount' ? 'desc' : 'asc');
    }
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const mag = Number.parseFloat(newAmount);
    if (!newDate || !newDesc.trim() || !Number.isFinite(mag) || mag <= 0) return;
    onAddTransaction({
      id: createId('man'),
      date: newDate,
      description: newDesc.trim(),
      amount: newIsIncome ? Math.abs(mag) : -Math.abs(mag),
      category: newIsIncome ? 'income' : newCategory,
      account: newAccount.trim() || 'Manual',
      source: 'manual',
      manualCategory: true,
    });
    setNewDesc('');
    setNewAmount('');
    setShowAddForm(false);
  };

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return <ArrowUpDown className="h-3 w-3 opacity-40" />;
    return sortDir === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />;
  };

  const hasFilters =
    search !== '' || categoryFilter !== 'all' || accountFilter !== 'all' || typeFilter !== 'all' || onlyFlagged;

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="panel flex flex-wrap items-center justify-between gap-2.5 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
              style={{ color: 'var(--ink-subtle)' }}
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search merchant, memo, date..."
              className="input-ctrl w-56 pl-8 sm:w-64"
              aria-label="Search transactions"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="input-ctrl"
            aria-label="Filter by category"
          >
            <option value="all">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>

          <select
            value={accountFilter}
            onChange={(e) => setAccountFilter(e.target.value)}
            className="input-ctrl"
            aria-label="Filter by account"
          >
            <option value="all">All accounts</option>
            {accounts.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
            className="input-ctrl"
            aria-label="Filter by flow type"
          >
            <option value="all">All types</option>
            <option value="income">Income</option>
            <option value="expense">Expenses</option>
            <option value="transfer">Transfers</option>
          </select>

          <button
            type="button"
            onClick={() => setOnlyFlagged((v) => !v)}
            className="btn py-1.5 text-xs"
            style={
              onlyFlagged
                ? {
                    backgroundColor: 'var(--rose-soft)',
                    borderColor: 'var(--rose-border)',
                    color: 'var(--rose)',
                  }
                : undefined
            }
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>Flagged only</span>
          </button>

          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setCategoryFilter('all');
                setAccountFilter('all');
                setTypeFilter('all');
                setOnlyFlagged(false);
              }}
              className="btn btn-ghost py-1.5 text-xs"
            >
              <X className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm((v) => !v)}
          className="btn py-1.5 text-xs"
        >
          <Plus className="h-3.5 w-3.5" style={{ color: 'var(--emerald)' }} />
          <span>Add Entry</span>
        </button>
      </div>

      {/* Inline manual entry form */}
      {showAddForm && (
        <form onSubmit={handleAddSubmit} className="panel grid grid-cols-1 gap-2.5 p-3.5 sm:grid-cols-6">
          <input
            type="date"
            required
            value={newDate}
            onChange={(e) => setNewDate(e.target.value)}
            className="input-ctrl"
            aria-label="Transaction date"
          />
          <input
            type="text"
            required
            placeholder="Merchant / Description"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            className="input-ctrl sm:col-span-2"
            aria-label="Transaction description"
          />
          <input
            type="number"
            required
            min="0.01"
            step="0.01"
            placeholder="Amount"
            value={newAmount}
            onChange={(e) => setNewAmount(e.target.value)}
            className="input-ctrl font-mono-num"
            aria-label="Amount"
          />
          <select
            value={newIsIncome ? 'income' : newCategory}
            onChange={(e) => {
              const val = e.target.value as CategoryId;
              setNewCategory(val);
              setNewIsIncome(val === 'income');
            }}
            className="input-ctrl"
            aria-label="Category"
          >
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <div className="flex gap-1.5">
            <input
              type="text"
              placeholder="Account"
              value={newAccount}
              onChange={(e) => setNewAccount(e.target.value)}
              className="input-ctrl w-full min-w-0"
              aria-label="Account"
            />
            <button type="submit" className="btn btn-primary shrink-0">
              Save
            </button>
          </div>
        </form>
      )}

      {/* Table */}
      <div className="panel overflow-hidden">
        <div className="max-h-[580px] overflow-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>
                  <button
                    type="button"
                    onClick={() => toggleSort('date')}
                    className="inline-flex cursor-pointer items-center gap-1 uppercase"
                  >
                    Date {renderSortIcon('date')}
                  </button>
                </th>
                <th>
                  <button
                    type="button"
                    onClick={() => toggleSort('description')}
                    className="inline-flex cursor-pointer items-center gap-1 uppercase"
                  >
                    Merchant / Description {renderSortIcon('description')}
                  </button>
                </th>
                <th>
                  <button
                    type="button"
                    onClick={() => toggleSort('account')}
                    className="inline-flex cursor-pointer items-center gap-1 uppercase"
                  >
                    Account {renderSortIcon('account')}
                  </button>
                </th>
                <th>
                  <button
                    type="button"
                    onClick={() => toggleSort('category')}
                    className="inline-flex cursor-pointer items-center gap-1 uppercase"
                  >
                    Category {renderSortIcon('category')}
                  </button>
                </th>
                <th>Source</th>
                <th className="text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('amount')}
                    className="ml-auto inline-flex cursor-pointer items-center gap-1 uppercase"
                  >
                    Amount {renderSortIcon('amount')}
                  </button>
                </th>
                <th className="w-16 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm" style={{ color: 'var(--ink-subtle)' }}>
                    No transactions match your current filters.
                  </td>
                </tr>
              ) : (
                filtered.map((tx) => {
                  const flag = flaggedMap.get(tx.id);
                  const isTransfer = tx.category === 'transfer';
                  return (
                    <tr key={tx.id}>
                      <td className="font-mono-num whitespace-nowrap text-xs" style={{ color: 'var(--ink-muted)' }}>
                        {formatDateShort(tx.date)}
                      </td>
                      <td>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium" style={{ color: 'var(--ink)' }}>
                            {tx.description}
                          </span>
                          {flag && (
                            <span
                              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
                              style={{
                                backgroundColor: 'var(--rose-soft)',
                                color: 'var(--rose)',
                                border: '1px solid var(--rose-border)',
                              }}
                            >
                              <AlertTriangle className="h-2.5 w-2.5" />
                              {flag === 'duplicate' ? 'Duplicate' : 'Price Hike'}
                            </span>
                          )}
                        </div>
                        {tx.memo && (
                          <div className="text-[11px]" style={{ color: 'var(--ink-subtle)' }}>
                            {tx.memo}
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap text-xs" style={{ color: 'var(--ink-muted)' }}>
                        {tx.account}
                      </td>
                      <td>
                        <div className="flex items-center gap-1.5">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: getCategoryColor(tx.category) }}
                          />
                          <select
                            value={tx.category}
                            onChange={(e) => {
                              const nextCat = e.target.value as CategoryId;
                              onUpdateCategory(tx.id, nextCat);
                            }}
                            className="input-ctrl py-1 text-xs"
                            aria-label={`Category for ${tx.description}`}
                          >
                            {CATEGORIES.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </td>
                      <td>
                        <span
                          className="font-mono-num rounded px-1.5 py-0.5 text-[10px] uppercase"
                          style={{
                            backgroundColor: 'var(--surface-subtle)',
                            color: 'var(--ink-subtle)',
                            border: '1px solid var(--border)',
                          }}
                        >
                          {tx.source}
                        </span>
                      </td>
                      <td
                        className="font-mono-num whitespace-nowrap text-right font-medium"
                        style={{
                          color: isTransfer
                            ? 'var(--steel)'
                            : tx.amount >= 0
                              ? 'var(--emerald)'
                              : 'var(--ink)',
                        }}
                      >
                        {formatCurrency(tx.amount, { signed: tx.amount > 0 })}
                      </td>
                      <td className="text-right">
                        <div className="inline-flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => onCreateRuleFromMerchant(tx.description, tx.category)}
                            className="btn btn-ghost px-1.5 py-1 text-[10px]"
                            title="Create categorization rule for this merchant"
                          >
                            Rule
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteTransaction(tx.id)}
                            className="btn btn-ghost px-1.5 py-1"
                            title="Delete transaction"
                            aria-label={`Delete ${tx.description}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" style={{ color: 'var(--ink-subtle)' }} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Summary footer */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-2.5 text-xs"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}
        >
          <span className="font-mono-num" style={{ color: 'var(--ink-muted)' }}>
            Showing {filtered.length} of {transactions.length} transactions
          </span>
          <div className="font-mono-num flex flex-wrap items-center gap-4">
            <span>
              <span style={{ color: 'var(--ink-subtle)' }}>In: </span>
              <span style={{ color: 'var(--emerald)' }}>{formatCurrency(summary.inflow)}</span>
            </span>
            <span>
              <span style={{ color: 'var(--ink-subtle)' }}>Out: </span>
              <span style={{ color: 'var(--ink)' }}>{formatCurrency(summary.outflow)}</span>
            </span>
            <span>
              <span style={{ color: 'var(--ink-subtle)' }}>Net: </span>
              <span
                className="font-semibold"
                style={{ color: summary.net >= 0 ? 'var(--emerald)' : 'var(--rose)' }}
              >
                {formatCurrency(summary.net, { signed: true })}
              </span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
