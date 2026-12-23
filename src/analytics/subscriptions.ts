import type { AnomalyFlag, RecurringItem, Transaction } from '../types/ledger';

const DAY_MS = 86_400_000;

function parseDayMs(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  return Date.UTC(y || 1970, (m || 1) - 1, d || 1);
}

function addDaysIso(isoDate: string, days: number): string {
  const ms = parseDayMs(isoDate) + days * DAY_MS;
  const dt = new Date(ms);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate()
  ).padStart(2, '0')}`;
}

/**
 * Normalizes messy bank merchant strings so recurring charges group cleanly.
 * Strips store numbers (#1042), card suffixes (*8841), trailing state codes,
 * dates, long digit sequences, and common processor noise.
 */
export function normalizeMerchantName(raw: string): { key: string; displayName: string } {
  let cleaned = raw
    .trim()
    .replace(/^(POS|ACH|DEBIT|CHECKCARD|SQ\s*\*|TST\s*\*|PAYPAL\s*\*|SP\s*\*)\s+/i, '')
    .replace(/\*\s*[A-Z0-9]{3,}$/i, '') // trailing *8841 or *R82K4
    .replace(/\*[A-Z0-9]{4,}/gi, ' ') // inline *9042
    .replace(/#\s*\d+/g, ' ') // store numbers #1042
    .replace(/\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/g, ' ') // embedded dates
    .replace(/\b\d{4,}\b/g, ' ') // reference/terminal numbers
    .replace(/\b(USA|US|CA|NY|TX|FL|WA|IL|MA|PA|CO|OH|GA|NC|VA|PPD|WEB|CCD|ACH PMT|SUB)\b$/i, ' ')
    .replace(/\.COM\b/gi, '')
    .replace(/[^a-zA-Z0-9\s+&'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) cleaned = raw.trim();

  const key = cleaned
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .slice(0, 3)
    .join(' ');

  const displayName = cleaned
    .split(' ')
    .slice(0, 4)
    .map((word) => {
      if (word.length <= 2) return word.toUpperCase();
      if (/^[A-Z0-9]+$/.test(word) && word.length <= 4) return word;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ');

  return { key: key || raw.toLowerCase().trim(), displayName: displayName || raw.trim() };
}

export interface SubscriptionAnalysis {
  recurring: RecurringItem[];
  anomalies: AnomalyFlag[];
  monthlyBurn: number;
  annualizedTotal: number;
}

/**
 * Analyzes expense transactions (excluding transfers and income) to detect:
 * 1. Monthly (~25–35 day interval) and annual (~350–380 day interval) recurring charges
 * 2. Price hikes (later charge meaningfully higher than earlier baseline charge)
 * 3. Possible duplicate charges (same normalized merchant + same amount within 3 days)
 */
export function analyzeSubscriptionsAndAnomalies(transactions: Transaction[]): SubscriptionAnalysis {
  const expenses = transactions
    .filter((tx) => tx.amount < 0 && tx.category !== 'transfer' && tx.category !== 'income')
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id.localeCompare(b.id)));

  const byMerchant = new Map<string, { displayName: string; txns: Transaction[] }>();

  for (const tx of expenses) {
    const { key, displayName } = normalizeMerchantName(tx.description);
    const existing = byMerchant.get(key);
    if (existing) {
      existing.txns.push(tx);
    } else {
      byMerchant.set(key, { displayName, txns: [tx] });
    }
  }

  const recurring: RecurringItem[] = [];
  const anomalies: AnomalyFlag[] = [];

  for (const [merchantKey, group] of byMerchant.entries()) {
    const txns = group.txns;

    // 1. Duplicate charge detection: same merchant + exact same cent amount within 3 days
    const seenDuplicatePairs = new Set<string>();
    for (let i = 0; i < txns.length; i++) {
      for (let j = i + 1; j < txns.length; j++) {
        const a = txns[i];
        const b = txns[j];
        const dayDiff = Math.round(Math.abs(parseDayMs(b.date) - parseDayMs(a.date)) / DAY_MS);
        if (dayDiff > 3) break;
        const sameAmount = Math.abs(Math.abs(a.amount) - Math.abs(b.amount)) < 0.005;
        if (sameAmount) {
          const pairKey = `${a.id}:${b.id}`;
          if (!seenDuplicatePairs.has(pairKey)) {
            seenDuplicatePairs.add(pairKey);
            const mag = Math.abs(b.amount);
            anomalies.push({
              id: `dup-${a.id}-${b.id}`,
              type: 'duplicate',
              merchantKey,
              displayName: group.displayName,
              date: b.date,
              amount: mag,
              referenceAmount: mag,
              referenceDate: a.date,
              message: `Charged $${mag.toFixed(2)} twice within ${dayDiff === 0 ? 'the same day' : `${dayDiff} day${dayDiff === 1 ? '' : 's'}`} (${a.date} & ${b.date}).`,
              transactionIds: [a.id, b.id],
            });
          }
        }
      }
    }

    // 2. Recurring cadence detection (skip singletons)
    if (txns.length < 2) continue;

    // Collapse same-day duplicates when measuring intervals
    const uniqueByDate: Transaction[] = [];
    for (const tx of txns) {
      const prev = uniqueByDate[uniqueByDate.length - 1];
      if (!prev || prev.date !== tx.date) uniqueByDate.push(tx);
    }
    if (uniqueByDate.length < 2) continue;

    const intervals: number[] = [];
    for (let i = 1; i < uniqueByDate.length; i++) {
      const diff = Math.round(
        (parseDayMs(uniqueByDate[i].date) - parseDayMs(uniqueByDate[i - 1].date)) / DAY_MS
      );
      if (diff > 0) intervals.push(diff);
    }
    if (intervals.length === 0) continue;

    const monthlyMatches = intervals.filter((d) => d >= 25 && d <= 35).length;
    const annualMatches = intervals.filter((d) => d >= 350 && d <= 380).length;

    let cadence: RecurringItem['cadence'] | null = null;
    if (monthlyMatches >= Math.max(1, Math.ceil(intervals.length * 0.6))) {
      cadence = 'monthly';
    } else if (annualMatches >= Math.max(1, Math.ceil(intervals.length * 0.6))) {
      cadence = 'annual';
    }

    // For monthly recurring items, require at least 3 charges OR subscription/utility/housing/kids category
    // so two random grocery/dining trips 30 days apart aren't mislabeled unless clearly bill-like.
    const primaryCat = uniqueByDate[uniqueByDate.length - 1].category;
    const isBillCategory =
      primaryCat === 'subscriptions' ||
      primaryCat === 'utilities' ||
      primaryCat === 'housing' ||
      primaryCat === 'kids' ||
      primaryCat === 'transportation';

    const amounts = uniqueByDate.map((t) => Math.abs(t.amount));
    const avg = amounts.reduce((s, a) => s + a, 0) / amounts.length;
    const spreadRatio =
      avg > 0 ? (Math.max(...amounts) - Math.min(...amounts)) / avg : 0;

    if (cadence === 'monthly') {
      if (uniqueByDate.length < 3 && !isBillCategory && spreadRatio > 0.05) continue;
      // Avoid flagging wildly variable retail stores (e.g. Target/Amazon) as fixed subscriptions
      if (!isBillCategory && spreadRatio > 0.45 && uniqueByDate.length < 4) {
        continue;
      }
      if (
        (primaryCat === 'groceries' ||
          primaryCat === 'dining' ||
          primaryCat === 'shopping' ||
          primaryCat === 'travel' ||
          primaryCat === 'healthcare') &&
        spreadRatio > 0.12
      ) {
        continue;
      }
    }

    if (!cadence) continue;

    const first = uniqueByDate[0];
    const last = uniqueByDate[uniqueByDate.length - 1];
    const firstAmt = Math.abs(first.amount);
    const lastAmt = Math.abs(last.amount);

    // Price hike check: for fixed/subscription-like series (or any series where min -> max stepped up clearly)
    // Require latest charge > first charge by at least 2% and >= $0.50, and earlier baseline < latest
    const baselineAmt = firstAmt;
    const isHike =
      lastAmt > baselineAmt + 0.5 &&
      (lastAmt - baselineAmt) / baselineAmt >= 0.02 &&
      (isBillCategory || spreadRatio <= 0.45);
    const priceHikePct = isHike ? ((lastAmt - baselineAmt) / baselineAmt) * 100 : 0;

    // Exclude variable utility usage fluctuations like electric/water unless step-change is clean
    const isStepChangeUtility =
      primaryCat === 'utilities' &&
      !uniqueByDate.some((t, idx) => idx > 0 && Math.abs(t.amount) < Math.abs(uniqueByDate[idx - 1].amount) - 2);
    const reportHike =
      isHike &&
      (primaryCat !== 'utilities' || isStepChangeUtility) &&
      (primaryCat !== 'transportation' || isStepChangeUtility || lastAmt !== firstAmt);

    const monthlyEquivalent = cadence === 'monthly' ? lastAmt : lastAmt / 12;
    const annualizedCost = cadence === 'monthly' ? lastAmt * 12 : lastAmt;
    const nextExpectedDate = addDaysIso(last.date, cadence === 'monthly' ? 30 : 365);

    const item: RecurringItem = {
      id: `rec-${merchantKey.replace(/\s+/g, '-')}`,
      merchantKey,
      displayName: group.displayName,
      cadence,
      occurrences: uniqueByDate.length,
      averageAmount: Math.round(avg * 100) / 100,
      lastAmount: Math.round(lastAmt * 100) / 100,
      firstAmount: Math.round(firstAmt * 100) / 100,
      monthlyEquivalent: Math.round(monthlyEquivalent * 100) / 100,
      annualizedCost: Math.round(annualizedCost * 100) / 100,
      lastDate: last.date,
      nextExpectedDate,
      category: primaryCat,
      hasPriceHike: reportHike,
      priceHikePct: Math.round(priceHikePct * 10) / 10,
      transactionIds: uniqueByDate.map((t) => t.id),
      history: uniqueByDate.map((t) => ({ id: t.id, date: t.date, amount: Math.abs(t.amount) })),
    };

    recurring.push(item);

    if (reportHike) {
      // Find first transaction where the higher price appeared
      const hikeTx =
        uniqueByDate.find((t) => Math.abs(t.amount) >= lastAmt - 0.01 && Math.abs(t.amount) > firstAmt + 0.5) ??
        last;
      anomalies.push({
        id: `hike-${merchantKey.replace(/\s+/g, '-')}`,
        type: 'price-hike',
        merchantKey,
        displayName: group.displayName,
        date: hikeTx.date,
        amount: lastAmt,
        referenceAmount: firstAmt,
        referenceDate: first.date,
        deltaPct: Math.round(priceHikePct * 10) / 10,
        message: `Increased from $${firstAmt.toFixed(2)} to $${lastAmt.toFixed(2)} (+${priceHikePct.toFixed(1)}%, +$${(
          (lastAmt - firstAmt) *
          (cadence === 'monthly' ? 12 : 1)
        ).toFixed(2)}/yr).`,
        transactionIds: [first.id, hikeTx.id],
      });
    }
  }

  recurring.sort((a, b) => b.monthlyEquivalent - a.monthlyEquivalent);
  anomalies.sort((a, b) => (a.date < b.date ? 1 : -1));

  // Monthly burn focuses on recurring monthly subscriptions/utilities/insurance/housing/kids
  const monthlyBurn = recurring.reduce((sum, item) => sum + item.monthlyEquivalent, 0);
  const annualizedTotal = recurring.reduce((sum, item) => sum + item.annualizedCost, 0);

  return {
    recurring,
    anomalies,
    monthlyBurn: Math.round(monthlyBurn * 100) / 100,
    annualizedTotal: Math.round(annualizedTotal * 100) / 100,
  };
}
