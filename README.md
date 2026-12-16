# VYBE CONNECT

**WATCH + MATCH + CHAT + CREATE + EARN** — Full-stack social video, live streaming, end-to-end encrypted direct messaging, creator monetization, and community platform built with React, Vite, Express, WebSockets, FFmpeg, Firebase (Auth, Cloud Firestore, Cloud Storage), and an embedded Node SQLite financial/media ledger.

## Phase 1 — Database & Storage Architecture Inventory

Vybe Connect uses a **hybrid architecture** pairing **Cloud Firestore + Firebase Auth + Firebase Storage** with a **server-side SQLite database & local disk media store (`.vybe-data/`)**:

| Data Domain | Authoritative System | Storage Location / Tables & Collections | Synchronization / Notes |
|---|---|---|---|
| **Authentication & Email Verification** | Firebase Authentication | Project `gen-lang-client-0003053036` | Google OAuth verifies immediately; email/password requires `email_verified == true` (`sendEmailVerification`) before Firestore sync unlocks. |
| **Verified User Profiles, Feeds, Communities, Matches, Live Rooms & Admin Config** | Cloud Firestore (`ai-studio-vybeconnect-0f1ebdcb-9084-441c-b173-e24a4d541e79`) | `users`, `users/{uid}/private`, `videos`, `videos/{id}/comments`, `communities`, `matches`, `liveStreams`, `reports`, `supportTickets`, `adminLogs`, `economyConfig`, `giftCatalog` | Real-time multi-device client sync governed by `firestore.rules` and `firebase-blueprint.json`. |
| **Payment Settlement, Ledger Integrity, KYC PII, 2FA/Passkeys, Calls & Creator Payouts** | Server SQLite (`VYBE_DB_PATH`, default `.vybe-data/vybe.sqlite`, 54 tables) | `payment_credits`, `payment_transactions`, `verified_paystack_refs`, `wallet_ledger`, `admin_audit_logs`, `user_accounts`, `biometric_profiles`, `wallets`, `wallet_transactions`, `gift_transactions`, `creator_earnings_ledger`, `platform_revenue_ledger`, `withdrawal_audit_logs`, `call_sessions`, `call_billing_events`, `platform_sounds` | HMAC-SHA256 hash-chained `wallet_ledger` & `admin_audit_logs`; AES-256-GCM encrypted KYC PII; server-authoritative PayPal/Paystack settlement. |
| **Dual-Synced Records** | SQLite (financial authority) / Firestore (real-time client sync) | `wallets`, `transactions` / `wallet_transactions`, `giftEvents` / `gift_transactions`, `withdrawals`, `users` / `user_accounts`, `videos` / `social_posts`, `messages` / `direct_messages` | Backend enforces atomic debits/credits, idempotency, and commission splits (`70%` creator / `30%` platform), then mirrors summaries for client UI sync. |
| **Server-Transcoded Video, Thumbnails, Private Media & Sound Library** | Local Filesystem (`.vybe-data/`) + SQLite `media_blobs` (`<= 16 MB`) | `.vybe-data/uploads/` (MP4 `+faststart`), `originals/`, `thumbs/`, `private-uploads/` (`VBM1` AES-256-GCM encrypted DM attachments), `sounds/`, `server-state.json` | Served via `/uploads` (HTTP 206 range streaming) and participant-ACL-protected `/api/media/private/:fileId` (`?st=` HMAC token). |
| **Direct Client Media Uploads (Optional Non-Private Assets)** | Firebase Cloud Storage (`gen-lang-client-0003053036.firebasestorage.app`) | `vybe-uploads/{folder}/{uid}/{fileName}`, `vybe-private/{uid}/**` | Enforced by `storage.rules` (`email_verified == true`, MIME allowlist, 100 MB video / 25 MB non-video bounds). |

> **Important:** Do **not** delete `.vybe-data/vybe.sqlite` or `.vybe-data/uploads/` without an external migration — SQLite holds authoritative payment idempotency records, encrypted KYC PII, passkey public keys, 2FA secrets, and HMAC-chained financial audit trails.

## Prerequisites

- **Node.js** `22.23+` (or Node `24.12+` to eliminate upstream `@firebase/*` `EBADENGINE` warnings)
- **`ffmpeg`** and **`ffprobe`** installed on `PATH` (or configured via `FFMPEG_PATH` / `FFPROBE_PATH`)
- Firebase project configured in `firebase-applet-config.json` with `firestore.rules` and `storage.rules` deployed

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and populate required secrets (`VYBE_ENCRYPTION_KEY`, `BIOMETRIC_PROOF_SECRET`, `PAYPAL_*`, `PAYSTACK_*`, `GEMINI_API_KEY`, etc.). Never commit `.env` or `.vybe-data/`.
3. Start development server (Express + Vite middleware + WebSocket `/ws` on `process.env.PORT || 3000`):
   ```bash
   npm run dev
   ```
4. Build and run production server locally:
   ```bash
   npm run build
   NODE_ENV=production PORT=3000 npm start
   ```

## GoDaddy Ubuntu VPS Production Deployment

1. **Install System Dependencies (Ubuntu 22.04 / 24.04 LTS):**
   ```bash
   sudo apt update && sudo apt install -y ffmpeg nginx certbot python3-certbot-nginx curl
   # Install Node.js 22.23+ (NodeSource)
   curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
   sudo apt install -y nodejs
   node -v && npm -v && ffmpeg -version && ffprobe -version
   ```
2. **Deploy Code & Build Production Bundle:**
   ```bash
   sudo mkdir -p /var/www/vybe-connect && sudo chown -R $USER:$USER /var/www/vybe-connect
   cd /var/www/vybe-connect
   # First install all deps to build Vite frontend bundle, then prune devDependencies for runtime:
   npm ci
   npm run build
   npm prune --omit=dev
   ```
   *(Or if `dist/` is built in CI, run `npm ci --omit=dev` directly on the VPS — `tsx` is in `dependencies`, so `npm start` works with `--omit=dev`.)*
3. **Configure Production `.env` & Persistent Storage:**
   - Copy `.env.example` to `/var/www/vybe-connect/.env` (`chmod 600 .env`) and set strong generated secrets (`VYBE_ENCRYPTION_KEY`, `VYBE_BACKUP_KEY`, `BIOMETRIC_PROOF_SECRET`), live `PAYPAL_*` / `PAYSTACK_*` credentials, `APP_URL=https://yourdomain.com`, `PORT=3000`, `FFMPEG_PATH=/usr/bin/ffmpeg`, `FFPROBE_PATH=/usr/bin/ffprobe`, and optional `VYBE_DB_PATH=/var/www/vybe-connect/.vybe-data/vybe.sqlite`.
   - Ensure persistent permissions on `/var/www/vybe-connect/.vybe-data/` (never mount ephemeral tmpfs over `.vybe-data/`).
4. **Configure `systemd` Service & Nginx Reverse Proxy (HTTPS + WebSockets `/ws`):**
   - Install `deploy/vybe-connect.service` to `/etc/systemd/system/vybe-connect.service`, `systemctl enable --now vybe-connect`.
   - Replace `yourdomain.com` in `deploy/nginx-vybe-connect.conf`, copy to `/etc/nginx/sites-available/vybe-connect`, symlink to `sites-enabled/`, run `sudo nginx -t && sudo systemctl reload nginx`, then run `sudo certbot --nginx -d yourdomain.com -d www.yourdomain.com`.
5. **Deploy Firebase Security Rules:**
   - Manually deploy `firestore.rules` and `storage.rules` via Firebase CLI (`firebase deploy --only firestore:rules,storage`) against project `gen-lang-client-0003053036`.
6. **Automated Backups & Recovery:**
   - Schedule `deploy/backup-vybe-data.sh` via root/vybe cron (e.g., `0 3 * * * /var/www/vybe-connect/deploy/backup-vybe-data.sh`). It runs an online WAL-safe SQLite snapshot (`VACUUM INTO`) alongside `.vybe-data/uploads`, `private-uploads`, `sounds`, and `server-state.json` into 14-day rotated archives under `/var/backups/vybe-connect/`.

## Verification & Checks

- Production Build: `npm run build`
- TypeScript Check: `npm run lint` (`tsc --noEmit`)
- Security & Integrity Suite: `npx tsx tests/security.test.ts`
- Firestore Rules Lint: `npx eslint firestore.rules`
- Runtime Dependency Audit: `npm audit --omit=dev`
