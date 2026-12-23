export type TransactionSource = 'csv' | 'ofx' | 'pdf' | 'manual' | 'sample';

export type CategoryId =
  | 'income'
  | 'housing'
  | 'groceries'
  | 'dining'
  | 'utilities'
  | 'subscriptions'
  | 'transportation'
  | 'kids'
  | 'healthcare'
  | 'shopping'
  | 'travel'
  | 'transfer'
  | 'other';

export interface CategoryMeta {
  id: CategoryId;
  label: string;
  color: string;
  kind: 'income' | 'expense' | 'transfer';
}

export interface Transaction {
  id: string;
  /** ISO YYYY-MM-DD */
  date: string;
  /** Raw merchant / bank description */
  description: string;
  /** Signed amount: positive = inflow/income/refund, negative = expense/outflow */
  amount: number;
  category: CategoryId;
  account: string;
  source: TransactionSource;
  fitId?: string;
  memo?: string;
  /** True when user explicitly assigned category so re-applying rules respects or overrides per flag */
  manualCategory?: boolean;
}

export interface CategorizationRule {
  id: string;
  pattern: string;
  isRegex: boolean;
  category: CategoryId;
  enabled: boolean;
  label?: string;
}

export type Cadence = 'monthly' | 'annual';

export interface RecurringItem {
  id: string;
  merchantKey: string;
  displayName: string;
  cadence: Cadence;
  occurrences: number;
  averageAmount: number;
  lastAmount: number;
  firstAmount: number;
  monthlyEquivalent: number;
  annualizedCost: number;
  lastDate: string;
  nextExpectedDate: string;
  category: CategoryId;
  hasPriceHike: boolean;
  priceHikePct: number;
  transactionIds: string[];
  history: Array<{ id: string; date: string; amount: number }>;
}

export type AnomalyType = 'price-hike' | 'duplicate';

export interface AnomalyFlag {
  id: string;
  type: AnomalyType;
  merchantKey: string;
  displayName: string;
  date: string;
  amount: number;
  /** For price-hike: previous amount; for duplicate: original transaction amount */
  referenceAmount: number;
  referenceDate: string;
  deltaPct?: number;
  message: string;
  transactionIds: string[];
}

export interface MonthlyBucket {
  month: string; // YYYY-MM
  label: string; // e.g. Jul 26
  income: number;
  expenses: number;
  net: number;
  savingsRate: number;
}

export interface KpiSummary {
  totalIncome: number;
  totalExpenses: number;
  netSavings: number;
  savingsRate: number;
  recurringMonthlyBurn: number;
  anomalyCount: number;
  transactionCount: number;
}

export interface LedgerState {
  transactions: Transaction[];
  rules: CategorizationRule[];
}

export interface VaultPayload {
  version: 1;
  exportedAt: string;
  app: 'ledger-lens';
  transactions: Transaction[];
  rules: CategorizationRule[];
}

export type CsvPresetId =
  | 'chase'
  | 'amex'
  | 'capital-one'
  | 'bofa'
  | 'mint'
  | 'generic';

export interface CsvColumnMapping {
  dateCol: number;
  descriptionCol: number;
  amountMode: 'signed' | 'split';
  amountCol: number;
  debitCol: number;
  creditCol: number;
  categoryCol: number;
  accountCol: number;
  invertSign: boolean;
  hasHeader: boolean;
}

export interface PdfVerificationRow {
  tempId: string;
  date: string;
  description: string;
  /** Positive magnitude entered by user; sign controlled by `isCredit` */
  amount: number;
  isCredit: boolean;
  category: CategoryId;
  included: boolean;
  rawLine: string;
  page: number;
  confidence: 'high' | 'medium' | 'low';
}
