import type { CategorizationRule, Transaction } from '../types/ledger';
import { matchCategoryByRules } from '../data/categories';
import { createId } from '../utils/format';

export interface OfxParseResult {
  format: 'SGML' | 'XML';
  accountLabel: string;
  currency: string;
  transactions: Transaction[];
}

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts a tag value from either XML (<TAG>value</TAG>) or SGML v1 (<TAG>value\n).
 */
function extractTag(block: string, tagName: string): string | undefined {
  // XML closed tag first
  const xmlRe = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)</${tagName}>`, 'i');
  const xmlMatch = xmlRe.exec(block);
  if (xmlMatch) return decodeEntities(xmlMatch[1]);

  // SGML unclosed tag: read until next '<' or newline
  const sgmlRe = new RegExp(`<${tagName}>([^<\\r\\n]*)`, 'i');
  const sgmlMatch = sgmlRe.exec(block);
  if (sgmlMatch) return decodeEntities(sgmlMatch[1]);

  return undefined;
}

/**
 * Converts OFX date format (YYYYMMDD or YYYYMMDDHHMMSS.XXX[-5:EST]) to ISO YYYY-MM-DD.
 */
function parseOfxDate(raw: string | undefined): string | null {
  if (!raw) return null;
  const m = /^(\d{4})(\d{2})(\d{2})/.exec(raw.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (y < 1900 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

/**
 * Parses OFX / QFX files supporting both SGML v1 (header + unclosed tags)
 * and XML v2 (<?xml ...?><OFX>...</OFX>).
 */
export function parseOfx(
  input: string,
  rules: CategorizationRule[],
  fallbackAccount = 'OFX Account'
): OfxParseResult {
  const text = input.replace(/^\uFEFF/, '');
  const isXml =
    /<\?xml/i.test(text) ||
    /<\?OFX\s/i.test(text) ||
    (!/DATA\s*:\s*OFXSGML/i.test(text) && /<\/(TRNAMT|DTPOSTED|FITID|NAME|CURDEF)>/i.test(text));
  const format: 'SGML' | 'XML' = isXml ? 'XML' : 'SGML';

  const currency = extractTag(text, 'CURDEF') ?? 'USD';
  const org = extractTag(text, 'ORG');
  const acctId = extractTag(text, 'ACCTID');
  const maskedAcct = acctId ? `••${acctId.slice(-4)}` : '';
  const accountLabel =
    [org, maskedAcct].filter(Boolean).join(' ') || fallbackAccount;

  const blocks = extractStmtTrnBlocks(text);
  const transactions: Transaction[] = [];

  for (const block of blocks) {
    const dtPosted = parseOfxDate(extractTag(block, 'DTPOSTED'));
    const rawAmt = extractTag(block, 'TRNAMT');
    if (!dtPosted || !rawAmt) continue;

    const amount = Number.parseFloat(rawAmt.replace(/,/g, '').trim());
    if (!Number.isFinite(amount)) continue;

    const name = extractTag(block, 'NAME') ?? '';
    const memo = extractTag(block, 'MEMO') ?? '';
    const fitId = extractTag(block, 'FITID');
    const description = name || memo || 'OFX Transaction';
    const cleanMemo = name && memo && memo !== name ? memo : undefined;

    const category = matchCategoryByRules(
      cleanMemo ? `${description} ${cleanMemo}` : description,
      amount,
      rules
    );

    transactions.push({
      id: createId('ofx'),
      date: dtPosted,
      description,
      amount: Math.round(amount * 100) / 100,
      category,
      account: accountLabel,
      source: 'ofx',
      fitId: fitId || undefined,
      memo: cleanMemo,
    });
  }

  return { format, accountLabel, currency, transactions };
}

function extractStmtTrnBlocks(text: string): string[] {
  const blocks: string[] = [];
  const openRe = /<STMTTRN>/gi;
  const positions: number[] = [];
  let match: RegExpExecArray | null;

  while ((match = openRe.exec(text)) !== null) {
    positions.push(match.index + match[0].length);
  }

  for (let i = 0; i < positions.length; i++) {
    const start = positions[i];
    const nextStart = i + 1 < positions.length ? positions[i + 1] - '<STMTTRN>'.length : text.length;
    const slice = text.slice(start, nextStart);
    const closeIdx = slice.search(/<\/STMTTRN>|<\/BANKTRANLIST>/i);
    blocks.push(closeIdx !== -1 ? slice.slice(0, closeIdx) : slice);
  }

  return blocks;
}
