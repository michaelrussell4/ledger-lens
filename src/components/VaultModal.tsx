import { useEffect, useRef, useState } from 'react';
import { Download, KeyRound, Lock, ShieldCheck, Trash2, Upload, X } from 'lucide-react';
import type { CategorizationRule, Transaction } from '../types/ledger';
import { decryptVault, encryptVault, VAULT_ITERATIONS } from '../utils/vaultCrypto';

interface VaultModalProps {
  open: boolean;
  onClose: () => void;
  transactions: Transaction[];
  rules: CategorizationRule[];
  onRestoreVault: (
    transactions: Transaction[],
    rules: CategorizationRule[],
    mode: 'replace' | 'merge'
  ) => void;
  onClearLedger: () => void;
}

export function VaultModal({
  open,
  onClose,
  transactions,
  rules,
  onRestoreVault,
  onClearLedger,
}: VaultModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<'export' | 'import'>('export');
  const [passphrase, setPassphrase] = useState('');
  const [confirmPassphrase, setConfirmPassphrase] = useState('');
  const [vaultFile, setVaultFile] = useState<File | null>(null);
  const [restoreMode, setRestoreMode] = useState<'replace' | 'merge'>('replace');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setPassphrase('');
      setConfirmPassphrase('');
      setVaultFile(null);
      setStatus(null);
      setError(null);
      setConfirmClear(false);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleClose = () => {
    onClose();
  };

  const handleExport = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatus(null);
    if (passphrase.length < 4) {
      setError('Passphrase must be at least 4 characters.');
      return;
    }
    if (passphrase !== confirmPassphrase) {
      setError('Passphrases do not match.');
      return;
    }
    setBusy(true);
    try {
      const encrypted = await encryptVault(transactions, rules, passphrase);
      const blob = new Blob([encrypted], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ledger-lens-${new Date().toISOString().slice(0, 10)}.vault`;
      a.click();
      URL.revokeObjectURL(url);
      setStatus(`Encrypted backup downloaded (${transactions.length} transactions, ${rules.length} rules).`);
      setPassphrase('');
      setConfirmPassphrase('');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatus(null);
    if (!vaultFile) {
      setError('Please select a .vault file.');
      return;
    }
    if (!passphrase) {
      setError('Enter the vault passphrase.');
      return;
    }
    setBusy(true);
    try {
      const text = await vaultFile.text();
      const payload = await decryptVault(text, passphrase);
      onRestoreVault(payload.transactions, payload.rules, restoreMode);
      setStatus(
        `Restored ${payload.transactions.length} transactions and ${payload.rules.length} rules (${restoreMode}).`
      );
      setPassphrase('');
      setVaultFile(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      data-size="sm"
      onClose={handleClose}
      onClick={(e) => {
        if (e.target === dialogRef.current) handleClose();
      }}
      aria-labelledby="vault-dialog-title"
    >
      <div
        className="flex items-center justify-between border-b px-5 py-3.5"
        style={{ borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-2">
          <Lock className="h-4 w-4" style={{ color: 'var(--steel)' }} />
          <h2 id="vault-dialog-title" className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
            Encrypted Vault Backup
          </h2>
        </div>
        <button type="button" onClick={handleClose} className="btn btn-ghost px-2 py-1" aria-label="Close vault dialog">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-4 p-5">
        <div
          className="flex items-center gap-2 rounded-lg border px-3 py-2 text-[11px]"
          style={{
            backgroundColor: 'var(--emerald-soft)',
            borderColor: 'var(--emerald-border)',
            color: 'var(--emerald)',
          }}
        >
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span className="font-mono-num">
            AES-256-GCM · PBKDF2-SHA256 ({VAULT_ITERATIONS.toLocaleString()} iterations) · 16B salt · 12B IV
          </span>
        </div>

        {/* Tab switch */}
        <div className="grid grid-cols-2 gap-1 rounded-lg border p-1" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-subtle)' }}>
          <button
            type="button"
            onClick={() => {
              setTab('export');
              setError(null);
              setStatus(null);
            }}
            className="cursor-pointer rounded-md py-1.5 text-xs font-medium transition-colors"
            style={
              tab === 'export'
                ? { backgroundColor: 'var(--surface)', color: 'var(--ink)', boxShadow: 'var(--shadow-sm)' }
                : { color: 'var(--ink-muted)' }
            }
          >
            Export .vault
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('import');
              setError(null);
              setStatus(null);
            }}
            className="cursor-pointer rounded-md py-1.5 text-xs font-medium transition-colors"
            style={
              tab === 'import'
                ? { backgroundColor: 'var(--surface)', color: 'var(--ink)', boxShadow: 'var(--shadow-sm)' }
                : { color: 'var(--ink-muted)' }
            }
          >
            Import .vault
          </button>
        </div>

        {error && (
          <div
            className="rounded-lg border px-3 py-2 text-xs"
            style={{
              backgroundColor: 'var(--rose-soft)',
              borderColor: 'var(--rose-border)',
              color: 'var(--rose)',
            }}
          >
            {error}
          </div>
        )}

        {status && (
          <div
            className="rounded-lg border px-3 py-2 text-xs"
            style={{
              backgroundColor: 'var(--emerald-soft)',
              borderColor: 'var(--emerald-border)',
              color: 'var(--emerald)',
            }}
          >
            {status}
          </div>
        )}

        {tab === 'export' ? (
          <form onSubmit={handleExport} className="space-y-3">
            <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
              Encrypts all <strong>{transactions.length}</strong> transactions and <strong>{rules.length}</strong> rules locally. Remember your passphrase—there is no recovery backdoor.
            </p>
            <label className="block space-y-1 text-xs">
              <span style={{ color: 'var(--ink-subtle)' }}>Passphrase</span>
              <div className="input-icon-group w-full">
                <KeyRound
                  className="h-3.5 w-3.5 shrink-0"
                  style={{ color: 'var(--ink-subtle)' }}
                  aria-hidden="true"
                />
                <input
                  type="password"
                  required
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  placeholder="Enter strong passphrase"
                  className="input-icon-field"
                />
              </div>
            </label>
            <label className="block space-y-1 text-xs">
              <span style={{ color: 'var(--ink-subtle)' }}>Confirm Passphrase</span>
              <input
                type="password"
                required
                value={confirmPassphrase}
                onChange={(e) => setConfirmPassphrase(e.target.value)}
                placeholder="Re-enter passphrase"
                className="input-ctrl w-full"
              />
            </label>
            <button type="submit" disabled={busy} className="btn btn-primary w-full py-2">
              <Download className="h-4 w-4" />
              <span>{busy ? 'Encrypting with PBKDF2…' : 'Download Encrypted .vault'}</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleImport} className="space-y-3">
            <label className="block space-y-1 text-xs">
              <span style={{ color: 'var(--ink-subtle)' }}>Vault File (.vault)</span>
              <input
                type="file"
                accept=".vault,.json"
                onChange={(e) => setVaultFile(e.target.files?.[0] ?? null)}
                className="input-ctrl w-full text-xs"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span style={{ color: 'var(--ink-subtle)' }}>Passphrase</span>
              <input
                type="password"
                required
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                placeholder="Enter vault passphrase"
                className="input-ctrl w-full"
              />
            </label>
            <div className="flex items-center gap-4 text-xs" style={{ color: 'var(--ink-muted)' }}>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="radio"
                  name="restoreMode"
                  checked={restoreMode === 'replace'}
                  onChange={() => setRestoreMode('replace')}
                />
                <span>Replace local ledger</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="radio"
                  name="restoreMode"
                  checked={restoreMode === 'merge'}
                  onChange={() => setRestoreMode('merge')}
                />
                <span>Merge with existing</span>
              </label>
            </div>
            <button type="submit" disabled={busy} className="btn btn-primary w-full py-2">
              <Upload className="h-4 w-4" />
              <span>{busy ? 'Decrypting…' : 'Unlock & Restore Vault'}</span>
            </button>
          </form>
        )}

        {/* Clear local storage */}
        <div className="border-t pt-3" style={{ borderColor: 'var(--border)' }}>
          {!confirmClear ? (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="btn btn-ghost w-full text-xs"
              style={{ color: 'var(--rose)' }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear Local Ledger Data</span>
            </button>
          ) : (
            <div className="flex items-center justify-between gap-2 text-xs">
              <span style={{ color: 'var(--rose)' }}>Permanently wipe local ledger?</span>
              <div className="flex gap-1.5">
                <button type="button" onClick={() => setConfirmClear(false)} className="btn py-1 text-xs">
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClearLedger();
                    setConfirmClear(false);
                    setStatus('Local ledger cleared.');
                  }}
                  className="btn btn-danger py-1 text-xs"
                >
                  Confirm Wipe
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
