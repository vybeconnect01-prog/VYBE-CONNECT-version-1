/**
 * Deterministic direct conversation utilities shared by client & backend.
 * Ensures sender and recipient always resolve and read the exact same
 * conversationId regardless of who opened the chat or any handle changes.
 */

export function normalizeHandleValue(rawHandle: string | null | undefined): string {
  const clean = String(rawHandle || '').trim();
  if (!clean) return '';
  return clean.startsWith('@') ? clean.toLowerCase() : `@${clean.toLowerCase()}`;
}

export function isGroupConversationId(threadId: string | null | undefined): boolean {
  return String(threadId || '').trim().startsWith('grp-');
}

/**
 * Distinguishes real Firebase Auth / account UIDs from handle or seed placeholders
 * such as "@briangathura", "creator-zuri", "profile_...", or "guest-preview".
 */
export function isLikelyFirebaseUid(value: string | null | undefined): boolean {
  const clean = String(value || '').trim();
  if (!clean) return false;
  if (clean.startsWith('@')) return false;
  if (clean.startsWith('creator-')) return false;
  if (clean.startsWith('profile_')) return false;
  if (clean.startsWith('dm-') || clean.startsWith('dm_')) return false;
  if (clean === 'guest-preview' || clean === 'official-vybeconnect01') return false;
  if (clean.includes(' ')) return false;
  return /^[a-zA-Z0-9_-]{6,128}$/.test(clean);
}

function sanitizeUidSegment(uid: string): string {
  return uid.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60);
}

/**
 * Builds a deterministic canonical 1:1 conversation ID for two user UIDs.
 * Sorted lexicographically so buildDirectConversationId(A, B) === buildDirectConversationId(B, A).
 * Guaranteed <= 128 chars and valid under Firestore document ID rules.
 */
export function buildDirectConversationId(uidA: string, uidB: string): string {
  const a = sanitizeUidSegment(uidA);
  const b = sanitizeUidSegment(uidB);
  if (!a || !b) {
    return `dm_${a || b || 'unknown'}`;
  }
  const [first, second] = a <= b ? [a, b] : [b, a];
  return `dm_${first}__${second}`.slice(0, 128);
}

/**
 * Extracts the peer's UID from a canonical `dm_<uid1>__<uid2>` conversation ID.
 */
export function extractPeerUidFromConversationId(
  conversationId: string | null | undefined,
  myUid: string | null | undefined
): string | undefined {
  const clean = String(conversationId || '').trim();
  if (!clean.startsWith('dm_') || !clean.includes('__')) return undefined;
  const body = clean.slice(3);
  const parts = body.split('__');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return undefined;
  const selfClean = myUid ? sanitizeUidSegment(myUid) : '';
  if (!selfClean) return undefined;
  if (parts[0] === selfClean) return parts[1];
  if (parts[1] === selfClean) return parts[0];
  return undefined;
}
