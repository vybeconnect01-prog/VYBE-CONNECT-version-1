import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const FIELD_PREFIX = 'vbe1:';
const MEDIA_MAGIC = Buffer.from('VBM1', 'ascii');
const DATA_DIR = path.resolve(process.cwd(), '.vybe-data');
const LOCAL_KEY_FILE = path.resolve(DATA_DIR, '.local-encryption.key');

let cachedMasterKey: Buffer | null = null;
let warnedEphemeralKey = false;

function getMasterKeyBytes(): Buffer {
  const envKey = process.env.VYBE_ENCRYPTION_KEY?.trim();
  if (envKey && envKey.length >= 16) {
    return crypto.createHash('sha256').update(envKey, 'utf8').digest();
  }
  if (cachedMasterKey) return cachedMasterKey;

  if (!warnedEphemeralKey && process.env.NODE_ENV !== 'test') {
    warnedEphemeralKey = true;
    console.warn(
      '[SECURITY] VYBE_ENCRYPTION_KEY is not set; using local persistent key in .vybe-data/.local-encryption.key. Set VYBE_ENCRYPTION_KEY in production secrets.'
    );
  }

  try {
    if (fs.existsSync(LOCAL_KEY_FILE)) {
      const hex = fs.readFileSync(LOCAL_KEY_FILE, 'utf8').trim();
      if (/^[0-9a-f]{64}$/i.test(hex)) {
        cachedMasterKey = Buffer.from(hex, 'hex');
        return cachedMasterKey;
      }
    }
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const generated = crypto.randomBytes(32);
    fs.writeFileSync(LOCAL_KEY_FILE, generated.toString('hex'), { mode: 0o600 });
    cachedMasterKey = generated;
    return cachedMasterKey;
  } catch {
    cachedMasterKey = crypto.randomBytes(32);
    return cachedMasterKey;
  }
}

export function deriveSubkey(purpose: string, customSecret?: string): Buffer {
  const ikm =
    customSecret && customSecret.trim().length >= 16
      ? crypto.createHash('sha256').update(customSecret.trim(), 'utf8').digest()
      : getMasterKeyBytes();
  return Buffer.from(
    crypto.hkdfSync(
      'sha256',
      ikm,
      Buffer.from('vybe-connect-hkdf-salt-2026', 'utf8'),
      Buffer.from(purpose, 'utf8'),
      32
    )
  );
}

export function encryptField(plaintext: string | null | undefined): string {
  if (plaintext == null) return '';
  const str = String(plaintext);
  if (!str) return '';
  if (str.startsWith(FIELD_PREFIX)) return str;

  const key = deriveSubkey('vybe-db-field-v1');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(str, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${FIELD_PREFIX}${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

function decodeBase64UrlStrict(raw: string, allowEmpty = false): Buffer {
  if (typeof raw !== 'string') {
    throw new Error('CORRUPT_BASE64URL_TOKEN');
  }
  if (raw.length === 0) {
    if (allowEmpty) return Buffer.alloc(0);
    throw new Error('EMPTY_BASE64URL_TOKEN');
  }
  if (!/^[A-Za-z0-9_-]+$/.test(raw)) {
    throw new Error('CORRUPT_BASE64URL_TOKEN');
  }
  const decoded = Buffer.from(raw, 'base64url');
  if (decoded.toString('base64url') !== raw) {
    throw new Error('CORRUPT_BASE64URL_PADDING');
  }
  return decoded;
}

export function decryptField(value: string | null | undefined): string {
  if (value == null) return '';
  const str = String(value);
  if (!str) return '';
  if (!str.startsWith(FIELD_PREFIX)) return str;

  const payload = str.slice(FIELD_PREFIX.length);
  const parts = payload.split(':');
  if (parts.length !== 3) {
    throw new Error('CORRUPT_ENCRYPTED_FIELD');
  }
  const [ivB64, tagB64, cipherB64] = parts;
  const iv = decodeBase64UrlStrict(ivB64);
  const tag = decodeBase64UrlStrict(tagB64);
  const ciphertext = decodeBase64UrlStrict(cipherB64, true);
  if (iv.length !== 12 || tag.length !== 16) {
    throw new Error('CORRUPT_ENCRYPTED_FIELD');
  }
  const key = deriveSubkey('vybe-db-field-v1');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return plain.toString('utf8');
}

export function isEncryptedField(value: string | null | undefined): boolean {
  return typeof value === 'string' && value.startsWith(FIELD_PREFIX);
}

export function encryptMediaBuffer(plainBuffer: Buffer): Buffer {
  const key = deriveSubkey('vybe-private-media-v1');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plainBuffer), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([MEDIA_MAGIC, iv, tag, ciphertext]);
}

export function decryptMediaBuffer(storedBuffer: Buffer): Buffer {
  if (
    storedBuffer.length >= 32 &&
    storedBuffer.subarray(0, 4).equals(MEDIA_MAGIC)
  ) {
    const iv = storedBuffer.subarray(4, 16);
    const tag = storedBuffer.subarray(16, 32);
    const ciphertext = storedBuffer.subarray(32);
    const key = deriveSubkey('vybe-private-media-v1');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  }
  // Legacy unencrypted file fallback
  return storedBuffer;
}

export interface EncryptedBackupEnvelope {
  format: 'vybe_backup_v1';
  alg: 'AES-256-GCM';
  createdAt: string;
  sha256Plain: string;
  iv: string;
  tag: string;
  ciphertext: string;
}

export function createEncryptedBackupEnvelope(
  plainBytes: Buffer,
  passphraseOverride?: string
): EncryptedBackupEnvelope {
  const backupSecret =
    passphraseOverride?.trim() || process.env.VYBE_BACKUP_KEY?.trim() || undefined;
  const key = deriveSubkey('vybe-backup-v1', backupSecret);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plainBytes), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    format: 'vybe_backup_v1',
    alg: 'AES-256-GCM',
    createdAt: new Date().toISOString(),
    sha256Plain: crypto.createHash('sha256').update(plainBytes).digest('hex'),
    iv: iv.toString('base64url'),
    tag: tag.toString('base64url'),
    ciphertext: ciphertext.toString('base64url'),
  };
}

export function decryptBackupEnvelope(
  envelope: EncryptedBackupEnvelope,
  passphraseOverride?: string
): Buffer {
  if (envelope.format !== 'vybe_backup_v1') {
    throw new Error('Unsupported backup envelope format.');
  }
  const backupSecret =
    passphraseOverride?.trim() || process.env.VYBE_BACKUP_KEY?.trim() || undefined;
  const key = deriveSubkey('vybe-backup-v1', backupSecret);
  const iv = decodeBase64UrlStrict(envelope.iv);
  const tag = decodeBase64UrlStrict(envelope.tag);
  const ciphertext = decodeBase64UrlStrict(envelope.ciphertext, true);
  if (iv.length !== 12 || tag.length !== 16) {
    throw new Error('CORRUPT_BACKUP_ENVELOPE');
  }
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  const digest = crypto.createHash('sha256').update(plain).digest('hex');
  if (digest !== envelope.sha256Plain) {
    throw new Error('Backup integrity check failed.');
  }
  return plain;
}

export function computeChainedEntryHash(prevHash: string, canonicalPayload: string): string {
  const macKey = deriveSubkey('vybe-ledger-chain-v1');
  return crypto
    .createHmac('sha256', macKey)
    .update(`${prevHash || 'GENESIS'}|${canonicalPayload}`, 'utf8')
    .digest('hex');
}

/* ================= RFC 6238 TOTP (2FA) ================= */

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function encodeBase32(bytes: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < bytes.length; i += 1) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function decodeBase32(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (let i = 0; i < clean.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function generateTotpSecret(): string {
  return encodeBase32(crypto.randomBytes(20));
}

export function generateTotpCode(
  secretBase32: string,
  timestampMs = Date.now(),
  stepSec = 30,
  digits = 6
): string {
  const key = decodeBase32(secretBase32);
  const counter = Math.floor(timestampMs / 1000 / stepSec);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  counterBuf.writeUInt32BE(counter >>> 0, 4);
  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 10 ** digits).padStart(digits, '0');
}

export function verifyTotpCode(
  secretBase32: string,
  token: string,
  windowSteps = 1,
  nowMs = Date.now()
): boolean {
  const clean = token.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(clean)) return false;
  const tokenBuf = Buffer.from(clean, 'utf8');
  for (let offset = -windowSteps; offset <= windowSteps; offset += 1) {
    const expected = generateTotpCode(secretBase32, nowMs + offset * 30_000);
    const expBuf = Buffer.from(expected, 'utf8');
    if (
      tokenBuf.length === expBuf.length &&
      crypto.timingSafeEqual(tokenBuf, expBuf)
    ) {
      return true;
    }
  }
  return false;
}

export function buildTotpUri(secretBase32: string, accountLabel: string): string {
  const issuer = 'VYBE CONNECT';
  const label = encodeURIComponent(`${issuer}:${accountLabel}`);
  return `otpauth://totp/${label}?secret=${secretBase32}&issuer=${encodeURIComponent(
    issuer
  )}&algorithm=SHA1&digits=6&period=30`;
}

export function generateRecoveryCodes(count = 8): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const raw = crypto.randomBytes(4).toString('hex').toUpperCase();
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4, 8)}`);
  }
  return codes;
}

/* ================= WEBAUTHN SIGNATURE VERIFICATION ================= */

export function verifyWebAuthnAssertionSignature(params: {
  publicKeySpkiB64: string;
  publicKeyAlg?: number;
  authenticatorDataB64u: string;
  clientDataJsonB64u: string;
  signatureB64u: string;
  expectedRpId?: string;
}): { ok: boolean; error?: string } {
  try {
    const authData = Buffer.from(params.authenticatorDataB64u, 'base64url');
    const clientDataRaw = Buffer.from(params.clientDataJsonB64u, 'base64url');
    const signature = Buffer.from(params.signatureB64u, 'base64url');

    if (authData.length < 37 || signature.length < 16) {
      return { ok: false, error: 'Malformed WebAuthn assertion buffers.' };
    }

    if (params.expectedRpId) {
      const rpHashExpected = crypto
        .createHash('sha256')
        .update(params.expectedRpId, 'utf8')
        .digest();
      const rpHashActual = authData.subarray(0, 32);
      if (!crypto.timingSafeEqual(rpHashExpected, rpHashActual)) {
        return { ok: false, error: 'WebAuthn relying party ID mismatch.' };
      }
    }

    const flags = authData[32];
    const userPresent = (flags & 0x01) !== 0;
    if (!userPresent) {
      return { ok: false, error: 'WebAuthn user presence flag missing.' };
    }

    const clientDataHash = crypto.createHash('sha256').update(clientDataRaw).digest();
    const signedData = Buffer.concat([authData, clientDataHash]);

    const spkiDer = Buffer.from(params.publicKeySpkiB64, 'base64');
    const keyObj = crypto.createPublicKey({
      key: spkiDer,
      format: 'der',
      type: 'spki',
    });

    const verifier = crypto.createVerify('SHA256');
    verifier.update(signedData);
    verifier.end();

    const valid = verifier.verify(keyObj, signature);
    if (!valid) {
      return { ok: false, error: 'Cryptographic passkey signature invalid.' };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to verify passkey signature.',
    };
  }
}
