import { useEffect, useState } from 'react';
import {
  Activity,
  ListOrdered,
  Lock,
  Moon,
  Repeat,
  SlidersHorizontal,
  Sun,
  Upload,
} from 'lucide-react';

export type TabId = 'overview' | 'ledger' | 'subscriptions' | 'rules';

interface HeaderProps {
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
  anomalyCount: number;
  transactionCount: number;
  onOpenImport: () => void;
  onOpenVault: () => void;
}

function getSystemScheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function getRenderedScheme(): 'light' | 'dark' {
  try {
    const stored = localStorage.getItem('color-scheme');
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    // ignore storage errors
  }
  return getSystemScheme();
}

export function Header({
  activeTab,
  onTabChange,
  anomalyCount,
  transactionCount,
  onOpenImport,
  onOpenVault,
}: HeaderProps) {
  const [renderedScheme, setRenderedScheme] = useState<'light' | 'dark'>(getRenderedScheme);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const sync = () => setRenderedScheme(getRenderedScheme());
    mq.addEventListener('change', sync);
    window.addEventListener('storage', sync);
    return () => {
      mq.removeEventListener('change', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  // Modern Web Guidance two-state toggle: divergence checked only at storage time
  const toggleTheme = () => {
    const target: 'light' | 'dark' = renderedScheme === 'dark' ? 'light' : 'dark';
    const system = getSystemScheme();
    const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
    if (target === system) {
      try {
        localStorage.removeItem('color-scheme');
      } catch {
        // ignore
      }
      if (meta) meta.content = 'light dark';
    } else {
      try {
        localStorage.setItem('color-scheme', target);
      } catch {
        // ignore
      }
      if (meta) meta.content = target;
    }
    setRenderedScheme(target);
  };

  const tabs: Array<{ id: TabId; label: string; icon: typeof Activity; badge?: number; badgeTone?: 'rose' | 'neutral' }> = [
    { id: 'overview', label: 'Overview', icon: Activity },
    {
      id: 'ledger',
      label: 'Ledger',
      icon: ListOrdered,
      badge: transactionCount > 0 ? transactionCount : undefined,
      badgeTone: 'neutral',
    },
    {
      id: 'subscriptions',
      label: 'Subscriptions',
      icon: Repeat,
      badge: anomalyCount > 0 ? anomalyCount : undefined,
      badgeTone: 'rose',
    },
    { id: 'rules', label: 'Rules', icon: SlidersHorizontal },
  ];

  return (
    <header
      className="sticky top-0 z-30 border-b backdrop-blur-md"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--surface) 88%, transparent)',
        borderColor: 'var(--border)',
      }}
    >
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        {/* Brand */}
        <div className="flex items-center gap-2.5">
          <svg
            width="28"
            height="28"
            viewBox="0 0 32 32"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect width="32" height="32" rx="8" fill="#0B1115" />
            <rect x="0.75" y="0.75" width="30.5" height="30.5" rx="7.25" stroke="#1E2C36" strokeWidth="1.5" />
            <path d="M7 22V14.5M12.5 22V10M18 22V16.5" stroke="#38BDF8" strokeWidth="2.5" strokeLinecap="round" opacity="0.85" />
            <path d="M23.5 22V8.5" stroke="#10B981" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="23.5" cy="8.5" r="2.25" fill="#10B981" />
            <path d="M6.5 23.5H25.5" stroke="#64748B" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <div className="flex flex-col leading-none">
            <div className="flex items-center gap-2">
              <span className="text-[15px] font-semibold tracking-tight" style={{ color: 'var(--ink)' }}>
                LedgerLens
              </span>
              <span
                className="hidden rounded border px-1.5 py-0.5 font-mono-num text-[10px] font-medium uppercase tracking-wider sm:inline-flex"
                style={{
                  borderColor: 'var(--emerald-border)',
                  backgroundColor: 'var(--emerald-soft)',
                  color: 'var(--emerald)',
                }}
              >
                Local-Only
              </span>
            </div>
          </div>
        </div>

        {/* Nav tabs */}
        <nav aria-label="Primary" className="order-3 flex w-full items-center gap-1 overflow-x-auto sm:order-2 sm:w-auto">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors whitespace-nowrap"
                style={{
                  backgroundColor: active ? 'var(--surface-subtle)' : 'transparent',
                  color: active ? 'var(--ink)' : 'var(--ink-muted)',
                  border: active ? '1px solid var(--border-strong)' : '1px solid transparent',
                }}
                aria-current={active ? 'page' : undefined}
              >
                <Icon className="h-3.5 w-3.5" style={{ color: active ? 'var(--emerald)' : 'var(--ink-subtle)' }} />
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span
                    className="font-mono-num rounded px-1.5 py-px text-[11px] font-semibold leading-tight"
                    style={
                      tab.badgeTone === 'rose'
                        ? {
                            backgroundColor: 'var(--rose-soft)',
                            color: 'var(--rose)',
                            border: '1px solid var(--rose-border)',
                          }
                        : {
                            backgroundColor: 'var(--surface)',
                            color: 'var(--ink-subtle)',
                            border: '1px solid var(--border)',
                          }
                    }
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Actions */}
        <div className="order-2 flex items-center gap-2 sm:order-3">
          <button type="button" onClick={onOpenVault} className="btn" title="AES-256-GCM encrypted vault backup">
            <Lock className="h-3.5 w-3.5" style={{ color: 'var(--steel)' }} />
            <span className="hidden md:inline">Vault</span>
          </button>
          <button type="button" onClick={onOpenImport} className="btn btn-primary">
            <Upload className="h-3.5 w-3.5" />
            <span>Import</span>
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            className="btn px-2"
            aria-label={renderedScheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title={renderedScheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            {renderedScheme === 'dark' ? (
              <Sun className="h-4 w-4" style={{ color: 'var(--amber)' }} />
            ) : (
              <Moon className="h-4 w-4" style={{ color: 'var(--ink-muted)' }} />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
