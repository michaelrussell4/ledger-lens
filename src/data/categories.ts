import type { CategorizationRule, CategoryId, CategoryMeta } from '../types/ledger';

export const CATEGORIES: CategoryMeta[] = [
  { id: 'income', label: 'Income', color: '#059669', kind: 'income' },
  { id: 'housing', label: 'Housing', color: '#0F766E', kind: 'expense' },
  { id: 'groceries', label: 'Groceries', color: '#10B981', kind: 'expense' },
  { id: 'dining', label: 'Dining', color: '#F59E0B', kind: 'expense' },
  { id: 'utilities', label: 'Utilities', color: '#0284C7', kind: 'expense' },
  { id: 'subscriptions', label: 'Subscriptions', color: '#6366F1', kind: 'expense' },
  { id: 'transportation', label: 'Transportation', color: '#0891B2', kind: 'expense' },
  { id: 'kids', label: 'Kids & Family', color: '#EC4899', kind: 'expense' },
  { id: 'healthcare', label: 'Healthcare', color: '#14B8A6', kind: 'expense' },
  { id: 'shopping', label: 'Shopping', color: '#64748B', kind: 'expense' },
  { id: 'travel', label: 'Travel', color: '#3B82F6', kind: 'expense' },
  { id: 'transfer', label: 'Transfer', color: '#0284C7', kind: 'transfer' },
  { id: 'other', label: 'Other', color: '#94A3B8', kind: 'expense' },
];

export const CATEGORY_MAP: Record<CategoryId, CategoryMeta> = Object.fromEntries(
  CATEGORIES.map((c) => [c.id, c])
) as Record<CategoryId, CategoryMeta>;

export function getCategoryLabel(id: CategoryId): string {
  return CATEGORY_MAP[id]?.label ?? 'Other';
}

export function getCategoryColor(id: CategoryId): string {
  return CATEGORY_MAP[id]?.color ?? '#94A3B8';
}

export const DEFAULT_RULES: CategorizationRule[] = [
  { id: 'rule-payroll', pattern: 'payroll|direct deposit|salary|northstar systems|acme corp', isRegex: true, category: 'income', enabled: true, label: 'Payroll & Salary' },
  { id: 'rule-mortgage', pattern: 'mortgage|rocket mortgage|wells fargo home|rent', isRegex: true, category: 'housing', enabled: true, label: 'Housing & Mortgage' },
  { id: 'rule-groceries', pattern: 'trader joe|whole foods|costco|kroger|safeway|wegmans|aldi|sprouts|grocery', isRegex: true, category: 'groceries', enabled: true, label: 'Groceries' },
  { id: 'rule-dining', pattern: 'chipotle|sweetgreen|starbucks|panera|blue bottle|ramen|bistro|pizza|cafe|coffee|bakery|grill|sushi', isRegex: true, category: 'dining', enabled: true, label: 'Dining & Coffee' },
  { id: 'rule-utilities', pattern: 'electric|water dept|city water|gas co|comcast|xfinity|fiber|verizon|at&t|t-mobile|internet', isRegex: true, category: 'utilities', enabled: true, label: 'Utilities & Telecom' },
  { id: 'rule-subs', pattern: 'netflix|spotify|icloud|apple\\.com/bill|disney\\+|hulu|youtube|nyt|nytimes|dropbox|1password|openai|adobe|aws|github', isRegex: true, category: 'subscriptions', enabled: true, label: 'Subscriptions & SaaS' },
  { id: 'rule-transport', pattern: 'shell|chevron|bp |exxon|uber|lyft|metro|transit|parking|toll|geico|progressive|auto ins', isRegex: true, category: 'transportation', enabled: true, label: 'Transport & Auto' },
  { id: 'rule-kids', pattern: 'daycare|bright horizons|ymca|soccer|pediatric|scholastic|lego|tuition|school', isRegex: true, category: 'kids', enabled: true, label: 'Kids & Childcare' },
  { id: 'rule-health', pattern: 'cvs|walgreens|pharmacy|clinic|dental|vision|quest diag|kaiser|hospital|medical', isRegex: true, category: 'healthcare', enabled: true, label: 'Healthcare' },
  { id: 'rule-shopping', pattern: 'amazon|target|ikea|home depot|best buy|apple store|uniqlo|patagonia|rei', isRegex: true, category: 'shopping', enabled: true, label: 'Shopping & Home' },
  { id: 'rule-travel', pattern: 'delta|united|southwest|airbnb|marriott|hilton|hotel|airline', isRegex: true, category: 'travel', enabled: true, label: 'Travel' },
  { id: 'rule-transfer', pattern: 'transfer|zelle|payment thank you|autopay payment|credit card pmt|vanguard|fidelity|savings transfer', isRegex: true, category: 'transfer', enabled: true, label: 'Transfers & Investments' },
];

export function matchCategoryByRules(
  description: string,
  amount: number,
  rules: CategorizationRule[],
  fallback?: CategoryId
): CategoryId {
  const haystack = description.trim();
  for (const rule of rules) {
    if (!rule.enabled || !rule.pattern.trim()) continue;
    try {
      if (rule.isRegex) {
        const re = new RegExp(rule.pattern, 'i');
        if (re.test(haystack)) return rule.category;
      } else {
        if (haystack.toLowerCase().includes(rule.pattern.trim().toLowerCase())) {
          return rule.category;
        }
      }
    } catch {
      // Skip invalid regex rule gracefully
      continue;
    }
  }
  if (fallback) return fallback;
  return amount > 0 ? 'income' : 'other';
}

export function normalizeCategoryString(raw: string | undefined): CategoryId | undefined {
  if (!raw) return undefined;
  const s = raw.trim().toLowerCase();
  if (!s) return undefined;
  if (s.includes('income') || s.includes('salary') || s.includes('payroll') || s.includes('dividend')) return 'income';
  if (s.includes('hous') || s.includes('rent') || s.includes('mortgage')) return 'housing';
  if (s.includes('groc') || s.includes('supermarket')) return 'groceries';
  if (s.includes('din') || s.includes('food') || s.includes('restaur') || s.includes('coffee')) return 'dining';
  if (s.includes('util') || s.includes('electric') || s.includes('internet') || s.includes('phone') || s.includes('bill')) return 'utilities';
  if (s.includes('sub') || s.includes('stream') || s.includes('software') || s.includes('saas')) return 'subscriptions';
  if (s.includes('transp') || s.includes('gas') || s.includes('fuel') || s.includes('auto') || s.includes('uber') || s.includes('lyft')) return 'transportation';
  if (s.includes('kid') || s.includes('child') || s.includes('school') || s.includes('daycare')) return 'kids';
  if (s.includes('health') || s.includes('med') || s.includes('pharm') || s.includes('dental')) return 'healthcare';
  if (s.includes('shop') || s.includes('retail') || s.includes('merch') || s.includes('home')) return 'shopping';
  if (s.includes('trav') || s.includes('air') || s.includes('hotel')) return 'travel';
  if (s.includes('transf') || s.includes('payment')) return 'transfer';
  return undefined;
}
