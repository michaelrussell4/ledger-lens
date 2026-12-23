import { describe, expect, it } from 'vitest';
import { parseOfx } from '../src/parsers/ofx';
import { DEFAULT_RULES } from '../src/data/categories';

describe('OFX / QFX Parser', () => {
  it('parses legacy SGML v1 <STMTTRN> blocks with unclosed tags', () => {
    const sgml = `OFXHEADER:100
DATA:OFXSGML
VERSION:102

<OFX>
<SIGNONMSGSRSV1>
<SONRS><FI><ORG>NORDIC BANK</FI></SONRS>
</SIGNONMSGSRSV1>
<BANKMSGSRSV1>
<STMTTRNRS>
<STMTRS>
<CURDEF>USD
<BANKACCTFROM>
<ACCTID>000123456789
</BANKACCTFROM>
<BANKTRANLIST>
<STMTTRN>
<TRNTYPE>DEBIT
<DTPOSTED>20261104120000.000[-5:EST]
<TRNAMT>-148.32
<FITID>202611040001
<NAME>TRADER JOES #128
<MEMO>GROCERIES &amp; PRODUCE
</STMTTRN>
<STMTTRN>
<TRNTYPE>CREDIT
<DTPOSTED>20261115
<TRNAMT>4125.00
<FITID>202611150002
<NAME>NORTHSTAR SYSTEMS PAYROLL
</STMTTRN>
</BANKTRANLIST>
</STMTRS>
</STMTTRNRS>
</BANKMSGSRSV1>
</OFX>`;

    const result = parseOfx(sgml, DEFAULT_RULES);
    expect(result.format).toBe('SGML');
    expect(result.currency).toBe('USD');
    expect(result.accountLabel).toContain('NORDIC BANK');
    expect(result.accountLabel).toContain('6789');
    expect(result.transactions).toHaveLength(2);
    expect(result.transactions[0]).toMatchObject({
      date: '2026-11-04',
      amount: -148.32,
      description: 'TRADER JOES #128',
      memo: 'GROCERIES & PRODUCE',
      fitId: '202611040001',
      category: 'groceries',
      source: 'ofx',
    });
    expect(result.transactions[1]).toMatchObject({
      date: '2026-11-15',
      amount: 4125,
      category: 'income',
    });
  });

  it('parses modern XML v2 <STMTTRN> blocks with closed tags', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?OFX OFXHEADER="200" VERSION="220"?>
<OFX>
  <CREDITCARDMSGSRSV1>
    <CCSTMTTRNRS>
      <CCSTMTRS>
        <CURDEF>USD</CURDEF>
        <CCACCTFROM><ACCTID>999988887310</ACCTID></CCACCTFROM>
        <BANKTRANLIST>
          <STMTTRN>
            <TRNTYPE>DEBIT</TRNTYPE>
            <DTPOSTED>20261202</DTPOSTED>
            <TRNAMT>-22.99</TRNAMT>
            <FITID>CC-901</FITID>
            <NAME>NETFLIX.COM *8841 CA</NAME>
            <MEMO>STREAMING</MEMO>
          </STMTTRN>
          <STMTTRN>
            <TRNTYPE>CREDIT</TRNTYPE>
            <DTPOSTED>20261210</DTPOSTED>
            <TRNAMT>45.50</TRNAMT>
            <FITID>CC-902</FITID>
            <NAME>TARGET REFUND</NAME>
          </STMTTRN>
        </BANKTRANLIST>
      </CCSTMTRS>
    </CCSTMTTRNRS>
  </CREDITCARDMSGSRSV1>
</OFX>`;

    const result = parseOfx(xml, DEFAULT_RULES);
    expect(result.format).toBe('XML');
    expect(result.accountLabel).toContain('7310');
    expect(result.transactions).toHaveLength(2);
    expect(result.transactions[0].description).toBe('NETFLIX.COM *8841 CA');
    expect(result.transactions[0].category).toBe('subscriptions');
    expect(result.transactions[1].amount).toBe(45.5);
    expect(result.transactions[1].fitId).toBe('CC-902');
  });
});
