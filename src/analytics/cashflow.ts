import type { CategoryId, KpiSummary, MonthlyBucket, Transaction } from '../types/ledger';
import { formatMonthLabel } from '../utils/format';
import { getCategoryColor, getCategoryLabel } from '../data/categories';

export function computeKpis(
  transactions: Transaction[],
  recurringMonthlyBurn: number,
  anomalyCount: number
): KpiSummary {
  let totalIncome = 0;
  let totalExpenses = 0;

  for (const tx of transactions) {
    if (tx.category === 'transfer') continue;
    if (tx.amount >= 0) totalIncome += tx.amount;
    else totalExpenses += Math.abs(tx.amount);
  }

  const netSavings = totalIncome - totalExpenses;
  const savingsRate = totalIncome > 0 ? (netSavings / totalIncome) * 100 : 0;

  return {
    totalIncome: Math.round(totalIncome * 100) / 100,
    totalExpenses: Math.round(totalExpenses * 100) / 100,
    netSavings: Math.round(netSavings * 100) / 100,
    savingsRate: Math.round(savingsRate * 10) / 10,
    recurringMonthlyBurn: Math.round(recurringMonthlyBurn * 100) / 100,
    anomalyCount,
    transactionCount: transactions.length,
  };
}

export function computeMonthlySeries(transactions: Transaction[]): MonthlyBucket[] {
  const map = new Map<string, { income: number; expenses: number }>();

  for (const tx of transactions) {
    if (tx.category === 'transfer') continue;
    const month = tx.date.slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(month)) continue;
    const bucket = map.get(month) ?? { income: 0, expenses: 0 };
    if (tx.amount >= 0) bucket.income += tx.amount;
    else bucket.expenses += Math.abs(tx.amount);
    map.set(month, bucket);
  }

  return Array.from(map.entries())
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([month, { income, expenses }]) => {
      const net = income - expenses;
      const savingsRate = income > 0 ? (net / income) * 100 : 0;
      return {
        month,
        label: formatMonthLabel(month),
        income: Math.round(income * 100) / 100,
        expenses: Math.round(expenses * 100) / 100,
        net: Math.round(net * 100) / 100,
        savingsRate: Math.round(savingsRate * 10) / 10,
      };
    });
}

export interface CategoryBreakdownItem {
  category: CategoryId;
  label: string;
  color: string;
  amount: number;
  share: number;
  count: number;
}

export function computeExpenseBreakdown(transactions: Transaction[]): CategoryBreakdownItem[] {
  const totals = new Map<CategoryId, { amount: number; count: number }>();
  let grandTotal = 0;

  for (const tx of transactions) {
    if (tx.category === 'transfer' || tx.category === 'income' || tx.amount >= 0) continue;
    const mag = Math.abs(tx.amount);
    grandTotal += mag;
    const cur = totals.get(tx.category) ?? { amount: 0, count: 0 };
    cur.amount += mag;
    cur.count += 1;
    totals.set(tx.category, cur);
  }

  return Array.from(totals.entries())
    .map(([category, { amount, count }]) => ({
      category,
      label: getCategoryLabel(category),
      color: getCategoryColor(category),
      amount: Math.round(amount * 100) / 100,
      share: grandTotal > 0 ? Math.round((amount / grandTotal) * 1000) / 10 : 0,
      count,
    }))
    .sort((a, b) => b.amount - a.amount);
}

export interface SankeySource {
  id: string;
  label: string;
  value: number;
  color: string;
}

export interface SankeyData {
  totalInflow: number;
  totalOutflow: number;
  netSavings: number;
  sources: SankeySource[];
  targets: SankeySource[];
}

/**
 * Builds simplified 3-column flow data:
 * Income Sources -> Total Income -> Top Expense Categories + Net Savings.
 */
export function computeSankeyFlow(transactions: Transaction[], maxCategories = 7): SankeyData {
  const sourceTotals = new Map<string, number>();
  const expenseTotals = new Map<CategoryId, number>();
  let totalInflow = 0;
  let totalOutflow = 0;

  for (const tx of transactions) {
    if (tx.category === 'transfer') continue;
    if (tx.amount > 0) {
      totalInflow += tx.amount;
      const lower = tx.description.toLowerCase();
      let label = 'Other Income';
      if (lower.includes('payroll') || lower.includes('salary') || lower.includes('direct dep')) {
        label = 'Payroll & Salary';
      } else if (lower.includes('dividend') || lower.includes('interest') || lower.includes('vanguard')) {
        label = 'Dividends & Interest';
      } else if (lower.includes('advisory') || lower.includes('freelance') || lower.includes('consult')) {
        label = 'Consulting & Side';
      } else if (lower.includes('refund')) {
        label = 'Refunds';
      }
      sourceTotals.set(label, (sourceTotals.get(label) ?? 0) + tx.amount);
    } else if (tx.amount < 0) {
      const mag = Math.abs(tx.amount);
      totalOutflow += mag;
      expenseTotals.set(tx.category, (expenseTotals.get(tx.category) ?? 0) + mag);
    }
  }

  const sourcePalette = ['#059669', '#10B981', '#0D9488', '#0284C7'];
  const sources: SankeySource[] = Array.from(sourceTotals.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([label, value], idx) => ({
      id: `src-${idx}`,
      label,
      value: Math.round(value * 100) / 100,
      color: sourcePalette[idx % sourcePalette.length],
    }));

  const sortedCats = Array.from(expenseTotals.entries()).sort((a, b) => b[1] - a[1]);
  const topCats = sortedCats.slice(0, maxCategories);
  const restCats = sortedCats.slice(maxCategories);
  const restSum = restCats.reduce((s, [, v]) => s + v, 0);

  const targets: SankeySource[] = topCats.map(([cat, value]) => ({
    id: `cat-${cat}`,
    label: getCategoryLabel(cat),
    value: Math.round(value * 100) / 100,
    color: getCategoryColor(cat),
  }));

  if (restSum > 0.01) {
    targets.push({
      id: 'cat-more',
      label: 'Other Categories',
      value: Math.round(restSum * 100) / 100,
      color: '#64748B',
    });
  }

  const netSavings = Math.max(0, totalInflow - totalOutflow);
  if (netSavings > 0.01) {
    targets.unshift({
      id: 'cat-savings',
      label: 'Net Savings',
      value: Math.round(netSavings * 100) / 100,
      color: '#10B981',
    });
  }

  return {
    totalInflow: Math.round(totalInflow * 100) / 100,
    totalOutflow: Math.round(totalOutflow * 100) / 100,
    netSavings: Math.round(netSavings * 100) / 100,
    sources,
    targets,
  };
}
