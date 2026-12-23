export function formatCurrency(amount: number, opts?: { signed?: boolean; compact?: boolean }): string {
  const abs = Math.abs(amount);
  const compact = opts?.compact ?? false;
  let formatted: string;
  if (compact && abs >= 1000) {
    formatted = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      notation: 'compact',
      maximumFractionDigits: abs >= 10000 ? 1 : 1,
    }).format(abs);
  } else {
    formatted = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(abs);
  }

  if (amount < 0) return `−${formatted}`;
  if (opts?.signed && amount > 0) return `+${formatted}`;
  return formatted;
}

export function formatPercent(value: number, digits = 1): string {
  return `${value.toFixed(digits)}%`;
}

export function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return ym;
  const date = new Date(Date.UTC(y, m - 1, 1));
  return date.toLocaleDateString('en-US', { month: 'short', year: '2-digit', timeZone: 'UTC' });
}

export function formatDateShort(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

export function createId(prefix = 'tx'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Generates a deterministic deduplication key for a transaction.
 */
export function transactionFingerprint(tx: {
  date: string;
  amount: number;
  description: string;
  fitId?: string;
}): string {
  if (tx.fitId) return `fit:${tx.fitId.trim().toLowerCase()}`;
  const normDesc = tx.description.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 28);
  return `${tx.date}|${tx.amount.toFixed(2)}|${normDesc}`;
}
