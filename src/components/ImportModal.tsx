import { useEffect, useMemo, useRef, useState } from 'react';
import { FileSpreadsheet, FileText, Sparkles, Upload, X } from 'lucide-react';
import type {
  CategorizationRule,
  CsvColumnMapping,
  CsvPresetId,
  PdfVerificationRow,
  Transaction,
} from '../types/ledger';
import {
  applyCsvMapping,
  detectCsvPreset,
  getPresetLabel,
  parseCsvRows,
} from '../parsers/csv';
import { parseOfx, type OfxParseResult } from '../parsers/ofx';
import { parsePdfStatementFile } from '../parsers/pdfStatement';
import { createId, formatCurrency } from '../utils/format';
import { PdfVerificationTable } from './PdfVerificationTable';

interface ImportModalProps {
  open: boolean;
  onClose: () => void;
  rules: CategorizationRule[];
  onImportTransactions: (txns: Transaction[], skipDuplicates: boolean) => number;
  onLoadSample: () => void;
}

type ImportMode =
  | { kind: 'pick' }
  | {
      kind: 'csv';
      fileName: string;
      rows: string[][];
      preset: CsvPresetId;
      mapping: CsvColumnMapping;
    }
  | {
      kind: 'ofx';
      fileName: string;
      result: OfxParseResult;
    }
  | {
      kind: 'pdf';
      fileName: string;
      pageCount: number;
      likelyScanned: boolean;
      rows: PdfVerificationRow[];
    };

export function ImportModal({
  open,
  onClose,
  rules,
  onImportTransactions,
  onLoadSample,
}: ImportModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<ImportMode>({ kind: 'pick' });
  const [accountOverride, setAccountOverride] = useState('');
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setMode({ kind: 'pick' });
      setError(null);
      setAccountOverride('');
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleClose = () => {
    setMode({ kind: 'pick' });
    setError(null);
    onClose();
  };

  const handleFile = async (file: File) => {
    setError(null);
    setIsParsing(true);
    try {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.pdf')) {
        const buffer = await file.arrayBuffer();
        const result = await parsePdfStatementFile(buffer, rules);
        setAccountOverride(file.name.replace(/\.pdf$/i, ''));
        setMode({
          kind: 'pdf',
          fileName: file.name,
          pageCount: result.pageCount,
          likelyScanned: result.likelyScanned,
          rows: result.rows,
        });
      } else if (lower.endsWith('.ofx') || lower.endsWith('.qfx')) {
        const text = await file.text();
        const result = parseOfx(text, rules, file.name.replace(/\.(ofx|qfx)$/i, ''));
        if (result.transactions.length === 0) {
          setError('No <STMTTRN> transaction blocks found in this OFX/QFX file.');
          return;
        }
        setAccountOverride(result.accountLabel);
        setMode({ kind: 'ofx', fileName: file.name, result });
      } else {
        const text = await file.text();
        const grid = parseCsvRows(text);
        if (grid.rows.length < 1) {
          setError('The selected CSV/TSV file appears to be empty.');
          return;
        }
        const detection = detectCsvPreset(grid.rows);
        setAccountOverride(detection.label);
        setMode({
          kind: 'csv',
          fileName: file.name,
          rows: grid.rows,
          preset: detection.preset,
          mapping: detection.mapping,
        });
      }
    } catch (err) {
      setError(`Could not parse "${file.name}": ${(err as Error).message}`);
    } finally {
      setIsParsing(false);
    }
  };

  const csvPreviewTxns = useMemo(() => {
    if (mode.kind !== 'csv') return [];
    return applyCsvMapping(
      mode.rows,
      mode.mapping,
      rules,
      accountOverride.trim() || getPresetLabel(mode.preset)
    );
  }, [mode, rules, accountOverride]);

  const handleConfirm = () => {
    let toImport: Transaction[] = [];
    if (mode.kind === 'csv') {
      toImport = csvPreviewTxns;
    } else if (mode.kind === 'ofx') {
      toImport = mode.result.transactions.map((t) => ({
        ...t,
        account: accountOverride.trim() || t.account,
      }));
    } else if (mode.kind === 'pdf') {
      toImport = mode.rows
        .filter((r) => r.included && r.date && r.description.trim() && r.amount > 0)
        .map((r) => ({
          id: createId('pdf'),
          date: r.date,
          description: r.description.trim(),
          amount: Math.round((r.isCredit ? r.amount : -r.amount) * 100) / 100,
          category: r.category,
          account: accountOverride.trim() || 'PDF Statement',
          source: 'pdf' as const,
          manualCategory: true,
        }));
    }

    if (toImport.length === 0) {
      setError('No valid transactions selected to import.');
      return;
    }

    onImportTransactions(toImport, skipDuplicates);
    handleClose();
  };

  const columnOptions = useMemo(() => {
    if (mode.kind !== 'csv') return [];
    const first = mode.rows[0] ?? [];
    return first.map((cell, idx) => ({
      idx,
      label: mode.mapping.hasHeader ? `Col ${idx + 1}: ${cell || '(empty)'}` : `Column ${idx + 1} (${cell.slice(0, 14)})`,
    }));
  }, [mode]);

  return (
    <dialog
      ref={dialogRef}
      data-size={mode.kind === 'pdf' ? 'lg' : undefined}
      onClose={handleClose}
      onClick={(e) => {
        if (e.target === dialogRef.current) handleClose();
      }}
      aria-labelledby="import-dialog-title"
    >
      {/* Modal header */}
      <div
        className="flex items-center justify-between border-b px-5 py-3.5"
        style={{ borderColor: 'var(--border)' }}
      >
        <div>
          <h2 id="import-dialog-title" className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
            {mode.kind === 'pick'
              ? 'Import Statement'
              : mode.kind === 'csv'
                ? `Review CSV / TSV — ${mode.fileName}`
                : mode.kind === 'ofx'
                  ? `Review OFX / QFX — ${mode.fileName}`
                  : `Verify PDF Statement — ${mode.fileName}`}
          </h2>
          <p className="text-xs" style={{ color: 'var(--ink-subtle)' }}>
            Processed 100% in-browser. No files leave your device.
          </p>
        </div>
        <button type="button" onClick={handleClose} className="btn btn-ghost px-2 py-1" aria-label="Close dialog">
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Modal body */}
      <div className="min-h-0 flex-1 overflow-auto p-5">
        {error && (
          <div
            className="mb-4 rounded-lg border px-3.5 py-2.5 text-xs"
            style={{
              backgroundColor: 'var(--rose-soft)',
              borderColor: 'var(--rose-border)',
              color: 'var(--rose)',
            }}
          >
            {error}
          </div>
        )}

        {mode.kind === 'pick' && (
          <div className="space-y-4">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const f = e.dataTransfer.files?.[0];
                if (f) void handleFile(f);
              }}
              onClick={() => fileInputRef.current?.click()}
              className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors"
              style={{
                borderColor: isDragging ? 'var(--emerald)' : 'var(--border-strong)',
                backgroundColor: isDragging ? 'var(--emerald-soft)' : 'var(--surface-subtle)',
              }}
            >
              <Upload className="mb-3 h-8 w-8" style={{ color: 'var(--emerald)' }} />
              <p className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                {isParsing ? 'Parsing statement locally…' : 'Drop CSV, TSV, OFX, QFX, or PDF statement here'}
              </p>
              <p className="mt-1 text-xs" style={{ color: 'var(--ink-subtle)' }}>
                or click to browse from your computer
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.tsv,.txt,.ofx,.qfx,.pdf"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleFile(f);
                  e.target.value = '';
                }}
              />
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div className="panel-subtle p-3 text-xs">
                <div className="mb-1 flex items-center gap-1.5 font-semibold" style={{ color: 'var(--emerald)' }}>
                  <FileSpreadsheet className="h-3.5 w-3.5" /> CSV / TSV
                </div>
                <p style={{ color: 'var(--ink-subtle)' }}>
                  Chase, Amex, Capital One, BofA, Mint &amp; custom mapping override.
                </p>
              </div>
              <div className="panel-subtle p-3 text-xs">
                <div className="mb-1 flex items-center gap-1.5 font-semibold" style={{ color: 'var(--steel)' }}>
                  <FileSpreadsheet className="h-3.5 w-3.5" /> OFX / QFX
                </div>
                <p style={{ color: 'var(--ink-subtle)' }}>
                  Both legacy SGML v1 and modern XML v2 statement downloads.
                </p>
              </div>
              <div className="panel-subtle p-3 text-xs">
                <div className="mb-1 flex items-center gap-1.5 font-semibold" style={{ color: 'var(--ink)' }}>
                  <FileText className="h-3.5 w-3.5" /> Bank PDF
                </div>
                <p style={{ color: 'var(--ink-subtle)' }}>
                  Extracts rows with PDF.js and routes through mandatory review table.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between border-t pt-3.5" style={{ borderColor: 'var(--border)' }}>
              <span className="text-xs" style={{ color: 'var(--ink-subtle)' }}>
                Want to explore immediately without a statement?
              </span>
              <button
                type="button"
                onClick={() => {
                  onLoadSample();
                  handleClose();
                }}
                className="btn text-xs"
              >
                <Sparkles className="h-3.5 w-3.5" style={{ color: 'var(--emerald)' }} />
                Load Sample 6-Month Family Ledger
              </button>
            </div>
          </div>
        )}

        {mode.kind === 'csv' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <span
                  className="rounded border px-2 py-0.5 font-semibold"
                  style={{
                    backgroundColor: 'var(--emerald-soft)',
                    borderColor: 'var(--emerald-border)',
                    color: 'var(--emerald)',
                  }}
                >
                  Detected: {getPresetLabel(mode.preset)}
                </span>
                <span className="font-mono-num" style={{ color: 'var(--ink-subtle)' }}>
                  {csvPreviewTxns.length} valid rows parsed
                </span>
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs" style={{ color: 'var(--ink-muted)' }}>
                Account label:
                <input
                  type="text"
                  value={accountOverride}
                  onChange={(e) => setAccountOverride(e.target.value)}
                  className="input-ctrl w-40 py-1 text-xs"
                />
              </label>
            </div>

            {/* Manual column-mapping override UI */}
            <div className="panel-subtle grid grid-cols-2 gap-2.5 p-3 text-xs sm:grid-cols-4">
              <label className="flex flex-col gap-1">
                <span style={{ color: 'var(--ink-subtle)' }}>Date Column</span>
                <select
                  value={mode.mapping.dateCol}
                  onChange={(e) =>
                    setMode({
                      ...mode,
                      mapping: { ...mode.mapping, dateCol: Number(e.target.value) },
                    })
                  }
                  className="input-ctrl py-1 text-xs"
                >
                  {columnOptions.map((o) => (
                    <option key={o.idx} value={o.idx}>{o.label}</option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span style={{ color: 'var(--ink-subtle)' }}>Description Column</span>
                <select
                  value={mode.mapping.descriptionCol}
                  onChange={(e) =>
                    setMode({
                      ...mode,
                      mapping: { ...mode.mapping, descriptionCol: Number(e.target.value) },
                    })
                  }
                  className="input-ctrl py-1 text-xs"
                >
                  {columnOptions.map((o) => (
                    <option key={o.idx} value={o.idx}>{o.label}</option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span style={{ color: 'var(--ink-subtle)' }}>Amount Mode</span>
                <select
                  value={mode.mapping.amountMode}
                  onChange={(e) =>
                    setMode({
                      ...mode,
                      mapping: {
                        ...mode.mapping,
                        amountMode: e.target.value as 'signed' | 'split',
                      },
                    })
                  }
                  className="input-ctrl py-1 text-xs"
                >
                  <option value="signed">Single Amount Column</option>
                  <option value="split">Separate Debit / Credit</option>
                </select>
              </label>

              {mode.mapping.amountMode === 'signed' ? (
                <label className="flex flex-col gap-1">
                  <span style={{ color: 'var(--ink-subtle)' }}>Amount Column</span>
                  <select
                    value={mode.mapping.amountCol}
                    onChange={(e) =>
                      setMode({
                        ...mode,
                        mapping: { ...mode.mapping, amountCol: Number(e.target.value) },
                      })
                    }
                    className="input-ctrl py-1 text-xs"
                  >
                    {columnOptions.map((o) => (
                      <option key={o.idx} value={o.idx}>{o.label}</option>
                    ))}
                  </select>
                </label>
              ) : (
                <>
                  <label className="flex flex-col gap-1">
                    <span style={{ color: 'var(--ink-subtle)' }}>Debit Column</span>
                    <select
                      value={mode.mapping.debitCol}
                      onChange={(e) =>
                        setMode({
                          ...mode,
                          mapping: { ...mode.mapping, debitCol: Number(e.target.value) },
                        })
                      }
                      className="input-ctrl py-1 text-xs"
                    >
                      <option value={-1}>—</option>
                      {columnOptions.map((o) => (
                        <option key={o.idx} value={o.idx}>{o.label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1">
                    <span style={{ color: 'var(--ink-subtle)' }}>Credit Column</span>
                    <select
                      value={mode.mapping.creditCol}
                      onChange={(e) =>
                        setMode({
                          ...mode,
                          mapping: { ...mode.mapping, creditCol: Number(e.target.value) },
                        })
                      }
                      className="input-ctrl py-1 text-xs"
                    >
                      <option value={-1}>—</option>
                      {columnOptions.map((o) => (
                        <option key={o.idx} value={o.idx}>{o.label}</option>
                      ))}
                    </select>
                  </label>
                </>
              )}

              <label className="flex cursor-pointer items-center gap-1.5 self-end pb-1">
                <input
                  type="checkbox"
                  checked={mode.mapping.invertSign}
                  onChange={(e) =>
                    setMode({
                      ...mode,
                      mapping: { ...mode.mapping, invertSign: e.target.checked },
                    })
                  }
                />
                <span>Flip signs (e.g. Amex)</span>
              </label>

              <label className="flex cursor-pointer items-center gap-1.5 self-end pb-1">
                <input
                  type="checkbox"
                  checked={mode.mapping.hasHeader}
                  onChange={(e) =>
                    setMode({
                      ...mode,
                      mapping: { ...mode.mapping, hasHeader: e.target.checked },
                    })
                  }
                />
                <span>First row is header</span>
              </label>
            </div>

            {/* Preview table */}
            <div className="max-h-56 overflow-auto rounded-lg border" style={{ borderColor: 'var(--border)' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Description</th>
                    <th>Category</th>
                    <th className="text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {csvPreviewTxns.slice(0, 8).map((t) => (
                    <tr key={t.id}>
                      <td className="font-mono-num text-xs">{t.date}</td>
                      <td>{t.description}</td>
                      <td className="text-xs capitalize" style={{ color: 'var(--ink-muted)' }}>{t.category}</td>
                      <td
                        className="font-mono-num text-right"
                        style={{ color: t.amount >= 0 ? 'var(--emerald)' : 'var(--ink)' }}
                      >
                        {formatCurrency(t.amount, { signed: t.amount > 0 })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {mode.kind === 'ofx' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <span
                  className="rounded border px-2 py-0.5 font-semibold"
                  style={{
                    backgroundColor: 'var(--steel-soft)',
                    borderColor: 'var(--steel-border)',
                    color: 'var(--steel)',
                  }}
                >
                  OFX {mode.result.format}
                </span>
                <span className="font-mono-num" style={{ color: 'var(--ink-subtle)' }}>
                  {mode.result.transactions.length} transactions · {mode.result.currency}
                </span>
              </div>
              <label className="inline-flex items-center gap-1.5" style={{ color: 'var(--ink-muted)' }}>
                Account:
                <input
                  type="text"
                  value={accountOverride}
                  onChange={(e) => setAccountOverride(e.target.value)}
                  className="input-ctrl w-44 py-1 text-xs"
                />
              </label>
            </div>
            <div className="max-h-64 overflow-auto rounded-lg border" style={{ borderColor: 'var(--border)' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Description</th>
                    <th>FITID</th>
                    <th className="text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {mode.result.transactions.slice(0, 12).map((t) => (
                    <tr key={t.id}>
                      <td className="font-mono-num text-xs">{t.date}</td>
                      <td>{t.description}</td>
                      <td className="font-mono-num text-[11px]" style={{ color: 'var(--ink-subtle)' }}>
                        {t.fitId ?? '—'}
                      </td>
                      <td
                        className="font-mono-num text-right"
                        style={{ color: t.amount >= 0 ? 'var(--emerald)' : 'var(--ink)' }}
                      >
                        {formatCurrency(t.amount, { signed: t.amount > 0 })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {mode.kind === 'pdf' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-end gap-2 text-xs">
              <label className="inline-flex items-center gap-1.5" style={{ color: 'var(--ink-muted)' }}>
                Account label:
                <input
                  type="text"
                  value={accountOverride}
                  onChange={(e) => setAccountOverride(e.target.value)}
                  className="input-ctrl w-48 py-1 text-xs"
                />
              </label>
            </div>
            <PdfVerificationTable
              rows={mode.rows}
              onChangeRows={(rows) => setMode({ ...mode, rows })}
              pageCount={mode.pageCount}
              likelyScanned={mode.likelyScanned}
            />
          </div>
        )}
      </div>

      {/* Modal footer */}
      {mode.kind !== 'pick' && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-3"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}
        >
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs" style={{ color: 'var(--ink-muted)' }}>
            <input
              type="checkbox"
              checked={skipDuplicates}
              onChange={(e) => setSkipDuplicates(e.target.checked)}
              className="h-3.5 w-3.5"
            />
            <span>Skip exact duplicates already in ledger</span>
          </label>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setMode({ kind: 'pick' })} className="btn">
              Back
            </button>
            <button type="button" onClick={handleConfirm} className="btn btn-primary">
              {mode.kind === 'pdf'
                ? `Approve & Merge (${mode.rows.filter((r) => r.included).length})`
                : mode.kind === 'csv'
                  ? `Import ${csvPreviewTxns.length} Transactions`
                  : `Import ${mode.result.transactions.length} Transactions`}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
