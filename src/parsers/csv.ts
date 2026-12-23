import type { CategorizationRule, CsvColumnMapping, CsvPresetId, Transaction } from '../types/ledger';
import { matchCategoryByRules, normalizeCategoryString } from '../data/categories';
import { createId } from '../utils/format';

export interface ParsedCsvGrid {
  delimiter: ',' | '\t';
  rows: string[][];
}

export interface CsvPresetDetection {
  preset: CsvPresetId;
  label: string;
  mapping: CsvColumnMapping;
}

const PRESET_LABELS: Record<CsvPresetId, string> = {
  chase: 'Chase',
  amex: 'American Express',
  'capital-one': 'Capital One',
  bofa: 'Bank of America',
  mint: 'Mint',
  generic: 'Generic CSV',
};

/**
 * RFC-4180 compliant CSV / TSV parser handling quoted fields, escaped quotes (""),
 * embedded commas/tabs/newlines, UTF-8 BOM, and CRLF/LF line endings.
 */
export function parseCsvRows(input: string, forcedDelimiter?: ',' | '\t'): ParsedCsvGrid {
  const text = input.replace(/^\uFEFF/, '');
  const delimiter: ',' | '\t' = forcedDelimiter ?? detectDelimiter(text);

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"' && field.length === 0) {
      inQuotes = true;
      continue;
    }

    if (ch === delimiter) {
      row.push(field.trim());
      field = '';
      continue;
    }

    if (ch === '\r') {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
      if (text[i + 1] === '\n') i++;
      continue;
    }

    if (ch === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = '';
      continue;
    }

    field += ch;
  }

  // Final field/row
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((cell) => cell.length > 0)) rows.push(row);
  }

  return { delimiter, rows };
}

function detectDelimiter(text: string): ',' | '\t' {
  const firstLines = text.split(/\r?\n/).slice(0, 5).filter((l) => l.trim().length > 0);
  if (firstLines.length === 0) return ',';
  let tabs = 0;
  let commas = 0;
  for (const line of firstLines) {
    let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === '"') inQ = !inQ;
      else if (!inQ) {
        if (c === '\t') tabs++;
        else if (c === ',') commas++;
      }
    }
  }
  return tabs > commas ? '\t' : ',';
}

function normHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function getPresetLabel(preset: CsvPresetId): string {
  return PRESET_LABELS[preset];
}

export function detectCsvPreset(rows: string[][]): CsvPresetDetection {
  const header = (rows[0] ?? []).map(normHeader);
  const find = (...candidates: string[]): number => {
    for (const c of candidates) {
      const exact = header.indexOf(c);
      if (exact !== -1) return exact;
    }
    for (const c of candidates) {
      const partial = header.findIndex((h) => h.includes(c));
      if (partial !== -1) return partial;
    }
    return -1;
  };

  const has = (name: string) => header.includes(name);

  // Chase: Transaction Date, Post Date, Description, Category, Type, Amount, Memo
  // or Details, Posting Date, Description, Amount, Type, Balance, Check or Slip #
  if (has('transaction date') && has('post date') && has('description') && has('amount')) {
    return {
      preset: 'chase',
      label: PRESET_LABELS.chase,
      mapping: {
        dateCol: find('transaction date'),
        descriptionCol: find('description'),
        amountMode: 'signed',
        amountCol: find('amount'),
        debitCol: -1,
        creditCol: -1,
        categoryCol: find('category'),
        accountCol: -1,
        invertSign: false,
        hasHeader: true,
      },
    };
  }

  // Amex: Date, Description, Amount (often positive charges) or Date, Description, Card Member, Account #, Amount
  if (has('date') && has('description') && (has('card member') || has('account #') || has('account')) && has('amount') && !has('original description')) {
    return {
      preset: 'amex',
      label: PRESET_LABELS.amex,
      mapping: {
        dateCol: find('date'),
        descriptionCol: find('description'),
        amountMode: 'signed',
        amountCol: find('amount'),
        debitCol: -1,
        creditCol: -1,
        categoryCol: find('category'),
        accountCol: find('account'),
        invertSign: true,
        hasHeader: true,
      },
    };
  }

  // Capital One: Transaction Date, Posted Date, Card No., Description, Category, Debit, Credit
  if (has('transaction date') && has('posted date') && has('debit') && has('credit')) {
    return {
      preset: 'capital-one',
      label: PRESET_LABELS['capital-one'],
      mapping: {
        dateCol: find('transaction date', 'posted date'),
        descriptionCol: find('description'),
        amountMode: 'split',
        amountCol: -1,
        debitCol: find('debit'),
        creditCol: find('credit'),
        categoryCol: find('category'),
        accountCol: find('card no', 'card number'),
        invertSign: false,
        hasHeader: true,
      },
    };
  }

  // Mint: Date, Description, Original Description, Amount, Transaction Type, Category, Account Name
  if (has('original description') && has('transaction type') && has('account name')) {
    return {
      preset: 'mint',
      label: PRESET_LABELS.mint,
      mapping: {
        dateCol: find('date'),
        descriptionCol: find('description', 'original description'),
        amountMode: 'signed',
        amountCol: find('amount'),
        debitCol: -1,
        creditCol: -1,
        categoryCol: find('category'),
        accountCol: find('account name'),
        invertSign: false,
        hasHeader: true,
      },
    };
  }

  // Bank of America: Date, Description, Amount, Running Bal.
  if (has('date') && has('description') && has('amount') && header.some((h) => h.includes('running bal'))) {
    return {
      preset: 'bofa',
      label: PRESET_LABELS.bofa,
      mapping: {
        dateCol: find('date'),
        descriptionCol: find('description'),
        amountMode: 'signed',
        amountCol: find('amount'),
        debitCol: -1,
        creditCol: -1,
        categoryCol: -1,
        accountCol: -1,
        invertSign: false,
        hasHeader: true,
      },
    };
  }

  // Generic header heuristics
  const dateCol = find('transaction date', 'posting date', 'post date', 'posted date', 'date');
  const descriptionCol = find('description', 'merchant', 'payee', 'name', 'memo', 'narrative', 'details');
  const debitCol = find('debit', 'withdrawal', 'outflow', 'charge', 'money out');
  const creditCol = find('credit', 'deposit', 'inflow', 'payment', 'money in');
  const amountCol = find('amount', 'total', 'value', 'sum');
  const categoryCol = find('category', 'group', 'tag');
  const accountCol = find('account name', 'account', 'card no');

  const isSplit = debitCol !== -1 && creditCol !== -1;
  const looksLikeHeader =
    dateCol !== -1 || descriptionCol !== -1 || amountCol !== -1 || isSplit;

  return {
    preset: 'generic',
    label: PRESET_LABELS.generic,
    mapping: {
      dateCol: dateCol !== -1 ? dateCol : 0,
      descriptionCol: descriptionCol !== -1 ? descriptionCol : Math.min(1, Math.max(0, header.length - 1)),
      amountMode: isSplit ? 'split' : 'signed',
      amountCol: amountCol !== -1 ? amountCol : Math.min(2, Math.max(0, header.length - 1)),
      debitCol,
      creditCol,
      categoryCol,
      accountCol,
      invertSign: false,
      hasHeader: looksLikeHeader,
    },
  };
}

/**
 * Parses common monetary strings such as "$1,234.56", "($45.00)", "-12.34", "45.00 CR", "45.00 DR".
 */
export function parseAmountString(raw: string | undefined): number | null {
  if (!raw) return null;
  let s = raw.trim();
  if (!s) return null;

  let negative = false;
  if (/\bDR\b$/i.test(s)) {
    negative = true;
    s = s.replace(/\bDR\b$/i, '').trim();
  } else if (/\bCR\b$/i.test(s)) {
    s = s.replace(/\bCR\b$/i, '').trim();
  }

  // Accounting parentheses (123.45)
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1).trim();
  }

  // Leading minus or unicode minus
  s = s.replace(/[\u2212\u2013]/g, '-');
  if (s.startsWith('-')) {
    negative = true;
    s = s.slice(1).trim();
  } else if (s.startsWith('+')) {
    s = s.slice(1).trim();
  }

  // Strip currency symbols and spaces
  s = s.replace(/[$€£¥\s]/g, '');
  if (!s) return null;

  // Handle European decimal format 1.234,56
  if (/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(s)) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else {
    s = s.replace(/,/g, '');
  }

  const num = Number.parseFloat(s);
  if (!Number.isFinite(num)) return null;
  return negative ? -Math.abs(num) : num;
}

/**
 * Parses YYYY-MM-DD, MM/DD/YYYY, MM/DD/YY, M/D/YYYY, MM-DD-YYYY, or "Dec 14, 2026" to ISO YYYY-MM-DD.
 */
export function parseDateToIso(raw: string | undefined): string | null {
  if (!raw) return null;
  const s = raw.trim();
  if (!s) return null;

  // ISO YYYY-MM-DD or YYYY/MM/DD
  let m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(s);
  if (m) {
    const [, y, mo, d] = m;
    return toIsoDate(Number(y), Number(mo), Number(d));
  }

  // US MM/DD/YYYY or MM-DD-YYYY or MM/DD/YY
  m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/.exec(s);
  if (m) {
    const mo = Number(m[1]);
    const d = Number(m[2]);
    let y = Number(m[3]);
    if (y < 100) y += y >= 70 ? 1900 : 2000;
    return toIsoDate(y, mo, d);
  }

  // Month name: "Dec 14, 2026" or "14 Dec 2026"
  const monthNames: Record<string, number> = {
    jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
    jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
  };
  m = /^([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})/.exec(s);
  if (m) {
    const mo = monthNames[m[1].slice(0, 3).toLowerCase()];
    if (mo) return toIsoDate(Number(m[3]), mo, Number(m[2]));
  }
  m = /^(\d{1,2})\s+([A-Za-z]{3,9}),?\s+(\d{4})/.exec(s);
  if (m) {
    const mo = monthNames[m[2].slice(0, 3).toLowerCase()];
    if (mo) return toIsoDate(Number(m[3]), mo, Number(m[1]));
  }

  return null;
}

function toIsoDate(year: number, month: number, day: number): string | null {
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) {
    return null;
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function applyCsvMapping(
  rows: string[][],
  mapping: CsvColumnMapping,
  rules: CategorizationRule[],
  defaultAccount = 'Imported CSV'
): Transaction[] {
  const start = mapping.hasHeader ? 1 : 0;
  const header = mapping.hasHeader ? (rows[0] ?? []).map(normHeader) : [];
  const typeCol = header.indexOf('transaction type');

  const out: Transaction[] = [];

  for (let i = start; i < rows.length; i++) {
    const r = rows[i];
    const date = parseDateToIso(r[mapping.dateCol]);
    const description = (r[mapping.descriptionCol] ?? '').trim();
    if (!date || !description) continue;

    let amount: number | null = null;
    if (mapping.amountMode === 'split') {
      const debit = mapping.debitCol >= 0 ? parseAmountString(r[mapping.debitCol]) : null;
      const credit = mapping.creditCol >= 0 ? parseAmountString(r[mapping.creditCol]) : null;
      if (debit === null && credit === null) continue;
      const debitMag = debit !== null ? Math.abs(debit) : 0;
      const creditMag = credit !== null ? Math.abs(credit) : 0;
      amount = creditMag - debitMag;
      if (amount === 0 && debit === 0 && credit === 0) continue;
    } else {
      amount = parseAmountString(r[mapping.amountCol]);
      if (amount === null) continue;
      // Mint exports Transaction Type = "debit" | "credit" with positive Amount
      if (typeCol !== -1) {
        const txType = (r[typeCol] ?? '').toLowerCase();
        if (txType === 'debit') amount = -Math.abs(amount);
        else if (txType === 'credit') amount = Math.abs(amount);
      }
    }

    if (mapping.invertSign) amount = -amount;
    amount = Math.round(amount * 100) / 100;

    const rawCat = mapping.categoryCol >= 0 ? r[mapping.categoryCol] : undefined;
    const catFallback = normalizeCategoryString(rawCat);
    const category = matchCategoryByRules(description, amount, rules, catFallback);
    const account =
      mapping.accountCol >= 0 && r[mapping.accountCol]?.trim()
        ? r[mapping.accountCol].trim()
        : defaultAccount;

    out.push({
      id: createId('csv'),
      date,
      description,
      amount,
      category,
      account,
      source: 'csv',
    });
  }

  return out;
}

export function parseCsvToTransactions(
  input: string,
  rules: CategorizationRule[],
  defaultAccount?: string
): { transactions: Transaction[]; detection: CsvPresetDetection; grid: ParsedCsvGrid } {
  const grid = parseCsvRows(input);
  const detection = detectCsvPreset(grid.rows);
  const transactions = applyCsvMapping(
    grid.rows,
    detection.mapping,
    rules,
    defaultAccount ?? detection.label
  );
  return { transactions, detection, grid };
}
