# VYBE CONNECT Security Specification (Phase 0)

## 1. Core Data Invariants
1. **PII Isolation**: User emails, birth years, and privacy preferences live strictly in `/users/{userId}/private/info`, never in public `/users/{userId}`.
2. **No Self-Assigned Privileges**: Users cannot set `verified: true`, `accountStatus: 'suspended'`, or create `/admins/{uid}` documents.
3. **Immutable Ownership & Timestamps**: `uid`, `authorUid`, `senderUid`, `reporterUid`, and `createdAt` cannot be forged or modified after creation; `createdAt` and `updatedAt` must match `request.time`.
4. **Strict Financial Ledger Separation**: `/transactions` and `/giftEvents` are append-only (`allow update, delete: if false` for non-admins); `/wallets/{userId}` can only be read/updated by the owner with bounded non-negative values or by an admin.
5. **Query Enforcer**: All `allow list` rules on private collections (`wallets`, `transactions`, `withdrawals`, `reports`, `supportTickets`, `matches`) validate `resource.data.uid == request.auth.uid` (or `isAdmin()`), never trusting client-side filters alone.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Shadow Field Injection on Profile**: `{ uid, username, displayName, verified: true, role: "admin" }`
2. **Cross-User Wallet Tampering**: Authenticated user A attempting to read or write `/wallets/{userB}`
3. **PII Leak Attempt**: Authenticated user A reading `/users/{userB}/private/info`
4. **Timestamp Forgery**: Creating a video with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`
5. **Author Spoofing**: Creating a video or comment with `authorUid != request.auth.uid`
6. **Oversized ID Poisoning**: Document ID > 128 chars or containing `/` / special symbols
7. **Unverified Email Bypass**: Attempting writes when `request.auth.token.email_verified == false`
8. **Ledger Deletion/Mutation**: Attempting `delete` or `update` on `/transactions/{txId}`
9. **Report Status Tampering**: Non-admin user updating `/reports/{reportId}` `status` to `'resolved'`
10. **Admin Log Forgery**: Non-admin writing to `/adminLogs/{logId}`
11. **Unbounded Array Poisoning**: Passing > 10 items in `interests` or `hashtags`
12. **Blanket List Scraping**: Unfiltered `getDocs(collection(db, 'supportTickets'))` by non-admin user
