import { useMemo, useState } from 'react';
import { Plus, RefreshCw, SlidersHorizontal, Trash2 } from 'lucide-react';
import type { CategorizationRule, CategoryId, Transaction } from '../types/ledger';
import { CATEGORIES, getCategoryColor } from '../data/categories';
import { createId } from '../utils/format';

interface RulesViewProps {
  rules: CategorizationRule[];
  transactions: Transaction[];
  onChangeRules: (next: CategorizationRule[]) => void;
  onReapplyAll: (includeManual: boolean) => number;
}

export function RulesView({
  rules,
  transactions,
  onChangeRules,
  onReapplyAll,
}: RulesViewProps) {
  const [pattern, setPattern] = useState('');
  const [isRegex, setIsRegex] = useState(false);
  const [category, setCategory] = useState<CategoryId>('groceries');
  const [label, setLabel] = useState('');
  const [overrideManual, setOverrideManual] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const matchCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const rule of rules) {
      let count = 0;
      if (!rule.pattern.trim()) {
        counts.set(rule.id, 0);
        continue;
      }
      try {
        const re = rule.isRegex ? new RegExp(rule.pattern, 'i') : null;
        const lower = rule.pattern.trim().toLowerCase();
        for (const tx of transactions) {
          if (re ? re.test(tx.description) : tx.description.toLowerCase().includes(lower)) {
            count++;
          }
        }
      } catch {
        count = -1;
      }
      counts.set(rule.id, count);
    }
    return counts;
  }, [rules, transactions]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = pattern.trim();
    if (!trimmed) return;
    if (isRegex) {
      try {
        new RegExp(trimmed, 'i');
      } catch (err) {
        setError(`Invalid regex: ${(err as Error).message}`);
        return;
      }
    }
    const next: CategorizationRule = {
      id: createId('rule'),
      pattern: trimmed,
      isRegex,
      category,
      enabled: true,
      label: label.trim() || undefined,
    };
    onChangeRules([next, ...rules]);
    setPattern('');
    setLabel('');
    setFeedback('Rule added. Click "Re-apply All Rules" to update existing transactions.');
  };

  const handleToggle = (id: string) => {
    onChangeRules(rules.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)));
  };

  const handleCategoryChange = (id: string, cat: CategoryId) => {
    onChangeRules(rules.map((r) => (r.id === id ? { ...r, category: cat } : r)));
  };

  const handlePatternChange = (id: string, nextPattern: string) => {
    onChangeRules(rules.map((r) => (r.id === id ? { ...r, pattern: nextPattern } : r)));
  };

  const handleDelete = (id: string) => {
    onChangeRules(rules.filter((r) => r.id !== id));
  };

  const handleReapply = () => {
    const updated = onReapplyAll(overrideManual);
    setFeedback(
      updated === 0
        ? 'All transactions already match the active rules.'
        : `Updated ${updated} transaction${updated === 1 ? '' : 's'} using active rules.`
    );
  };

  return (
    <div className="space-y-4">
      {/* Header + 1-click re-apply */}
      <div className="panel flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4" style={{ color: 'var(--emerald)' }} />
            <h2 className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
              Categorization Rules Engine
            </h2>
          </div>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--ink-subtle)' }}>
            Rules evaluate top-to-bottom on import and during re-application (case-insensitive keyword or regex).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
            <input
              type="checkbox"
              checked={overrideManual}
              onChange={(e) => setOverrideManual(e.target.checked)}
              className="h-3.5 w-3.5 rounded"
            />
            <span>Override manual edits</span>
          </label>
          <button type="button" onClick={handleReapply} className="btn btn-primary">
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Re-apply All Rules</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className="rounded-lg border px-3.5 py-2 text-xs font-medium"
          style={{
            backgroundColor: 'var(--emerald-soft)',
            borderColor: 'var(--emerald-border)',
            color: 'var(--emerald)',
          }}
        >
          {feedback}
        </div>
      )}

      {/* New rule form */}
      <form onSubmit={handleAdd} className="panel grid grid-cols-1 gap-2.5 p-4 sm:grid-cols-12">
        <input
          type="text"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Label (optional)"
          className="input-ctrl sm:col-span-2"
          aria-label="Rule label"
        />
        <input
          type="text"
          required
          value={pattern}
          onChange={(e) => setPattern(e.target.value)}
          placeholder={isRegex ? 'Regex, e.g. trader joe|whole foods' : 'Keyword, e.g. trader joe'}
          className="input-ctrl font-mono-num sm:col-span-4"
          aria-label="Match pattern"
        />
        <label className="inline-flex items-center justify-center gap-1.5 rounded-md border px-2 text-xs sm:col-span-2" style={{ borderColor: 'var(--border-strong)', color: 'var(--ink-muted)' }}>
          <input
            type="checkbox"
            checked={isRegex}
            onChange={(e) => setIsRegex(e.target.checked)}
            className="h-3.5 w-3.5"
          />
          <span>Regex</span>
        </label>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as CategoryId)}
          className="input-ctrl sm:col-span-2"
          aria-label="Target category"
        >
          {CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
        <button type="submit" className="btn btn-primary sm:col-span-2">
          <Plus className="h-3.5 w-3.5" />
          <span>Add Rule</span>
        </button>
        {error && (
          <div className="text-xs sm:col-span-12" style={{ color: 'var(--rose)' }}>
            {error}
          </div>
        )}
      </form>

      {/* Rules table */}
      <div className="panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th className="w-12">On</th>
                <th>Pattern (Keyword / Regex)</th>
                <th>Type</th>
                <th>Assign Category</th>
                <th className="text-right">Matches</th>
                <th className="w-14 text-right">Del</th>
              </tr>
            </thead>
            <tbody>
              {rules.map((rule) => {
                const count = matchCounts.get(rule.id) ?? 0;
                return (
                  <tr key={rule.id} style={{ opacity: rule.enabled ? 1 : 0.55 }}>
                    <td>
                      <input
                        type="checkbox"
                        checked={rule.enabled}
                        onChange={() => handleToggle(rule.id)}
                        aria-label={`Enable rule ${rule.label ?? rule.pattern}`}
                        className="h-4 w-4 cursor-pointer"
                      />
                    </td>
                    <td>
                      <input
                        type="text"
                        value={rule.pattern}
                        onChange={(e) => handlePatternChange(rule.id, e.target.value)}
                        className="input-ctrl font-mono-num w-full min-w-[220px] py-1 text-xs"
                        aria-label="Rule pattern"
                      />
                    </td>
                    <td>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeRules(
                            rules.map((r) => (r.id === rule.id ? { ...r, isRegex: !r.isRegex } : r))
                          )
                        }
                        className="cursor-pointer rounded px-2 py-0.5 font-mono-num text-[10px] font-semibold uppercase"
                        style={{
                          backgroundColor: rule.isRegex ? 'var(--steel-soft)' : 'var(--surface-subtle)',
                          color: rule.isRegex ? 'var(--steel)' : 'var(--ink-muted)',
                          border: `1px solid ${rule.isRegex ? 'var(--steel-border)' : 'var(--border)'}`,
                        }}
                      >
                        {rule.isRegex ? 'Regex' : 'Text'}
                      </button>
                    </td>
                    <td>
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: getCategoryColor(rule.category) }}
                        />
                        <select
                          value={rule.category}
                          onChange={(e) => handleCategoryChange(rule.id, e.target.value as CategoryId)}
                          className="input-ctrl py-1 text-xs"
                          aria-label="Rule target category"
                        >
                          {CATEGORIES.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </td>
                    <td className="font-mono-num text-right text-xs">
                      {count < 0 ? (
                        <span style={{ color: 'var(--rose)' }}>Invalid</span>
                      ) : (
                        <span style={{ color: count > 0 ? 'var(--emerald)' : 'var(--ink-subtle)' }}>
                          {count}
                        </span>
                      )}
                    </td>
                    <td className="text-right">
                      <button
                        type="button"
                        onClick={() => handleDelete(rule.id)}
                        className="btn btn-ghost px-1.5 py-1"
                        aria-label="Delete rule"
                      >
                        <Trash2 className="h-3.5 w-3.5" style={{ color: 'var(--ink-subtle)' }} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
