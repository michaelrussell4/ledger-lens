import { ShieldCheck } from 'lucide-react';

export function Footer() {
  return (
    <footer
      className="mt-12 border-t py-5"
      style={{ borderColor: 'var(--border)', color: 'var(--ink-subtle)' }}
    >
      <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-2 px-4 text-xs sm:flex-row sm:px-6">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-3.5 w-3.5" style={{ color: 'var(--emerald)' }} />
          <span>
            LedgerLens processes all CSV, OFX/QFX, and PDF statements locally in your browser. Zero server uploads.
          </span>
        </div>
        <div className="flex items-center gap-4">
          <span className="font-mono-num">AES-256-GCM · PBKDF2 250k</span>
          <a
            href="https://michaelrussell4.github.io/"
            className="font-medium underline-offset-4 hover:underline"
            style={{ color: 'var(--ink-muted)' }}
          >
            michaelrussell4.github.io
          </a>
        </div>
      </div>
    </footer>
  );
}
