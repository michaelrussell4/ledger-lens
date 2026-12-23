import { AlertTriangle, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import type { CategoryId, PdfVerificationRow } from '../types/ledger';
import { CATEGORIES } from '../data/categories';
import { createId, formatCurrency } from '../utils/format';

interface PdfVerificationTableProps {
  rows: PdfVerificationRow[];
  onChangeRows: (rows: PdfVerificationRow[]) => void;
  pageCount: number;
  likelyScanned: boolean;
}

export function PdfVerificationTable({
  rows,
  onChangeRows,
  pageCount,
  likelyScanned,
}: PdfVerificationTableProps) {
  const includedRows = rows.filter((r) => r.included);
  const creditSum = includedRows.filter((r) => r.isCredit).reduce((s, r) => s + r.amount, 0);
  const debitSum = includedRows.filter((r) => !r.isCredit).reduce((s, r) => s + r.amount, 0);

  const updateRow = (tempId: string, patch: Partial<PdfVerificationRow>) => {
    onChangeRows(rows.map((r) => (r.tempId === tempId ? { ...r, ...patch } : r)));
  };

  const removeRow = (tempId: string) => {
    onChangeRows(rows.filter((r) => r.tempId !== tempId));
  };

  const toggleAll = (checked: boolean) => {
    onChangeRows(rows.map((r) => ({ ...r, included: checked })));
  };

  const addBlankRow = () => {
    onChangeRows([
      ...rows,
      {
        tempId: createId('pdfrow'),
        date: new Date().toISOString().slice(0, 10),
        description: 'Manual PDF Entry',
        amount: 0,
        isCredit: false,
        category: 'other',
        included: true,
        rawLine: 'Manually added during verification',
        page: 1,
        confidence: 'high',
      },
    ]);
  };

  return (
    <div className="space-y-3">
      {/* Verification banner */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-xs"
        style={{
          backgroundColor: likelyScanned ? 'var(--rose-soft)' : 'var(--steel-soft)',
          borderColor: likelyScanned ? 'var(--rose-border)' : 'var(--steel-border)',
          color: likelyScanned ? 'var(--rose)' : 'var(--steel)',
        }}
      >
        <div className="flex items-center gap-2">
          {likelyScanned ? (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          )}
          <span>
            {likelyScanned
              ? `This ${pageCount}-page PDF appears to be scanned/image-only with very little selectable text. Add rows manually or export CSV/OFX from your bank.`
              : `Interactive PDF Verification Required — Review all ${rows.length} extracted rows from ${pageCount} page${pageCount === 1 ? '' : 's'}, verify debit/credit signs, and approve before merging.`}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => toggleAll(true)} className="btn py-1 text-[11px]">
            Select All
          </button>
          <button type="button" onClick={() => toggleAll(false)} className="btn py-1 text-[11px]">
            None
          </button>
          <button type="button" onClick={addBlankRow} className="btn py-1 text-[11px]">
            <Plus className="h-3 w-3" /> Add Row
          </button>
        </div>
      </div>

      {/* Live Totals */}
      <div className="font-mono-num flex flex-wrap items-center gap-4 text-xs" style={{ color: 'var(--ink-muted)' }}>
        <span>
          Selected: <strong style={{ color: 'var(--ink)' }}>{includedRows.length}</strong> / {rows.length}
        </span>
        <span>
          Credits: <strong style={{ color: 'var(--emerald)' }}>{formatCurrency(creditSum)}</strong>
        </span>
        <span>
          Debits: <strong style={{ color: 'var(--rose)' }}>{formatCurrency(-debitSum)}</strong>
        </span>
        <span>
          Net: <strong style={{ color: 'var(--ink)' }}>{formatCurrency(creditSum - debitSum, { signed: true })}</strong>
        </span>
      </div>

      {/* Editable table */}
      <div className="max-h-[340px] overflow-auto rounded-lg border" style={{ borderColor: 'var(--border)' }}>
        <table className="data-table">
          <thead>
            <tr>
              <th className="w-9">Use</th>
              <th>Date</th>
              <th>Description</th>
              <th>Sign</th>
              <th className="text-right">Amount</th>
              <th>Category</th>
              <th>Conf.</th>
              <th className="w-9" />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-8 text-center text-xs" style={{ color: 'var(--ink-subtle)' }}>
                  No transaction lines detected. Click &quot;Add Row&quot; to enter items manually.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.tempId} style={{ opacity: row.included ? 1 : 0.45 }}>
                  <td>
                    <input
                      type="checkbox"
                      checked={row.included}
                      onChange={(e) => updateRow(row.tempId, { included: e.target.checked })}
                      aria-label={`Include row ${row.description}`}
                      className="h-4 w-4 cursor-pointer"
                    />
                  </td>
                  <td>
                    <input
                      type="date"
                      value={row.date}
                      onChange={(e) => updateRow(row.tempId, { date: e.target.value })}
                      className="input-ctrl font-mono-num py-1 text-xs"
                      aria-label="Row date"
                    />
                  </td>
                  <td>
                    <input
                      type="text"
                      value={row.description}
                      onChange={(e) => updateRow(row.tempId, { description: e.target.value })}
                      title={row.rawLine}
                      className="input-ctrl w-full min-w-[180px] py-1 text-xs"
                      aria-label="Row description"
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      onClick={() => updateRow(row.tempId, { isCredit: !row.isCredit })}
                      className="cursor-pointer rounded px-2 py-1 font-mono-num text-[11px] font-semibold"
                      style={
                        row.isCredit
                          ? {
                              backgroundColor: 'var(--emerald-soft)',
                              color: 'var(--emerald)',
                              border: '1px solid var(--emerald-border)',
                            }
                          : {
                              backgroundColor: 'var(--surface-subtle)',
                              color: 'var(--ink-muted)',
                              border: '1px solid var(--border-strong)',
                            }
                      }
                      title="Click to flip Debit / Credit sign"
                    >
                      {row.isCredit ? '+ CR' : '− DR'}
                    </button>
                  </td>
                  <td className="text-right">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={row.amount}
                      onChange={(e) =>
                        updateRow(row.tempId, {
                          amount: Math.max(0, Number.parseFloat(e.target.value) || 0),
                        })
                      }
                      className="input-ctrl font-mono-num w-24 py-1 text-right text-xs"
                      aria-label="Row amount"
                    />
                  </td>
                  <td>
                    <select
                      value={row.category}
                      onChange={(e) =>
                        updateRow(row.tempId, { category: e.target.value as CategoryId })
                      }
                      className="input-ctrl py-1 text-xs"
                      aria-label="Row category"
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <span
                      className="rounded px-1.5 py-0.5 text-[10px] font-medium capitalize"
                      style={
                        row.confidence === 'high'
                          ? { backgroundColor: 'var(--emerald-soft)', color: 'var(--emerald)' }
                          : row.confidence === 'medium'
                            ? { backgroundColor: 'var(--steel-soft)', color: 'var(--steel)' }
                            : { backgroundColor: 'var(--amber-soft)', color: 'var(--amber)' }
                      }
                    >
                      {row.confidence}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      onClick={() => removeRow(row.tempId)}
                      className="btn btn-ghost px-1 py-1"
                      aria-label="Remove row"
                    >
                      <Trash2 className="h-3.5 w-3.5" style={{ color: 'var(--ink-subtle)' }} />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
