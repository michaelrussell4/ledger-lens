import type { CategorizationRule, Transaction, VaultPayload } from '../types/ledger';

export const VAULT_ITERATIONS = 250_000;
export const VAULT_SALT_BYTES = 16;
export const VAULT_IV_BYTES = 12;

export interface EncryptedVaultEnvelope {
  format: 'ledger-lens-vault';
  version: 1;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  cipher: 'AES-256-GCM';
  salt: string; // base64
  iv: string; // base64
  ciphertext: string; // base64
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

async function deriveKey(passphrase: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await globalThis.crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  return globalThis.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Encrypts ledger transactions and rules into a portable AES-256-GCM `.vault` JSON string
 * using PBKDF2-SHA256 (250,000 iterations), random 16-byte salt, and random 12-byte IV.
 */
export async function encryptVault(
  transactions: Transaction[],
  rules: CategorizationRule[],
  passphrase: string
): Promise<string> {
  if (!passphrase || passphrase.length < 4) {
    throw new Error('Passphrase must be at least 4 characters.');
  }

  const payload: VaultPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    app: 'ledger-lens',
    transactions,
    rules,
  };

  const salt = globalThis.crypto.getRandomValues(new Uint8Array(VAULT_SALT_BYTES));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(VAULT_IV_BYTES));
  const key = await deriveKey(passphrase, salt, VAULT_ITERATIONS);

  const plaintext = new TextEncoder().encode(JSON.stringify(payload));
  const ciphertextBuffer = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    plaintext
  );

  const envelope: EncryptedVaultEnvelope = {
    format: 'ledger-lens-vault',
    version: 1,
    kdf: 'PBKDF2-SHA256',
    iterations: VAULT_ITERATIONS,
    cipher: 'AES-256-GCM',
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(ciphertextBuffer)),
  };

  return JSON.stringify(envelope, null, 2);
}

/**
 * Decrypts and validates a `.vault` string created by `encryptVault`.
 * Throws a clear error if the file is malformed, tampered with, or passphrase is wrong.
 */
export async function decryptVault(vaultJson: string, passphrase: string): Promise<VaultPayload> {
  let envelope: Partial<EncryptedVaultEnvelope>;
  try {
    envelope = JSON.parse(vaultJson) as Partial<EncryptedVaultEnvelope>;
  } catch {
    throw new Error('Invalid vault file: not valid JSON.');
  }

  if (
    envelope.format !== 'ledger-lens-vault' ||
    envelope.version !== 1 ||
    envelope.cipher !== 'AES-256-GCM' ||
    typeof envelope.salt !== 'string' ||
    typeof envelope.iv !== 'string' ||
    typeof envelope.ciphertext !== 'string' ||
    typeof envelope.iterations !== 'number'
  ) {
    throw new Error('Unrecognized vault format or unsupported version.');
  }

  const salt = base64ToBytes(envelope.salt);
  const iv = base64ToBytes(envelope.iv);
  const ciphertext = base64ToBytes(envelope.ciphertext);

  if (salt.length < 16 || iv.length !== 12 || ciphertext.length === 0) {
    throw new Error('Corrupted vault header parameters.');
  }

  const key = await deriveKey(passphrase, salt, envelope.iterations);

  let plaintextBuffer: ArrayBuffer;
  try {
    plaintextBuffer = await globalThis.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(iv) },
      key,
      toArrayBuffer(ciphertext)
    );
  } catch {
    throw new Error('Incorrect passphrase or vault file has been tampered with.');
  }

  const decoded = new TextDecoder().decode(plaintextBuffer);
  const payload = JSON.parse(decoded) as VaultPayload;

  if (
    payload.app !== 'ledger-lens' ||
    !Array.isArray(payload.transactions) ||
    !Array.isArray(payload.rules)
  ) {
    throw new Error('Decrypted payload failed LedgerLens schema validation.');
  }

  return payload;
}
