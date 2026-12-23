import type { CategorizationRule, PdfVerificationRow } from '../types/ledger';
import { matchCategoryByRules } from '../data/categories';
import { createId } from '../utils/format';
import { parseAmountString, parseDateToIso } from './csv';

export interface PdfTextItemLike {
  str: string;
  x: number;
  y: number;
  width?: number;
}

export interface PdfGroupedRow {
  page: number;
  y: number;
  text: string;
  items: PdfTextItemLike[];
}

export interface PdfStatementParseResult {
  pageCount: number;
  totalTextItems: number;
  rows: PdfVerificationRow[];
  detectedYear: number;
  likelyScanned: boolean;
}

/**
 * Groups positioned PDF text items into logical horizontal lines by Y coordinate
 * tolerance, sorting rows top-to-bottom (descending PDF Y) and items left-to-right.
 */
export function groupTextItemsIntoRows(
  items: PdfTextItemLike[],
  page = 1,
  yTolerance = 3.2
): PdfGroupedRow[] {
  const nonEmpty = items.filter((item) => item.str && item.str.trim().length > 0);
  if (nonEmpty.length === 0) return [];

  // Sort by descending Y (top of page first in PDF coords), then ascending X
  const sorted = [...nonEmpty].sort((a, b) => {
    if (Math.abs(a.y - b.y) > yTolerance) return b.y - a.y;
    return a.x - b.x;
  });

  const groups: PdfGroupedRow[] = [];

  for (const item of sorted) {
    const last = groups[groups.length - 1];
    if (last && Math.abs(last.y - item.y) <= yTolerance) {
      last.items.push(item);
      // Keep running average Y so slight baseline jitter doesn't split rows
      last.y = (last.y * (last.items.length - 1) + item.y) / last.items.length;
    } else {
      groups.push({ page, y: item.y, text: '', items: [item] });
    }
  }

  for (const group of groups) {
    group.items.sort((a, b) => a.x - b.x);
    group.text = group.items
      .map((i) => i.str.trim())
      .filter(Boolean)
      .join(' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  return groups;
}

const SKIP_LINE_RE =
  /\b(beginning balance|ending balance|previous balance|new balance|opening balance|closing balance|total deposits|total withdrawals|total credits|total debits|statement period|account summary|page \d+ of \d+|minimum payment|payment due date|credit limit|available credit|annual percentage|interest charge)\b/i;

const CREDIT_HINT_RE =
  /\b(deposit|payroll|direct dep|direct deposit|credit|refund|dividend|interest paid|payment thank you|autopay payment|ach credit|rebate|cashback)\b/i;

const DEBIT_HINT_RE =
  /\b(withdrawal|purchase|debit|fee|charge|payment to|mortgage|ach debit|pos)\b/i;

const DATE_PREFIX_RE =
  /^(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}(?:[-/]\d{2,4})?|[A-Za-z]{3}\s+\d{1,2}(?:,?\s+\d{4})?)\b/;

// Trailing currency amount, optional trailing CR/DR, optional parentheses/sign
const AMOUNT_TAIL_RE =
  /([-(]?\s*\$?\d{1,3}(?:,\d{3})*\.\d{2}\s*\)?(?:\s?(?:CR|DR))?)(?:\s+([-(]?\$?\d{1,3}(?:,\d{3})*\.\d{2}\)?))?\s*$/i;

function detectStatementYear(rows: PdfGroupedRow[], fallbackYear: number): number {
  for (const row of rows.slice(0, 35)) {
    const m = /\b(20\d{2})\b/.exec(row.text);
    if (m) return Number(m[1]);
  }
  return fallbackYear;
}

function normalizeExtractedDate(token: string, defaultYear: number): string | null {
  const isoDirect = parseDateToIso(token);
  if (isoDirect) return isoDirect;

  // MM/DD without year
  const md = /^(\d{1,2})[-/](\d{1,2})$/.exec(token.trim());
  if (md) {
    return parseDateToIso(`${md[1]}/${md[2]}/${defaultYear}`);
  }

  // "Dec 14" without year
  const named = /^([A-Za-z]{3})\s+(\d{1,2})$/.exec(token.trim());
  if (named) {
    return parseDateToIso(`${named[1]} ${named[2]}, ${defaultYear}`);
  }

  return null;
}

/**
 * Extracts candidate bank statement transactions from grouped PDF rows using
 * date/description/amount regex heuristics plus credit/debit keyword cues.
 */
export function extractTransactionsFromRows(
  rows: PdfGroupedRow[],
  rules: CategorizationRule[],
  defaultYear = new Date().getFullYear()
): PdfVerificationRow[] {
  const statementYear = detectStatementYear(rows, defaultYear);
  const results: PdfVerificationRow[] = [];

  for (const row of rows) {
    const line = row.text.trim();
    if (!line || line.length < 10) continue;
    if (SKIP_LINE_RE.test(line)) continue;

    const dateMatch = DATE_PREFIX_RE.exec(line);
    if (!dateMatch) continue;

    const date = normalizeExtractedDate(dateMatch[1], statementYear);
    if (!date) continue;

    let remainder = line.slice(dateMatch[0].length).trim();
    // Some statements print a second post date right after transaction date (e.g. "08/12 08/13 MERCHANT")
    const secondDate = DATE_PREFIX_RE.exec(remainder);
    if (secondDate) {
      remainder = remainder.slice(secondDate[0].length).trim();
    }

    const amtMatch = AMOUNT_TAIL_RE.exec(remainder);
    if (!amtMatch) continue;

    // If two trailing amounts appear (e.g. amount + running balance), prefer the first
    const amountToken = amtMatch[1].trim();
    const hasRunningBalance = Boolean(amtMatch[2]);
    const parsedAmt = parseAmountString(amountToken);
    if (parsedAmt === null || Math.abs(parsedAmt) === 0) continue;

    const description = remainder
      .slice(0, amtMatch.index)
      .replace(/\s{2,}/g, ' ')
      .replace(/^[-–—:|\s]+|[-–—:|\s]+$/g, '')
      .trim();

    if (description.length < 2) continue;
    if (SKIP_LINE_RE.test(description)) continue;

    const explicitCr = /\bCR\b/i.test(amountToken);
    const explicitDr = /\bDR\b/i.test(amountToken);
    const hasExplicitNegative =
      parsedAmt < 0 || amountToken.trim().startsWith('-') || amountToken.trim().startsWith('(');

    let isCredit = false;
    let confidence: PdfVerificationRow['confidence'] = 'medium';

    if (explicitCr) {
      isCredit = true;
      confidence = 'high';
    } else if (explicitDr || hasExplicitNegative) {
      isCredit = false;
      confidence = 'high';
    } else if (CREDIT_HINT_RE.test(description) && !DEBIT_HINT_RE.test(description)) {
      isCredit = true;
      confidence = 'medium';
    } else if (DEBIT_HINT_RE.test(description)) {
      isCredit = false;
      confidence = 'high';
    } else {
      isCredit = false;
      confidence = hasRunningBalance ? 'medium' : 'low';
    }

    const signed = isCredit ? Math.abs(parsedAmt) : -Math.abs(parsedAmt);
    const category = matchCategoryByRules(description, signed, rules);

    results.push({
      tempId: createId('pdfrow'),
      date,
      description,
      amount: Math.round(Math.abs(parsedAmt) * 100) / 100,
      isCredit,
      category,
      included: true,
      rawLine: line,
      page: row.page,
      confidence,
    });
  }

  return results;
}

/**
 * Pure helper accepting pre-extracted per-page text items (handy for unit tests).
 */
export function parsePdfTextItems(
  pages: PdfTextItemLike[][],
  rules: CategorizationRule[],
  defaultYear = new Date().getFullYear()
): PdfStatementParseResult {
  const allRows: PdfGroupedRow[] = [];
  let totalTextItems = 0;

  pages.forEach((items, idx) => {
    totalTextItems += items.length;
    allRows.push(...groupTextItemsIntoRows(items, idx + 1));
  });

  const rows = extractTransactionsFromRows(allRows, rules, defaultYear);
  const detectedYear = detectStatementYear(allRows, defaultYear);
  const likelyScanned = pages.length > 0 && totalTextItems < 12;

  return {
    pageCount: pages.length,
    totalTextItems,
    rows,
    detectedYear,
    likelyScanned,
  };
}

/**
 * Reads a bank statement PDF fully in-browser using pdfjs-dist's in-thread worker
 * and returns candidate rows for the Interactive Verification Table.
 */
export async function parsePdfStatementFile(
  data: ArrayBuffer,
  rules: CategorizationRule[]
): Promise<PdfStatementParseResult> {
  const { pdfjsLib } = await import('../utils/pdfWorkerSetup');
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(data) });
  const pdf = await loadingTask.promise;

  const pages: PdfTextItemLike[][] = [];
  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    const items: PdfTextItemLike[] = [];
    for (const raw of content.items) {
      if ('str' in raw && typeof raw.str === 'string' && Array.isArray(raw.transform)) {
        items.push({
          str: raw.str,
          x: Number(raw.transform[4]) || 0,
          y: Number(raw.transform[5]) || 0,
          width: 'width' in raw ? Number(raw.width) || 0 : 0,
        });
      }
    }
    pages.push(items);
  }

  return parsePdfTextItems(pages, rules);
}
