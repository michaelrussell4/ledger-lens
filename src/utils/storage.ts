import type { CategorizationRule, LedgerState, Transaction } from '../types/ledger';
import { DEFAULT_RULES } from '../data/categories';

const STORAGE_KEY = 'ledger-lens:state:v1';

export function loadLedgerState(): LedgerState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { transactions: [], rules: DEFAULT_RULES };
    const parsed = JSON.parse(raw) as Partial<LedgerState>;
    const transactions: Transaction[] = Array.isArray(parsed.transactions)
      ? parsed.transactions
      : [];
    const rules: CategorizationRule[] =
      Array.isArray(parsed.rules) && parsed.rules.length > 0 ? parsed.rules : DEFAULT_RULES;
    return { transactions, rules };
  } catch {
    return { transactions: [], rules: DEFAULT_RULES };
  }
}

export function saveLedgerState(state: LedgerState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota or storage-denied errors gracefully
  }
}

export function clearLedgerState(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}
