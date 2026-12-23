import {
  FileSpreadsheet,
  FileText,
  Lock,
  Repeat,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';

interface EmptyStateProps {
  onLoadSample: () => void;
  onOpenImport: () => void;
  onOpenVault: () => void;
}

export function EmptyState({ onLoadSample, onOpenImport, onOpenVault }: EmptyStateProps) {
  return (
    <div className="relative overflow-hidden rounded-xl border" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
      <div className="hero-grid-bg pointer-events-none absolute inset-0 opacity-60" aria-hidden="true" />
      <div className="relative mx-auto max-w-4xl px-6 py-14 text-center sm:px-10 sm:py-16">
        <div
          className="mx-auto mb-5 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium"
          style={{
            borderColor: 'var(--emerald-border)',
            backgroundColor: 'var(--emerald-soft)',
            color: 'var(--emerald)',
          }}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>Zero-server personal finance terminal</span>
        </div>

        <h1
          className="mx-auto max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl"
          style={{ color: 'var(--ink)' }}
        >
          Crystal-clear cash flow, straight from your bank statements.
        </h1>

        <p
          className="mx-auto mt-3.5 max-w-xl text-sm leading-relaxed sm:text-[15px]"
          style={{ color: 'var(--ink-muted)' }}
        >
          Drop in CSV/TSV exports, OFX/QFX files, or PDF bank statements. Inspect Sankey money flow,
          catch silent subscription price hikes and duplicate charges, and back up with AES-256-GCM encryption—all in your browser.
        </p>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onLoadSample}
            className="btn btn-primary px-5 py-2.5 text-sm font-semibold"
          >
            <Sparkles className="h-4 w-4" />
            <span>Load Sample 6-Month Family Ledger</span>
          </button>
          <button
            type="button"
            onClick={onOpenImport}
            className="btn px-4 py-2.5 text-sm"
          >
            <Upload className="h-4 w-4" style={{ color: 'var(--emerald)' }} />
            <span>Import Statement File</span>
          </button>
          <button
            type="button"
            onClick={onOpenVault}
            className="btn px-4 py-2.5 text-sm"
          >
            <Lock className="h-4 w-4" style={{ color: 'var(--steel)' }} />
            <span>Restore .vault Backup</span>
          </button>
        </div>

        {/* Capability strip */}
        <div className="mt-12 grid grid-cols-1 gap-3 text-left sm:grid-cols-3">
          <div className="panel-subtle p-4">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--emerald)' }}>
              <FileSpreadsheet className="h-4 w-4" />
              <span>Multi-Format Import</span>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
              Auto-detects Chase, Amex, Capital One, Bank of America, Mint, and generic CSV/TSV, plus OFX/QFX SGML &amp; XML.
            </p>
          </div>
          <div className="panel-subtle p-4">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--steel)' }}>
              <FileText className="h-4 w-4" />
              <span>Verified PDF Parsing</span>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
              Extracts rows locally via in-thread PDF.js and routes every PDF import through an interactive edit &amp; approval table.
            </p>
          </div>
          <div className="panel-subtle p-4">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--rose)' }}>
              <Repeat className="h-4 w-4" />
              <span>Anomaly Detection</span>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
              Normalizes merchant names, tracks monthly &amp; annual subscriptions, and flags price hikes and duplicate charges.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
