// Client-Side End-to-End Encryption (ECDH P-256 + HKDF-SHA256 + AES-256-GCM)
// Private keys stay exclusively inside browser IndexedDB (extractable: false) and never touch the server.

export const E2EE_VERSION = 'vybe-e2ee-v1';
const E2EE_PREFIX = 'vybe:e2ee:v1:';
const E2EE_BLOB_MAGIC = [0x56, 0x42, 0x45, 0x31]; // 'VBE1'
const DB_NAME = 'vybe_e2ee_keystore_v1';
const STORE_NAME = 'identity_keys';

export interface PeerE2eeKeyBundle {
  uid: string;
  handle: string;
  publicKeyJwk: string;
  signingKeyJwk?: string;
  fingerprint: string;
  updatedAt: string;
}

interface StoredIdentityKeys {
  uid: string;
  ecdhPrivateKey: CryptoKey;
  ecdhPublicKey: CryptoKey;
  publicKeyJwk: string;
  fingerprint: string;
}

const memoryKeyStore = new Map<string, StoredIdentityKeys>();
const peerKeyCache = new Map<string, { bundle: PeerE2eeKeyBundle | null; fetchedAt: number }>();

function getSubtle(): SubtleCrypto {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.subtle) {
    return globalThis.crypto.subtle;
  }
  throw new Error('Web Crypto API is unavailable in this environment.');
}

function getRandomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  return bytes;
}

function toBase64Url(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(str: string): Uint8Array {
  const padLen = (4 - (str.length % 4)) % 4;
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen);
  const raw = atob(b64);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) {
    bytes[i] = raw.charCodeAt(i);
  }
  return bytes;
}

async function computeJwkFingerprint(publicKeyJwkStr: string): Promise<string> {
  const subtle = getSubtle();
  const parsed = JSON.parse(publicKeyJwkStr) as Record<string, unknown>;
  const canonical = JSON.stringify({
    crv: parsed.crv,
    kty: parsed.kty,
    x: parsed.x,
    y: parsed.y,
  });
  const digest = new Uint8Array(
    await subtle.digest('SHA-256', new TextEncoder().encode(canonical))
  );
  const digits: string[] = [];
  for (let i = 0; i < 12; i += 2) {
    const val = ((digest[i] << 8) | digest[i + 1]) % 10000;
    digits.push(String(val).padStart(4, '0'));
  }
  return digits.join(' ');
}

function openKeyDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'uid' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readStoredKey(uid: string): Promise<StoredIdentityKeys | null> {
  const mem = memoryKeyStore.get(uid);
  if (mem) return mem;
  const db = await openKeyDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(uid);
      req.onsuccess = () => {
        const rec = req.result as StoredIdentityKeys | undefined;
        if (rec?.ecdhPrivateKey && rec?.publicKeyJwk) {
          memoryKeyStore.set(uid, rec);
          resolve(rec);
        } else {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeStoredKey(rec: StoredIdentityKeys): Promise<void> {
  memoryKeyStore.set(rec.uid, rec);
  const db = await openKeyDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(rec);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getOrCreateIdentityKeyPair(uid: string): Promise<StoredIdentityKeys> {
  const existing = await readStoredKey(uid);
  if (existing) return existing;

  const subtle = getSubtle();
  const keyPair = await subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    false, // non-extractable private key
    ['deriveBits']
  );
  const pubJwkObj = await subtle.exportKey('jwk', keyPair.publicKey);
  const publicKeyJwk = JSON.stringify({
    kty: pubJwkObj.kty,
    crv: pubJwkObj.crv,
    x: pubJwkObj.x,
    y: pubJwkObj.y,
  });
  const fingerprint = await computeJwkFingerprint(publicKeyJwk);
  const record: StoredIdentityKeys = {
    uid,
    ecdhPrivateKey: keyPair.privateKey,
    ecdhPublicKey: keyPair.publicKey,
    publicKeyJwk,
    fingerprint,
  };
  await writeStoredKey(record);
  return record;
}

export async function initUserE2eeKeys(params: {
  uid: string;
  handle: string;
  getIdToken: () => Promise<string | null>;
}): Promise<{ publicKeyJwk: string; fingerprint: string } | null> {
  try {
    const idRecord = await getOrCreateIdentityKeyPair(params.uid);
    const token = await params.getIdToken();
    if (!token) {
      return { publicKeyJwk: idRecord.publicKeyJwk, fingerprint: idRecord.fingerprint };
    }
    await fetch('/api/chat/keys', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        handle: params.handle,
        publicKeyJwk: idRecord.publicKeyJwk,
        fingerprint: idRecord.fingerprint,
      }),
    });
    return { publicKeyJwk: idRecord.publicKeyJwk, fingerprint: idRecord.fingerprint };
  } catch {
    return null;
  }
}

export async function fetchPeerE2eeKey(
  peerHandle: string,
  getIdToken: () => Promise<string | null>,
  forceRefresh = false,
  peerUid?: string
): Promise<PeerE2eeKeyBundle | null> {
  const normalized = peerHandle.trim().toLowerCase();
  const cleanUid = typeof peerUid === 'string' ? peerUid.trim() : '';
  const cacheKey = cleanUid ? `uid:${cleanUid}` : normalized;
  if (!cacheKey) return null;
  const cached = peerKeyCache.get(cacheKey);
  if (!forceRefresh && cached && Date.now() - cached.fetchedAt < 60_000) {
    return cached.bundle;
  }
  try {
    const token = await getIdToken();
    if (!token) return null;
    const pathTarget = normalized || cleanUid;
    const qs = cleanUid ? `?uid=${encodeURIComponent(cleanUid)}` : '';
    const res = await fetch(`/api/chat/keys/${encodeURIComponent(pathTarget)}${qs}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { keyBundle?: PeerE2eeKeyBundle | null };
    const bundle = data.keyBundle ?? null;
    peerKeyCache.set(cacheKey, { bundle, fetchedAt: Date.now() });
    if (normalized) {
      peerKeyCache.set(normalized, { bundle, fetchedAt: Date.now() });
    }
    return bundle;
  } catch {
    return null;
  }
}

export async function computeSharedSafetyNumber(
  myUid: string,
  peerPublicKeyJwk: string
): Promise<string> {
  const mine = await getOrCreateIdentityKeyPair(myUid);
  const sorted = [mine.publicKeyJwk, peerPublicKeyJwk].sort().join('|');
  const subtle = getSubtle();
  const digest = new Uint8Array(
    await subtle.digest('SHA-256', new TextEncoder().encode(sorted))
  );
  const groups: string[] = [];
  for (let i = 0; i < 8; i += 2) {
    const val = ((digest[i] << 8) | digest[i + 1]) % 10000;
    groups.push(String(val).padStart(4, '0'));
  }
  return groups.join('-');
}

async function deriveSharedAesKey(
  myPrivateKey: CryptoKey,
  peerPublicKeyJwk: string
): Promise<CryptoKey> {
  const subtle = getSubtle();
  const jwk = JSON.parse(peerPublicKeyJwk) as JsonWebKey;
  const peerPub = await subtle.importKey(
    'jwk',
    { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, ext: true },
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );

  const sharedBits = await subtle.deriveBits(
    { name: 'ECDH', public: peerPub },
    myPrivateKey,
    256
  );
  const hkdfKey = await subtle.importKey('raw', sharedBits, 'HKDF', false, ['deriveKey']);
  return subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: new TextEncoder().encode('vybe-connect-e2ee-salt-v1'),
      info: new TextEncoder().encode('vybe-e2ee-aes-gcm-v1'),
    },
    hkdfKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export interface EncryptedDmEnvelope {
  cipherText: string;
  e2eeVersion: string;
  e2eeSenderPubJwk: string;
  e2eeIv: string;
  e2eeMac: string;
}

export async function encryptDmTextWithPeerJwk(params: {
  myUid: string;
  peerPublicKeyJwk: string;
  plaintext: string;
}): Promise<EncryptedDmEnvelope> {
  const mine = await getOrCreateIdentityKeyPair(params.myUid);
  const aesKey = await deriveSharedAesKey(mine.ecdhPrivateKey, params.peerPublicKeyJwk);
  const iv = getRandomBytes(12);
  const subtle = getSubtle();
  const plainBytes = new TextEncoder().encode(params.plaintext);
  const cipherBuf = await subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: iv as Uint8Array<ArrayBuffer>,
    },
    aesKey,
    plainBytes
  );
  const cipherB64 = toBase64Url(cipherBuf);
  const ivB64 = toBase64Url(iv);
  const tagDigest = new Uint8Array(
    await subtle.digest('SHA-256', new TextEncoder().encode(`${ivB64}.${cipherB64}`))
  );
  return {
    cipherText: `${E2EE_PREFIX}${cipherB64}`,
    e2eeVersion: E2EE_VERSION,
    e2eeSenderPubJwk: mine.publicKeyJwk,
    e2eeIv: ivB64,
    e2eeMac: toBase64Url(tagDigest.slice(0, 16)),
  };
}

export async function decryptDmTextWithKey(params: {
  myUid: string;
  cipherText: string;
  isMe: boolean;
  e2eeSenderPubJwk?: string;
  e2eeIv?: string;
  peerPublicKeyJwk?: string;
}): Promise<{ text: string; decrypted: boolean; failed?: boolean }> {
  if (!params.cipherText.startsWith(E2EE_PREFIX)) {
    return { text: params.cipherText, decrypted: false };
  }
  try {
    const mine = await getOrCreateIdentityKeyPair(params.myUid);
    const otherPartyPubJwk = params.isMe
      ? params.peerPublicKeyJwk
      : params.e2eeSenderPubJwk || params.peerPublicKeyJwk;
    if (!otherPartyPubJwk || !params.e2eeIv) {
      return {
        text: '[Encrypted message — peer key unavailable on this device]',
        decrypted: false,
        failed: true,
      };
    }
    const aesKey = await deriveSharedAesKey(mine.ecdhPrivateKey, otherPartyPubJwk);
    const iv = fromBase64Url(params.e2eeIv);
    const cipherBytes = fromBase64Url(params.cipherText.slice(E2EE_PREFIX.length));
    const plainBuf = await getSubtle().decrypt(
      { name: 'AES-GCM', iv: iv as Uint8Array<ArrayBuffer> },
      aesKey,
      cipherBytes as Uint8Array<ArrayBuffer>
    );
    return {
      text: new TextDecoder().decode(plainBuf),
      decrypted: true,
    };
  } catch {
    return {
      text: '[Encrypted message — key changed or created on another device]',
      decrypted: false,
      failed: true,
    };
  }
}

export async function encryptDmBinaryAttachment(params: {
  myUid: string;
  peerPublicKeyJwk: string;
  fileOrBlob: File | Blob;
  fileName: string;
  mimeType: string;
}): Promise<{
  encryptedBlob: Blob;
  e2eeSenderPubJwk: string;
  e2eeIv: string;
}> {
  const mine = await getOrCreateIdentityKeyPair(params.myUid);
  const aesKey = await deriveSharedAesKey(mine.ecdhPrivateKey, params.peerPublicKeyJwk);
  const iv = getRandomBytes(12);
  const rawBytes = new Uint8Array(await params.fileOrBlob.arrayBuffer());
  const headerBytes = new TextEncoder().encode(
    JSON.stringify({
      fileName: params.fileName,
      mimeType: params.mimeType || params.fileOrBlob.type || 'application/octet-stream',
    })
  );
  const payload = new Uint8Array(4 + headerBytes.length + rawBytes.length);
  const view = new DataView(payload.buffer);
  view.setUint32(0, headerBytes.length, false);
  payload.set(headerBytes, 4);
  payload.set(rawBytes, 4 + headerBytes.length);

  const cipherBuf = await getSubtle().encrypt(
    { name: 'AES-GCM', iv: iv as Uint8Array<ArrayBuffer> },
    aesKey,
    payload
  );
  const cipherBytes = new Uint8Array(cipherBuf);
  const framed = new Uint8Array(4 + 12 + cipherBytes.length);
  framed.set(E2EE_BLOB_MAGIC, 0);
  framed.set(iv, 4);
  framed.set(cipherBytes, 16);

  return {
    encryptedBlob: new Blob([framed], { type: 'application/octet-stream' }),
    e2eeSenderPubJwk: mine.publicKeyJwk,
    e2eeIv: toBase64Url(iv),
  };
}

export async function decryptDmBinaryAttachment(params: {
  myUid: string;
  encryptedBytes: ArrayBuffer;
  isMe: boolean;
  e2eeSenderPubJwk?: string;
  peerPublicKeyJwk?: string;
}): Promise<{ bytes: Uint8Array; mimeType: string; fileName: string }> {
  const raw = new Uint8Array(params.encryptedBytes);
  const isFramed =
    raw.length > 20 &&
    raw[0] === E2EE_BLOB_MAGIC[0] &&
    raw[1] === E2EE_BLOB_MAGIC[1] &&
    raw[2] === E2EE_BLOB_MAGIC[2] &&
    raw[3] === E2EE_BLOB_MAGIC[3];
  if (!isFramed) {
    return { bytes: raw, mimeType: 'application/octet-stream', fileName: 'attachment' };
  }
  const mine = await getOrCreateIdentityKeyPair(params.myUid);
  const otherPartyPubJwk = params.isMe
    ? params.peerPublicKeyJwk
    : params.e2eeSenderPubJwk || params.peerPublicKeyJwk;
  if (!otherPartyPubJwk) {
    throw new Error('Peer E2EE public key unavailable to decrypt attachment.');
  }
  const iv = raw.slice(4, 16);
  const ciphertext = raw.slice(16);
  const aesKey = await deriveSharedAesKey(mine.ecdhPrivateKey, otherPartyPubJwk);
  const decryptedBuf = await getSubtle().decrypt(
    { name: 'AES-GCM', iv: iv as Uint8Array<ArrayBuffer> },
    aesKey,
    ciphertext as Uint8Array<ArrayBuffer>
  );
  const dec = new Uint8Array(decryptedBuf);
  const headerLen = new DataView(dec.buffer).getUint32(0, false);
  const headerJson = new TextDecoder().decode(dec.slice(4, 4 + headerLen));
  const meta = JSON.parse(headerJson) as { fileName?: string; mimeType?: string };
  return {
    bytes: dec.slice(4 + headerLen),
    mimeType: meta.mimeType || 'application/octet-stream',
    fileName: meta.fileName || 'attachment',
  };
}
