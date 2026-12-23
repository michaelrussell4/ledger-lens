import { describe, expect, it } from 'vitest';
import {
  applyCsvMapping,
  detectCsvPreset,
  parseCsvRows,
  parseCsvToTransactions,
} from '../src/parsers/csv';
import { DEFAULT_RULES } from '../src/data/categories';

describe('CSV / TSV Parser', () => {
  it('handles quoted commas, escaped quotes, and CRLF line endings', () => {
    const csv = [
      'Transaction Date,Post Date,Description,Category,Type,Amount,Memo',
      '07/04/2026,07/05/2026,"WHOLE FOODS, ""ORGANIC"" MKT #1024",Groceries,Sale,-142.58,',
      '07/06/2026,07/06/2026,"ACME, INC. PAYROLL",Income,Deposit,4125.00,"Biweekly, net"',
    ].join('\r\n');

    const { transactions, detection } = parseCsvToTransactions(csv, DEFAULT_RULES);
    expect(detection.preset).toBe('chase');
    expect(transactions).toHaveLength(2);
    expect(transactions[0].description).toBe('WHOLE FOODS, "ORGANIC" MKT #1024');
    expect(transactions[0].amount).toBe(-142.58);
    expect(transactions[0].date).toBe('2026-07-04');
    expect(transactions[1].amount).toBe(4125);
    expect(transactions[1].category).toBe('income');
  });

  it('auto-detects Capital One separate Debit / Credit columns', () => {
    const csv = [
      'Transaction Date,Posted Date,Card No.,Description,Category,Debit,Credit',
      '2026-08-01,2026-08-02,1234,TRADER JOES #128,Merchandise,89.42,',
      '2026-08-05,2026-08-06,1234,PAYMENT THANK YOU,Payment,,500.00',
    ].join('\n');

    const { transactions, detection } = parseCsvToTransactions(csv, DEFAULT_RULES);
    expect(detection.preset).toBe('capital-one');
    expect(detection.mapping.amountMode).toBe('split');
    expect(transactions).toHaveLength(2);
    expect(transactions[0].amount).toBe(-89.42);
    expect(transactions[0].category).toBe('groceries');
    expect(transactions[1].amount).toBe(500);
    expect(transactions[1].category).toBe('transfer');
  });

  it('auto-detects Amex, Bank of America, and Mint headers', () => {
    const amex = parseCsvRows('Date,Description,Card Member,Account #,Amount\n09/10/2026,NETFLIX.COM,JANE,1001,22.99');
    expect(detectCsvPreset(amex.rows).preset).toBe('amex');
    const amexTx = applyCsvMapping(amex.rows, detectCsvPreset(amex.rows).mapping, DEFAULT_RULES);
    expect(amexTx[0].amount).toBe(-22.99);

    const bofa = parseCsvRows('Date,Description,Amount,Running Bal.\n09/12/2026,CITY ELECTRIC,-134.50,4512.00');
    expect(detectCsvPreset(bofa.rows).preset).toBe('bofa');

    const mint = parseCsvRows(
      'Date,Description,Original Description,Amount,Transaction Type,Category,Account Name\n9/14/2026,Spotify,SPOTIFY USA,19.99,debit,Music,Sapphire'
    );
    const mintDet = detectCsvPreset(mint.rows);
    expect(mintDet.preset).toBe('mint');
    const mintTx = applyCsvMapping(mint.rows, mintDet.mapping, DEFAULT_RULES);
    expect(mintTx[0].amount).toBe(-19.99);
    expect(mintTx[0].account).toBe('Sapphire');
  });

  it('parses TSV files and respects manual column-mapping overrides', () => {
    const tsv = 'When\tVendor\tOut\tIn\n2026-10-01\tBlue Bottle Coffee\t$7.50\t\n2026-10-02\tRefund\t\t$12.00';
    const grid = parseCsvRows(tsv);
    expect(grid.delimiter).toBe('\t');
    const txns = applyCsvMapping(
      grid.rows,
      {
        dateCol: 0,
        descriptionCol: 1,
        amountMode: 'split',
        amountCol: -1,
        debitCol: 2,
        creditCol: 3,
        categoryCol: -1,
        accountCol: -1,
        invertSign: false,
        hasHeader: true,
      },
      DEFAULT_RULES,
      'Custom Card'
    );
    expect(txns).toHaveLength(2);
    expect(txns[0].amount).toBe(-7.5);
    expect(txns[0].account).toBe('Custom Card');
    expect(txns[1].amount).toBe(12);
  });
});
