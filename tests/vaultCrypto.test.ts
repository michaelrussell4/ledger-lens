import { describe, expect, it } from 'vitest';
import { decryptVault, encryptVault, VAULT_ITERATIONS } from '../src/utils/vaultCrypto';
import { DEFAULT_RULES } from '../src/data/categories';
import type { Transaction } from '../src/types/ledger';

describe('AES-256-GCM .vault Crypto', () => {
  const sampleTxns: Transaction[] = [
    {
      id: 't1',
      date: '2026-12-01',
      description: 'NORTHSTAR SYSTEMS PAYROLL',
      amount: 4125.0,
      category: 'income',
      account: 'Checking ••4821',
      source: 'csv',
    },
    {
      id: 't2',
      date: '2026-12-04',
      description: 'TRADER JOES #128',
      amount: -148.32,
      category: 'groceries',
      account: 'Sapphire ••7310',
      source: 'ofx',
      fitId: 'FIT-123',
    },
  ];

  it('round-trips transactions and rules with AES-256-GCM and PBKDF2 250k iterations', async () => {
    const encrypted = await encryptVault(sampleTxns, DEFAULT_RULES, 'nordic-emerald-42!');
    const parsed = JSON.parse(encrypted);
    expect(parsed.format).toBe('ledger-lens-vault');
    expect(parsed.cipher).toBe('AES-256-GCM');
    expect(parsed.iterations).toBe(VAULT_ITERATIONS);
    expect(encrypted).not.toContain('NORTHSTAR');

    const restored = await decryptVault(encrypted, 'nordic-emerald-42!');
    expect(restored.app).toBe('ledger-lens');
    expect(restored.transactions).toEqual(sampleTxns);
    expect(restored.rules).toEqual(DEFAULT_RULES);
  });

  it('rejects wrong passphrase and tampered ciphertext', async () => {
    const encrypted = await encryptVault(sampleTxns, DEFAULT_RULES, 'correct-horse-battery');
    await expect(decryptVault(encrypted, 'wrong-passphrase')).rejects.toThrow(
      /Incorrect passphrase|tampered/i
    );

    const parsed = JSON.parse(encrypted);
    // Flip a character in the middle of ciphertext
    const chars = parsed.ciphertext.split('');
    const idx = Math.floor(chars.length / 2);
    chars[idx] = chars[idx] === 'A' ? 'B' : 'A';
    parsed.ciphertext = chars.join('');

    await expect(decryptVault(JSON.stringify(parsed), 'correct-horse-battery')).rejects.toThrow(
      /Incorrect passphrase|tampered/i
    );
  });
});
