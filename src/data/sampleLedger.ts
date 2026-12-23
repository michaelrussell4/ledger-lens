import type { Transaction } from '../types/ledger';

/**
 * Generates a realistic 6-month family ledger (Jul 2026 – Dec 2026) containing:
 * - Biweekly paychecks & freelance/dividend inflows
 * - Mortgage, daycare, groceries, utilities, dining, auto, healthcare, shopping
 * - Deliberate subscription price hikes (Netflix $15.49 -> $22.99, Fiber Internet $69.99 -> $84.99)
 * - Deliberate duplicate charge (Sweetgreen #1042 $34.80 charged twice within 2 days)
 * - Annual recurring charge (Amazon Prime / 1Password Family)
 * - Inter-account transfers (excluded from income/expense KPIs)
 */
export function buildSampleLedger(): Transaction[] {
  const txns: Transaction[] = [];
  let seq = 1;

  const push = (
    date: string,
    description: string,
    amount: number,
    category: Transaction['category'],
    account: string,
    memo?: string
  ) => {
    txns.push({
      id: `sample-${seq++}`,
      date,
      description,
      amount,
      category,
      account,
      source: 'sample',
      memo,
    });
  };

  const months = [
    { ym: '2026-07', label: 'Jul' },
    { ym: '2026-08', label: 'Aug' },
    { ym: '2026-09', label: 'Sep' },
    { ym: '2026-10', label: 'Oct' },
    { ym: '2026-11', label: 'Nov' },
    { ym: '2026-12', label: 'Dec' },
  ];

  const groceryDeltas = [0, 24.5, -18.2, 41.3, 96.4, 62.1];
  const electricCosts = [168.4, 194.2, 148.9, 118.6, 134.5, 161.2];
  const diningCosts = [
    [42.6, 68.4, 18.75],
    [36.2, 84.1, 22.4],
    [49.8, 54.5, 16.5],
    [34.8, 92.3, 24.1],
    [44.2, 76.8, 19.9],
    [34.8, 118.4, 27.6],
  ];

  months.forEach(({ ym }, idx) => {
    // Income: biweekly paychecks + occasional consulting/dividend
    push(`${ym}-01`, 'NORTHSTAR SYSTEMS PAYROLL PPD', 4125.0, 'income', 'Checking ••4821');
    push(`${ym}-15`, 'NORTHSTAR SYSTEMS PAYROLL PPD', 4125.0, 'income', 'Checking ••4821');
    if (idx === 1 || idx === 4) {
      push(`${ym}-22`, 'VANGUARD DIVIDEND DISTRIBUTION', 248.6 + idx * 14, 'income', 'Checking ••4821');
    }
    if (idx === 2) {
      push(`${ym}-19`, 'ACME ADVISORY DIRECT DEPOSIT', 1150.0, 'income', 'Checking ••4821');
    }

    // Transfers (internal savings + credit card payment)
    push(`${ym}-03`, 'SAVINGS TRANSFER HIGH YIELD', -1200.0, 'transfer', 'Checking ••4821');
    push(`${ym}-24`, 'CHASE SAPPHIRE AUTOPAY PAYMENT', -1850.0, 'transfer', 'Checking ••4821');

    // Housing & fixed family bills
    push(`${ym}-02`, 'ROCKET MORTGAGE ACH PMT', -2480.0, 'housing', 'Checking ••4821');
    push(`${ym}-05`, 'BRIGHT HORIZONS DAYCARE #214', -1120.0, 'kids', 'Checking ••4821');
    push(`${ym}-08`, 'GEICO AUTO INSURANCE #8812', -164.5, 'transportation', 'Checking ••4821');

    // Utilities (Fiber internet has a price hike starting Oct 2026)
    const fiberAmt = idx >= 3 ? -84.99 : -69.99;
    push(`${ym}-11`, 'METRO FIBER INTERNET *9042', fiberAmt, 'utilities', 'Sapphire ••7310');
    push(`${ym}-18`, 'CITY ELECTRIC UTILITY', -electricCosts[idx], 'utilities', 'Checking ••4821');
    push(`${ym}-21`, 'CITY WATER DEPT ACH', -(54.2 + (idx % 3) * 4.8), 'utilities', 'Checking ••4821');

    // Subscriptions (Netflix has a price hike starting Sep 2026)
    const netflixAmt = idx >= 2 ? -22.99 : -15.49;
    push(`${ym}-12`, 'NETFLIX.COM *8841 CA', netflixAmt, 'subscriptions', 'Sapphire ••7310');
    push(`${ym}-14`, 'SPOTIFY USA *FAMILY', -19.99, 'subscriptions', 'Sapphire ••7310');
    push(`${ym}-16`, 'APPLE.COM/BILL ICLOUD+ 2TB', -9.99, 'subscriptions', 'Sapphire ••7310');
    push(`${ym}-20`, 'NYTIMES DIGITAL SUB', -17.0, 'subscriptions', 'Sapphire ••7310');

    // Groceries
    const gd = groceryDeltas[idx];
    push(`${ym}-04`, 'TRADER JOES #128', -(148.32 + gd * 0.3), 'groceries', 'Sapphire ••7310');
    push(`${ym}-10`, 'COSTCO WHSE #0412', -(264.8 + gd * 0.5), 'groceries', 'Sapphire ••7310');
    push(`${ym}-17`, 'WHOLE FOODS MKT #1024', -(129.45 + gd * 0.2), 'groceries', 'Sapphire ••7310');
    push(`${ym}-25`, 'TRADER JOES #128', -(134.18 + idx * 3.4), 'groceries', 'Sapphire ••7310');

    // Dining
    const [d1, d2, d3] = diningCosts[idx];
    push(`${ym}-06`, 'SWEETGREEN #1042', -d1, 'dining', 'Sapphire ••7310');
    push(`${ym}-13`, 'BLUE BOTTLE COFFEE #09', -d3, 'dining', 'Sapphire ••7310');
    push(`${ym}-22`, 'HARBOR RAMEN BISTRO', -d2, 'dining', 'Sapphire ••7310');

    // Transportation
    push(`${ym}-09`, 'SHELL OIL 57442198', -(52.4 + idx * 2.1), 'transportation', 'Sapphire ••7310');
    push(`${ym}-23`, 'CHEVRON 0038124', -(48.9 + (idx % 2) * 5.6), 'transportation', 'Sapphire ••7310');

    // Healthcare / Shopping / Kids extras
    if (idx % 2 === 0) {
      push(`${ym}-19`, 'CVS/PHARMACY #04891', -(38.45 + idx * 4.2), 'healthcare', 'Sapphire ••7310');
    }
    push(`${ym}-26`, 'TARGET 0001842', -(82.3 + (idx === 5 ? 112.0 : idx * 9.5)), 'shopping', 'Sapphire ••7310');
  });

  // Deliberate DUPLICATE CHARGE anomaly (same merchant + exact amount within 2 days)
  push('2026-12-08', 'SWEETGREEN #1042', -34.8, 'dining', 'Sapphire ••7310', 'Possible duplicate POS retry');

  // Deliberate extra seasonal/travel/annual items
  push('2026-08-14', 'AIRBNB *HMQT8492', -642.0, 'travel', 'Sapphire ••7310');
  push('2026-08-15', 'DELTA AIR LINES', -418.6, 'travel', 'Sapphire ••7310');
  push('2026-09-07', 'YOUTH SOCCER LEAGUE REG', -195.0, 'kids', 'Sapphire ••7310');
  push('2026-10-12', 'DENTAL ASSOCIATES CLINIC', -142.0, 'healthcare', 'Sapphire ••7310');
  push('2026-11-28', 'AMAZON MKTPL*R82K4', -214.79, 'shopping', 'Sapphire ••7310');
  push('2026-12-02', '1PASSWORD FAMILY ANNUAL', -59.88, 'subscriptions', 'Sapphire ••7310');

  return txns.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.id.localeCompare(b.id)));
}
