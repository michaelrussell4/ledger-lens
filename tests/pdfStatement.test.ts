import { describe, expect, it } from 'vitest';
import {
  extractTransactionsFromRows,
  groupTextItemsIntoRows,
  parsePdfTextItems,
  type PdfTextItemLike,
} from '../src/parsers/pdfStatement';
import { DEFAULT_RULES } from '../src/data/categories';

describe('PDF Statement Parser Heuristics', () => {
  it('groups text items by Y-coordinate with jitter tolerance and orders top-to-bottom', () => {
    const items: PdfTextItemLike[] = [
      { str: '12/02', x: 40, y: 700 },
      { str: 'SPOTIFY USA', x: 110, y: 701.2 },
      { str: '-19.99', x: 480, y: 699.4 },
      { str: 'Statement Period: Dec 2026', x: 40, y: 760 },
      { str: '12/05', x: 40, y: 675 },
      { str: 'DIRECT DEPOSIT PAYROLL', x: 110, y: 675.5 },
      { str: '4,125.00', x: 470, y: 674.8 },
    ];

    const rows = groupTextItemsIntoRows(items, 1);
    expect(rows).toHaveLength(3);
    expect(rows[0].text).toBe('Statement Period: Dec 2026');
    expect(rows[1].text).toBe('12/02 SPOTIFY USA -19.99');
    expect(rows[2].text).toBe('12/05 DIRECT DEPOSIT PAYROLL 4,125.00');
  });

  it('extracts dates, descriptions, amounts, and applies credit/debit heuristics', () => {
    const items: PdfTextItemLike[] = [
      { str: 'Account Statement 2026', x: 40, y: 780 },
      { str: 'Beginning Balance', x: 40, y: 750 },
      { str: '5,000.00', x: 480, y: 750 },
      // Explicit debit
      { str: '11/03', x: 40, y: 720 },
      { str: 'TRADER JOES #128', x: 110, y: 720 },
      { str: '-148.32', x: 480, y: 720 },
      // Running balance style with credit keyword hint
      { str: '11/15', x: 40, y: 700 },
      { str: 'NORTHSTAR PAYROLL DIRECT DEPOSIT', x: 110, y: 700 },
      { str: '4,125.00', x: 410, y: 700 },
      { str: '8,976.68', x: 490, y: 700 },
      // Explicit CR suffix
      { str: '11/20', x: 40, y: 680 },
      { str: 'TARGET REFUND', x: 110, y: 680 },
      { str: '32.50 CR', x: 480, y: 680 },
      // Summary line should be skipped
      { str: '11/30', x: 40, y: 660 },
      { str: 'Ending Balance', x: 110, y: 660 },
      { str: '8,976.68', x: 480, y: 660 },
    ];

    const grouped = groupTextItemsIntoRows(items, 1);
    const extracted = extractTransactionsFromRows(grouped, DEFAULT_RULES, 2026);
    expect(extracted).toHaveLength(3);

    expect(extracted[0]).toMatchObject({
      date: '2026-11-03',
      description: 'TRADER JOES #128',
      amount: 148.32,
      isCredit: false,
      category: 'groceries',
      confidence: 'high',
    });

    expect(extracted[1]).toMatchObject({
      date: '2026-11-15',
      amount: 4125,
      isCredit: true,
      category: 'income',
    });

    expect(extracted[2]).toMatchObject({
      date: '2026-11-20',
      description: 'TARGET REFUND',
      amount: 32.5,
      isCredit: true,
      confidence: 'high',
    });
  });

  it('flags PDFs with almost no text items as likely scanned', () => {
    const result = parsePdfTextItems([[{ str: 'Scan', x: 10, y: 10 }]], DEFAULT_RULES, 2026);
    expect(result.likelyScanned).toBe(true);
    expect(result.rows).toHaveLength(0);
  });
});
