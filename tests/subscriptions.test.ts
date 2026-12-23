import { describe, expect, it } from 'vitest';
import {
  analyzeSubscriptionsAndAnomalies,
  normalizeMerchantName,
} from '../src/analytics/subscriptions';
import { buildSampleLedger } from '../src/data/sampleLedger';
import type { Transaction } from '../src/types/ledger';

describe('Subscriptions & Anomaly Detector', () => {
  it('normalizes merchant strings by stripping store numbers, card suffixes, and state codes', () => {
    expect(normalizeMerchantName('NETFLIX.COM *8841 CA').key).toBe('netflix');
    expect(normalizeMerchantName('SWEETGREEN #1042').key).toBe('sweetgreen');
    expect(normalizeMerchantName('COSTCO WHSE #0412').key).toBe('costco whse');
  });

  it('detects monthly cadence, annualized cost, price hikes, and duplicate charges', () => {
    const txns: Transaction[] = [
      { id: '1', date: '2026-07-12', description: 'NETFLIX.COM *1111', amount: -15.49, category: 'subscriptions', account: 'Card', source: 'csv' },
      { id: '2', date: '2026-08-12', description: 'NETFLIX.COM *2222', amount: -15.49, category: 'subscriptions', account: 'Card', source: 'csv' },
      { id: '3', date: '2026-09-12', description: 'NETFLIX.COM *3333', amount: -22.99, category: 'subscriptions', account: 'Card', source: 'csv' },
      { id: '4', date: '2026-10-12', description: 'NETFLIX.COM *4444', amount: -22.99, category: 'subscriptions', account: 'Card', source: 'csv' },
      // Duplicate charge within 2 days
      { id: '5', date: '2026-10-05', description: 'SWEETGREEN #1042', amount: -34.8, category: 'dining', account: 'Card', source: 'csv' },
      { id: '6', date: '2026-10-07', description: 'SWEETGREEN #1042', amount: -34.8, category: 'dining', account: 'Card', source: 'csv' },
    ];

    const result = analyzeSubscriptionsAndAnomalies(txns);

    const netflix = result.recurring.find((r) => r.merchantKey === 'netflix');
    expect(netflix).toBeDefined();
    expect(netflix?.cadence).toBe('monthly');
    expect(netflix?.occurrences).toBe(4);
    expect(netflix?.lastAmount).toBe(22.99);
    expect(netflix?.annualizedCost).toBeCloseTo(22.99 * 12, 2);
    expect(netflix?.hasPriceHike).toBe(true);

    const priceHike = result.anomalies.find((a) => a.type === 'price-hike');
    expect(priceHike).toBeDefined();
    expect(priceHike?.referenceAmount).toBe(15.49);
    expect(priceHike?.amount).toBe(22.99);

    const duplicate = result.anomalies.find((a) => a.type === 'duplicate');
    expect(duplicate).toBeDefined();
    expect(duplicate?.merchantKey).toBe('sweetgreen');
    expect(duplicate?.amount).toBe(34.8);
  });

  it('detects seeded price hikes and duplicate charge in the 6-month sample family ledger', () => {
    const sample = buildSampleLedger();
    const result = analyzeSubscriptionsAndAnomalies(sample);
    expect(result.recurring.length).toBeGreaterThanOrEqual(5);
    expect(result.anomalies.some((a) => a.type === 'price-hike' && a.merchantKey === 'netflix')).toBe(true);
    expect(result.anomalies.some((a) => a.type === 'price-hike' && a.merchantKey === 'metro fiber internet')).toBe(true);
    expect(result.anomalies.some((a) => a.type === 'duplicate' && a.merchantKey === 'sweetgreen')).toBe(true);
  });
});
