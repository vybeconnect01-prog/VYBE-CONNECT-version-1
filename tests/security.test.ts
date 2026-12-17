import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vybe-security-test-'));
process.env.NODE_ENV = 'test';
process.env.VYBE_DB_PATH = path.join(tmpDir, 'vybe-test.sqlite');
process.env.VYBE_ENCRYPTION_KEY = 'vybe-test-master-key-do-not-use-in-prod-2026!';
process.env.VYBE_BACKUP_KEY = 'vybe-test-backup-key-do-not-use-in-prod-2026!';

async function runTests() {
  const {
    encryptField,
    decryptField,
    isEncryptedField,
    encryptMediaBuffer,
    decryptMediaBuffer,
    createEncryptedBackupEnvelope,
    decryptBackupEnvelope,
    generateTotpCode,
    verifyTotpCode,
    verifyWebAuthnAssertionSignature,
  } = await import('../server/crypto');

  const { getSqlDb, resetSqlDbForTest } = await import('../server/sqlDb');
  const {
    upsertServerUserAccount,
    submitCreatorKycVerification,
    getUserAccountByUid,
    listMaskedAdminUsers,
    recordWalletLedgerEntry,
    appendAdminAuditLog,
    verifyLedgerAndAuditIntegrity,
    setupUserTotp2fa,
    enableUserTotp2fa,
    verifyUserTotpOrRecovery,
    disableUserTotp2fa,
    isSecurityAccountLocked,
    recordSecurityVerifyFailure,
    clearSecurityVerifyFailures,
    upsertUserE2eeKeyBundle,
    getUserE2eePublicKeyBundle,
    registerPrivateMediaFile,
    getPrivateMediaFile,
    canUserAccessPrivateMedia,
    createServerDirectMessage,
    exportUserPrivacySnapshot,
    deleteAndAnonymizeUserAccount,
  } = await import('../server/store');

  const {
    getOrCreateIdentityKeyPair,
    encryptDmTextWithPeerJwk,
    decryptDmTextWithKey,
    encryptDmBinaryAttachment,
    decryptDmBinaryAttachment,
    computeSharedSafetyNumber,
  } = await import('../src/lib/e2ee');

  resetSqlDbForTest();
  let passed = 0;
  async function test(name: string, fn: () => void | Promise<void>) {
    await fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  }

  try {
    await test('1. AES-256-GCM field & media encryption roundtrip + tamper rejection', () => {
      const secret = '+254712345678';
      const enc = encryptField(secret);
      assert.ok(isEncryptedField(enc), 'Encrypted field must have vbe1: prefix');
      assert.ok(!enc.includes('712345678'), 'Ciphertext must not expose plaintext');
      assert.equal(decryptField(enc), secret);

      // Tampering with ciphertext tag/payload must throw
      const parts = enc.split(':');
      const tampered = `${parts[0]}:${parts[1]}:${parts[2]}:AAAA`;
      assert.throws(() => decryptField(tampered));

      const rawMedia = Buffer.from('PRIVATE_VOICE_NOTE_BINARY_BYTES', 'utf8');
      const encMedia = encryptMediaBuffer(rawMedia);
      assert.equal(encMedia.subarray(0, 4).toString('ascii'), 'VBM1');
      assert.ok(!encMedia.includes(rawMedia), 'Encrypted file must conceal raw bytes');
      assert.deepEqual(decryptMediaBuffer(encMedia), rawMedia);
    });

    await test('2. KYC PII encrypted at rest in SQLite & masked in admin directory', () => {
      upsertServerUserAccount({
        uid: 'uid_kyc_1',
        handle: '@kyc_creator',
        displayName: 'Amina Wanjiku',
        email: 'amina.creator@example.com',
      });
      const res = submitCreatorKycVerification({
        uid: 'uid_kyc_1',
        handle: '@kyc_creator',
        legalName: 'Amina Wanjiku Kamau',
        idNumber: 'ID99887766',
        phone: '+254700112233',
        country: 'Kenya',
        ageVerifiedConfirmed: true,
      });
      assert.equal(res.ok, true);

      const rawRow = getSqlDb()
        .prepare('SELECT kyc_legal_name, kyc_id_last4, kyc_phone FROM user_accounts WHERE uid = ?')
        .get('uid_kyc_1') as Record<string, string>;
      assert.ok(isEncryptedField(rawRow.kyc_legal_name));
      assert.ok(isEncryptedField(rawRow.kyc_phone));
      assert.ok(!rawRow.kyc_legal_name.includes('Kamau'));
      assert.ok(!rawRow.kyc_phone.includes('112233'));

      const loaded = getUserAccountByUid('uid_kyc_1');
      assert.equal(loaded?.kycLegalName, 'Amina Wanjiku Kamau');
      assert.equal(loaded?.kycPhone, '+254700112233');

      const masked = listMaskedAdminUsers().find((u) => u.uid === 'uid_kyc_1');
      assert.ok(masked);
      assert.equal(masked?.email, 'am***@example.com');
      assert.ok(masked?.kycPhone.endsWith('2233') && masked.kycPhone.includes('****'));
    });

    await test('3. Encrypted backup envelope roundtrip + tamper detection', () => {
      const dbBytes = fs.readFileSync(process.env.VYBE_DB_PATH!);
      const envelope = createEncryptedBackupEnvelope(dbBytes);
      assert.equal(envelope.format, 'vybe_backup_v1');
      const restored = decryptBackupEnvelope(envelope);
      assert.deepEqual(restored, dbBytes);

      const forged = { ...envelope, ciphertext: `${envelope.ciphertext}A` };
      assert.throws(() => decryptBackupEnvelope(forged));
    });

    await test('4. HMAC-SHA256 hash-chained wallet_ledger & admin_audit_logs + tamper detection', () => {
      recordWalletLedgerEntry({
        uid: 'uid_kyc_1',
        walletBucket: 'purchased_vc',
        entryType: 'coin_purchase',
        deltaAmount: 500,
        balanceAfter: 500,
        reference: 'REF_CHAIN_1',
        idempotencyKey: 'idem_chain_1',
      });
      recordWalletLedgerEntry({
        uid: 'uid_kyc_1',
        walletBucket: 'purchased_vc',
        entryType: 'gift_sent',
        deltaAmount: -100,
        balanceAfter: 400,
        reference: 'REF_CHAIN_2',
        idempotencyKey: 'idem_chain_2',
      });
      appendAdminAuditLog({
        actorUid: 'admin_1',
        actorHandle: '@admin',
        action: 'verify_payout',
        targetType: 'withdrawal',
        targetId: 'wd_1',
      });

      const validCheck = verifyLedgerAndAuditIntegrity();
      assert.equal(validCheck.walletLedgerValid, true);
      assert.equal(validCheck.adminAuditValid, true);

      // Tamper with wallet_ledger balance directly in SQLite and verify chain breaks
      getSqlDb()
        .prepare("UPDATE wallet_ledger SET balance_after = 999999 WHERE reference = 'REF_CHAIN_2'")
        .run();
      const tamperedCheck = verifyLedgerAndAuditIntegrity();
      assert.equal(tamperedCheck.walletLedgerValid, false);
      assert.equal(tamperedCheck.adminAuditValid, true);
    });

    await test('5. WebAuthn ES256 SPKI signature verification + RP ID & forged sig rejection', () => {
      const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', {
        namedCurve: 'P-256',
      });
      const spkiB64 = (publicKey.export({ type: 'spki', format: 'der' }) as Buffer).toString('base64');
      const rpId = 'vybe.local';
      const rpHash = crypto.createHash('sha256').update(rpId, 'utf8').digest();
      const flagsAndCounter = Buffer.from([0x01, 0x00, 0x00, 0x00, 0x01]);
      const authData = Buffer.concat([rpHash, flagsAndCounter]);
      const clientDataRaw = Buffer.from(JSON.stringify({ type: 'webauthn.get', challenge: 'abc' }));
      const clientDataHash = crypto.createHash('sha256').update(clientDataRaw).digest();

      const signer = crypto.createSign('SHA256');
      signer.update(Buffer.concat([authData, clientDataHash]));
      signer.end();
      const sig = signer.sign(privateKey);

      const okRes = verifyWebAuthnAssertionSignature({
        publicKeySpkiB64: spkiB64,
        authenticatorDataB64u: authData.toString('base64url'),
        clientDataJsonB64u: clientDataRaw.toString('base64url'),
        signatureB64u: sig.toString('base64url'),
        expectedRpId: rpId,
      });
      assert.equal(okRes.ok, true);

      const wrongRp = verifyWebAuthnAssertionSignature({
        publicKeySpkiB64: spkiB64,
        authenticatorDataB64u: authData.toString('base64url'),
        clientDataJsonB64u: clientDataRaw.toString('base64url'),
        signatureB64u: sig.toString('base64url'),
        expectedRpId: 'evil.example.com',
      });
      assert.equal(wrongRp.ok, false);

      const forgedSig = Buffer.from(sig);
      forgedSig[0] ^= 0xff;
      const forgedRes = verifyWebAuthnAssertionSignature({
        publicKeySpkiB64: spkiB64,
        authenticatorDataB64u: authData.toString('base64url'),
        clientDataJsonB64u: clientDataRaw.toString('base64url'),
        signatureB64u: forgedSig.toString('base64url'),
        expectedRpId: rpId,
      });
      assert.equal(forgedRes.ok, false);
    });

    await test('6. RFC 6238 TOTP 2FA, one-time recovery code burn & brute-force lockout', () => {
      const uid = 'uid_2fa_user';
      const setup = setupUserTotp2fa(uid);
      assert.equal(setup.recoveryCodes.length, 8);

      const validCode = generateTotpCode(setup.secret);
      assert.equal(verifyTotpCode(setup.secret, '000000'), false);
      const enabled = enableUserTotp2fa(uid, validCode);
      assert.equal(enabled.ok, true);

      // Recovery code works once and is burned immediately
      const rc = setup.recoveryCodes[0];
      assert.equal(verifyUserTotpOrRecovery(uid, rc), true);
      assert.equal(verifyUserTotpOrRecovery(uid, rc), false);

      // Brute-force lockout after 5 failures
      for (let i = 0; i < 5; i += 1) {
        recordSecurityVerifyFailure(uid);
      }
      const lockState = isSecurityAccountLocked(uid);
      assert.equal(lockState.locked, true);
      clearSecurityVerifyFailures(uid);
      assert.equal(isSecurityAccountLocked(uid).locked, false);

      const afterDisable = disableUserTotp2fa(uid);
      assert.equal(afterDisable.totpEnabled, false);
    });

    await test('7. Client Web Crypto E2EE (ECDH P-256 + HKDF + AES-GCM) text & VBE1 binary', async () => {
      const aliceUid = 'uid_e2ee_alice';
      const bobUid = 'uid_e2ee_bob';
      const eveUid = 'uid_e2ee_eve';
      const aliceKeys = await getOrCreateIdentityKeyPair(aliceUid);
      const bobKeys = await getOrCreateIdentityKeyPair(bobUid);
      await getOrCreateIdentityKeyPair(eveUid);

      upsertUserE2eeKeyBundle({
        uid: aliceUid,
        handle: '@alice_e2ee',
        publicKeyJwk: aliceKeys.publicKeyJwk,
        fingerprint: aliceKeys.fingerprint,
      });
      upsertUserE2eeKeyBundle({
        uid: bobUid,
        handle: '@bob_e2ee',
        publicKeyJwk: bobKeys.publicKeyJwk,
        fingerprint: bobKeys.fingerprint,
      });
      const fetchedBob = getUserE2eePublicKeyBundle({ handle: '@bob_e2ee' });
      assert.equal(fetchedBob?.publicKeyJwk, bobKeys.publicKeyJwk);

      const safetyA = await computeSharedSafetyNumber(aliceUid, bobKeys.publicKeyJwk);
      const safetyB = await computeSharedSafetyNumber(bobUid, aliceKeys.publicKeyJwk);
      assert.equal(safetyA, safetyB);

      const secretMessage = 'Meet at Westlands studio at 7pm — confidential!';
      const env = await encryptDmTextWithPeerJwk({
        myUid: aliceUid,
        peerPublicKeyJwk: bobKeys.publicKeyJwk,
        plaintext: secretMessage,
      });
      assert.ok(env.cipherText.startsWith('vybe:e2ee:v1:'));
      assert.ok(!env.cipherText.includes('Westlands'));

      const decBob = await decryptDmTextWithKey({
        myUid: bobUid,
        cipherText: env.cipherText,
        isMe: false,
        e2eeSenderPubJwk: env.e2eeSenderPubJwk,
        e2eeIv: env.e2eeIv,
      });
      assert.equal(decBob.decrypted, true);
      assert.equal(decBob.text, secretMessage);

      // Sender can also decrypt sent message using peer's JWK
      const decAlice = await decryptDmTextWithKey({
        myUid: aliceUid,
        cipherText: env.cipherText,
        isMe: true,
        e2eeSenderPubJwk: env.e2eeSenderPubJwk,
        e2eeIv: env.e2eeIv,
        peerPublicKeyJwk: bobKeys.publicKeyJwk,
      });
      assert.equal(decAlice.text, secretMessage);

      // Unauthorized third party cannot decrypt
      const decEve = await decryptDmTextWithKey({
        myUid: eveUid,
        cipherText: env.cipherText,
        isMe: false,
        e2eeSenderPubJwk: env.e2eeSenderPubJwk,
        e2eeIv: env.e2eeIv,
      });
      assert.equal(decEve.decrypted, false);
      assert.equal(decEve.failed, true);

      // Binary attachment & voice-note E2EE roundtrip
      const rawBytes = new TextEncoder().encode('VOICE_PCM_FRAMES_12345');
      const rawBlob = new Blob([rawBytes], { type: 'audio/webm' });
      const encAtt = await encryptDmBinaryAttachment({
        myUid: aliceUid,
        peerPublicKeyJwk: bobKeys.publicKeyJwk,
        fileOrBlob: rawBlob,
        fileName: 'voice-note.webm',
        mimeType: 'audio/webm',
      });
      const decAtt = await decryptDmBinaryAttachment({
        myUid: bobUid,
        encryptedBytes: await encAtt.encryptedBlob.arrayBuffer(),
        isMe: false,
        e2eeSenderPubJwk: encAtt.e2eeSenderPubJwk,
      });
      assert.equal(decAtt.fileName, 'voice-note.webm');
      assert.equal(decAtt.mimeType, 'audio/webm');
      assert.deepEqual(decAtt.bytes, rawBytes);
    });

    await test('8. Private media ACL isolation + GDPR privacy export & account deletion', () => {
      registerPrivateMediaFile({
        fileId: 'priv_1',
        ownerUid: 'uid_e2ee_alice',
        ownerHandle: '@alice_e2ee',
        threadId: 'dm-alice-bob',
        recipientHandle: '@bob_e2ee',
        storageFilename: 'priv_1.enc',
        originalName: 'voice.webm',
        mimeType: 'application/octet-stream',
        sizeBytes: 128,
        e2eeEncrypted: true,
      });
      const rec = getPrivateMediaFile('priv_1');
      assert.ok(rec);
      assert.equal(canUserAccessPrivateMedia(rec!, 'uid_e2ee_alice', '@alice_e2ee'), true);
      assert.equal(canUserAccessPrivateMedia(rec!, 'uid_e2ee_bob', '@bob_e2ee'), true);
      assert.equal(canUserAccessPrivateMedia(rec!, 'uid_e2ee_eve', '@eve'), false);

      createServerDirectMessage({
        threadId: 'dm-alice-bob',
        senderUid: 'uid_e2ee_alice',
        senderHandle: '@alice_e2ee',
        recipientHandle: '@bob_e2ee',
        text: 'vybe:e2ee:v1:opaque',
        messageType: 'text',
      });

      const snap = exportUserPrivacySnapshot('uid_kyc_1');
      assert.equal(snap.account?.kycLegalName, 'Amina Wanjiku Kamau');

      const del = deleteAndAnonymizeUserAccount('uid_kyc_1');
      assert.equal(del.deleted, true);
      assert.ok(del.anonymizedHandle.startsWith('@deleted_'));
      const after = getUserAccountByUid('uid_kyc_1');
      assert.equal(after?.kycLegalName, '');
      assert.equal(after?.email, '');
      assert.equal(after?.displayName, 'Deleted Account');
    });

    await test('9. V3 Virtual Gifts ($1-$500 bounds, 6 categories, 7 tiers, 70/30 split & idempotency)', async () => {
      const {
        DEFAULT_ECONOMY_CONFIG,
        GIFT_CATEGORIES,
        GIFT_VALUE_TIERS,
        GIFT_BUNDLE_PRESETS,
        INITIAL_GIFT_CATALOGUE,
        calculateGiftCommission,
      } = await import('../src/data/giftCatalogue');
      const {
        getResolvedGiftCatalogue,
        listGiftCategories,
        ensureServerWallet,
        sendAuthoritativeGift,
      } = await import('../server/store');

      assert.equal(GIFT_CATEGORIES.length, 6);
      assert.equal(GIFT_VALUE_TIERS.length, 7);
      assert.ok(GIFT_BUNDLE_PRESETS.length >= 5);

      const serverCats = listGiftCategories();
      assert.equal(serverCats.length, 6);
      for (const c of serverCats) {
        assert.ok(GIFT_CATEGORIES.includes(c.name), `Unexpected category ${c.name}`);
      }

      const resolved = getResolvedGiftCatalogue();
      assert.equal(resolved.length, INITIAL_GIFT_CATALOGUE.length);
      const validTiers = new Set(GIFT_VALUE_TIERS.map((t) => t.tier));
      for (const gift of resolved) {
        assert.ok(gift.costVc >= 100 && gift.costVc <= 50000, `${gift.id} out of $1-$500 bounds: ${gift.costVc}`);
        assert.ok(gift.usdValue >= 1 && gift.usdValue <= 500, `${gift.id} usdValue out of bounds: ${gift.usdValue}`);
        assert.ok(GIFT_CATEGORIES.includes(gift.category), `${gift.id} invalid category: ${gift.category}`);
        assert.ok(validTiers.has(gift.rarity), `${gift.id} invalid tier: ${gift.rarity}`);
      }

      const split = calculateGiftCommission({
        unitCostVc: 1000,
        quantity: 2,
        fundingSource: 'purchased',
        config: DEFAULT_ECONOMY_CONFIG,
      });
      assert.equal(split.totalVc, 2000);
      assert.equal(split.usdValue, 20);
      assert.equal(split.creatorShareKes, Math.round(2000 * 1.3 * 0.7));
      assert.equal(split.platformShareKes, Math.round(2000 * 1.3 * 0.3));

      // Seed sender wallet and verify authoritative idempotency + chat context
      upsertServerUserAccount({
        uid: 'uid_gift_sender',
        handle: '@gift_sender',
        displayName: 'Gift Sender',
        email: 'sender@example.com',
      });
      upsertServerUserAccount({
        uid: 'uid_gift_creator',
        handle: '@gift_creator',
        displayName: 'Gift Creator',
        email: 'creator@example.com',
      });
      ensureServerWallet('uid_gift_sender', '@gift_sender');
      ensureServerWallet('uid_gift_creator', '@gift_creator');
      getSqlDb().prepare('UPDATE wallets SET purchased_coins = 5000 WHERE uid = ?').run('uid_gift_sender');

      const first = sendAuthoritativeGift({
        clientRequestId: 'req_v3_idem_1',
        senderUid: 'uid_gift_sender',
        senderHandle: '@gift_sender',
        recipientUid: 'uid_gift_creator',
        recipientHandle: '@gift_creator',
        giftId: 'lov_velvet_rose',
        quantity: 5,
        fundingSource: 'purchased',
        contextType: 'chat',
        contextId: 'dm-giftcreator',
      });
      assert.equal(first.ok, true);
      if (first.ok) {
        assert.equal(first.duplicate, false);
        assert.equal(first.giftEvent.costVc, 500);
        assert.equal(first.giftEvent.contextType, 'chat');
        assert.equal(first.senderWallet.purchasedCoins, 4500);
      }

      const dup = sendAuthoritativeGift({
        clientRequestId: 'req_v3_idem_1',
        senderUid: 'uid_gift_sender',
        senderHandle: '@gift_sender',
        recipientUid: 'uid_gift_creator',
        recipientHandle: '@gift_creator',
        giftId: 'lov_velvet_rose',
        quantity: 5,
        fundingSource: 'purchased',
        contextType: 'chat',
        contextId: 'dm-giftcreator',
      });
      assert.equal(dup.ok, true);
      if (dup.ok) {
        assert.equal(dup.duplicate, true);
        assert.equal(dup.senderWallet.purchasedCoins, 4500);
      }
    });

    await test('10. Official Vybe Connect 01 unique-ID verification, anti-spoofing & admin controls', async () => {
      const {
        ensureOfficialVybeAccountSeeded,
        checkServerHandleAvailability,
        searchPublicVybeUsers,
        setUserVerifiedByAdmin,
        getOfficialVybeAccountUid,
        getPublicVerificationRegistry,
      } = await import('../server/store');
      const { OFFICIAL_VYBE_UID, OFFICIAL_VYBE_HANDLE, OFFICIAL_VYBE_NAME } = await import(
        '../src/utils/verification'
      );

      ensureOfficialVybeAccountSeeded();
      const initialOfficialUid = getOfficialVybeAccountUid();
      const initialOfficial = getUserAccountByUid(initialOfficialUid);
      assert.ok(initialOfficial, 'Initial official account must exist');
      assert.equal(initialOfficial?.handle.toLowerCase(), OFFICIAL_VYBE_HANDLE);
      assert.equal(initialOfficial?.verified, true);
      assert.equal(initialOfficial?.isOfficialAccount, true);

      // Verify clean-database seeding of the canonical official account placeholder
      getSqlDb().prepare('DELETE FROM user_accounts').run();
      getSqlDb().prepare("DELETE FROM platform_settings WHERE key = 'official_vybe_account_uid'").run();
      ensureOfficialVybeAccountSeeded();
      const seededOfficial = getUserAccountByUid(OFFICIAL_VYBE_UID);
      assert.ok(seededOfficial, 'Canonical official account must be seeded on clean DB');
      assert.equal(seededOfficial?.displayName, OFFICIAL_VYBE_NAME);
      assert.equal(seededOfficial?.handle, OFFICIAL_VYBE_HANDLE);
      assert.equal(seededOfficial?.verified, true);
      assert.equal(seededOfficial?.isOfficialAccount, true);

      // Impersonator cannot reserve @vybeconnect01 or @vybeconnect
      assert.equal(checkServerHandleAvailability('uid_spoof_1', '@vybeconnect01').available, false);
      assert.equal(checkServerHandleAvailability('uid_spoof_1', 'VybeConnect01').available, false);
      assert.equal(checkServerHandleAvailability('uid_spoof_1', '@vybeconnect').available, false);

      // Impersonator copying displayName, handle, unverified official email & injected verified field stays unverified
      const spoofed = upsertServerUserAccount({
        uid: 'uid_spoof_1',
        handle: '@vybeconnect01',
        displayName: 'Vybe Connect 01',
        email: 'vybeconnect01@gmail.com',
        ...({ verified: true } as Record<string, unknown>),
      });
      assert.notEqual(spoofed.handle.toLowerCase(), '@vybeconnect01');
      assert.equal(spoofed.verified, false);
      assert.equal(spoofed.isOfficialAccount, false);

      // High follower count must NOT auto-verify regular accounts in public search
      getSqlDb()
        .prepare('UPDATE user_accounts SET followers_count = 5000 WHERE uid = ?')
        .run('uid_spoof_1');
      const searchRes = searchPublicVybeUsers({ query: 'Vybe Connect 01', limit: 20 });
      const spoofResult = searchRes.find((u) => u.uid === 'uid_spoof_1');
      const officialResult = searchRes.find((u) => u.uid === OFFICIAL_VYBE_UID);
      assert.ok(officialResult && officialResult.verified === true && officialResult.isOfficialAccount === true);
      assert.ok(spoofResult && spoofResult.verified === false && spoofResult.isOfficialAccount === false);

      // Admin cannot revoke the official Vybe Connect 01 badge
      const revokeOfficial = setUserVerifiedByAdmin(OFFICIAL_VYBE_UID, false);
      assert.equal(revokeOfficial.ok, false);

      // Admin can explicitly grant and revoke verification for a regular account by UID
      const granted = setUserVerifiedByAdmin('uid_spoof_1', true);
      assert.equal(granted.ok, true);
      if (granted.ok) assert.equal(granted.user.verified, true);
      assert.equal(getUserAccountByUid('uid_spoof_1')?.verified, true);
      assert.ok(getPublicVerificationRegistry().verifiedUids.includes('uid_spoof_1'));

      const revoked = setUserVerifiedByAdmin('uid_spoof_1', false);
      assert.equal(revoked.ok, true);
      if (revoked.ok) assert.equal(revoked.user.verified, false);
      assert.equal(getUserAccountByUid('uid_spoof_1')?.verified, false);

      // Verified official Firebase sign-in binds the unique UID without creating duplicate @vybeconnect01 rows
      const realOfficial = upsertServerUserAccount({
        uid: 'firebase_real_official_uid_999',
        handle: '@vybeconnect01',
        displayName: 'Vybe Connect 01',
        email: 'vybeconnect01@gmail.com',
        isOfficialVerifiedEmail: true,
      });
      assert.equal(realOfficial.verified, true);
      assert.equal(realOfficial.isOfficialAccount, true);
      assert.equal(realOfficial.handle, '@vybeconnect01');
      assert.equal(getOfficialVybeAccountUid(), 'firebase_real_official_uid_999');

      const afterBindSearch = searchPublicVybeUsers({ query: 'vybeconnect01', limit: 20 });
      const officialHandles = afterBindSearch.filter(
        (u) => u.handle.toLowerCase() === '@vybeconnect01'
      );
      assert.equal(officialHandles.length, 1);
      assert.equal(officialHandles[0].uid, 'firebase_real_official_uid_999');
      assert.equal(officialHandles[0].verified, true);
    });

    await test('11. Creator withdrawal bounds, KYC gate, atomic reserve, idempotency & settlement guard', async () => {
      const {
        createCreatorWithdrawalRequest,
        ensureServerWallet,
        setUserVerifiedByAdmin,
        getCreatorEarningsDashboardData,
        transitionWithdrawalStatus,
        adminReviewCreatorKyc,
      } = await import('../server/store');

      // Reset wallet_ledger rows deliberately tampered with in Test 4 so hash-chain integrity checks Test 11 cleanly
      getSqlDb().prepare('DELETE FROM wallet_ledger').run();

      const creatorUid = 'uid_wd_sandbox_1';
      upsertServerUserAccount({
        uid: creatorUid,
        handle: '@wd_sandbox_creator',
        displayName: 'Sandbox Creator',
        email: 'sandbox.creator@example.com',
        ageVerified: true,
      });
      // Give the account a profile verified badge WITHOUT KYC approval — must still be blocked
      setUserVerifiedByAdmin(creatorUid, true);

      ensureServerWallet(creatorUid, '@wd_sandbox_creator');
      getSqlDb()
        .prepare(
          `UPDATE wallets
           SET purchased_coins = 50000, bonus_coins = 10000, total_earnings_kes = 25000, available_earnings_kes = 25000, pending_earnings_kes = 0, withdrawn_kes = 0
           WHERE uid = ?`
        )
        .run(creatorUid);

      const noKyc = createCreatorWithdrawalRequest({
        uid: creatorUid,
        handle: '@wd_sandbox_creator',
        amountKes: 1000,
        channel: 'mpesa',
        destination: '254712345678',
        clientRequestId: 'wd_test_nokyc',
        ageVerifiedConfirmed: true,
      });
      assert.equal(noKyc.ok, false);
      assert.equal(noKyc.statusCode, 403);

      // Submit & approve Creator KYC
      submitCreatorKycVerification({
        uid: creatorUid,
        legalName: 'Sandbox Creator Legal',
        idNumber: '12345678',
        phone: '254712345678',
        country: 'Kenya',
        ageVerifiedConfirmed: true,
      });
      adminReviewCreatorKyc({
        uid: creatorUid,
        status: 'verified',
      });

      // Below KES 500 minimum rejected
      const tooLow = createCreatorWithdrawalRequest({
        uid: creatorUid,
        handle: '@wd_sandbox_creator',
        amountKes: 499,
        channel: 'mpesa',
        destination: '254712345678',
        clientRequestId: 'wd_test_low',
        ageVerifiedConfirmed: true,
      });
      assert.equal(tooLow.ok, false);
      assert.equal(tooLow.statusCode, 400);

      // Above KES 500,000 maximum rejected
      const tooHigh = createCreatorWithdrawalRequest({
        uid: creatorUid,
        handle: '@wd_sandbox_creator',
        amountKes: 500001,
        channel: 'bank',
        destination: '0110099887766',
        clientRequestId: 'wd_test_high',
        ageVerifiedConfirmed: true,
      });
      assert.equal(tooHigh.ok, false);
      assert.equal(tooHigh.statusCode, 400);

      // Exceeds available Creator Cash Earnings (cannot tap Purchased VC / Bonus VC)
      const overAvail = createCreatorWithdrawalRequest({
        uid: creatorUid,
        handle: '@wd_sandbox_creator',
        amountKes: 30000,
        channel: 'mpesa',
        destination: '254712345678',
        clientRequestId: 'wd_test_over',
        ageVerifiedConfirmed: true,
      });
      assert.equal(overAvail.ok, false);
      assert.equal(overAvail.statusCode, 400);

      // Valid KES 1,000 withdrawal atomically reserves funds & starts as pending
      const created = createCreatorWithdrawalRequest({
        uid: creatorUid,
        handle: '@wd_sandbox_creator',
        amountKes: 1000,
        channel: 'mpesa',
        destination: '254712345678',
        clientRequestId: 'wd_test_valid_1',
        ageVerifiedConfirmed: true,
      });
      assert.equal(created.ok, true);
      assert.equal(created.duplicate, false);
      assert.ok(created.receipt?.reference.startsWith('VYBWD_'));
      assert.equal(created.receipt?.status, 'pending');
      assert.equal(created.receipt?.feeKes, 25);
      assert.equal(created.receipt?.netAmountKes, 975);
      assert.equal(created.wallet?.availableEarningsKes, 24000);
      assert.equal(created.wallet?.pendingEarningsKes, 1000);
      assert.equal(created.wallet?.withdrawnKes, 0);
      assert.equal(created.wallet?.purchasedCoins, 50000);
      assert.equal(created.wallet?.bonusCoins, 10000);

      // Same clientRequestId returns existing receipt without double-deducting
      const idempotentRetry = createCreatorWithdrawalRequest({
        uid: creatorUid,
        handle: '@wd_sandbox_creator',
        amountKes: 1000,
        channel: 'mpesa',
        destination: '254712345678',
        clientRequestId: 'wd_test_valid_1',
        ageVerifiedConfirmed: true,
      });
      assert.equal(idempotentRetry.ok, true);
      assert.equal(idempotentRetry.duplicate, true);
      assert.equal(idempotentRetry.receipt?.reference, created.receipt?.reference);
      assert.equal(idempotentRetry.wallet?.availableEarningsKes, 24000);

      // Burst duplicate with different clientRequestId within 60s is blocked (409)
      const burstDup = createCreatorWithdrawalRequest({
        uid: creatorUid,
        handle: '@wd_sandbox_creator',
        amountKes: 1000,
        channel: 'mpesa',
        destination: '254712345678',
        clientRequestId: 'wd_test_burst_dup',
        ageVerifiedConfirmed: true,
      });
      assert.equal(burstDup.ok, false);
      assert.equal(burstDup.statusCode, 409);

      // High-value withdrawal (>= KES 10,000) enters under_review (never completed)
      const highReview = createCreatorWithdrawalRequest({
        uid: creatorUid,
        handle: '@wd_sandbox_creator',
        amountKes: 12000,
        channel: 'bank',
        destination: '0110099887766',
        channelDetails: { bankCode: '01', bankName: 'KCB', accountName: 'Sandbox Creator Legal' },
        clientRequestId: 'wd_test_review_1',
        ageVerifiedConfirmed: true,
      });
      assert.equal(highReview.ok, true);
      assert.equal(highReview.receipt?.status, 'under_review');
      assert.equal(highReview.wallet?.availableEarningsKes, 12000);
      assert.equal(highReview.wallet?.pendingEarningsKes, 13000);

      // Cannot mark withdrawal completed without verified payment settlement confirmation
      const unverifiedComplete = transitionWithdrawalStatus({
        idOrRef: created.receipt!.reference,
        nextStatus: 'completed',
        actorUid: 'admin_tester',
        actorRole: 'admin',
        verifiedProviderConfirmation: false,
      });
      assert.equal(unverifiedComplete.ok, false);

      // Both withdrawals appear in creator dashboard history & hash-chained ledger remains valid
      const dashboard = getCreatorEarningsDashboardData(creatorUid, '@wd_sandbox_creator');
      assert.ok(dashboard.withdrawals.some((w) => w.reference === created.receipt?.reference));
      assert.ok(dashboard.withdrawals.some((w) => w.reference === highReview.receipt?.reference));
      const ledgerRows = getSqlDb()
        .prepare("SELECT reference, delta_amount, balance_after FROM wallet_ledger WHERE uid = ? AND entry_type = 'withdrawal_reserve' ORDER BY rowid ASC")
        .all(creatorUid) as Array<{ reference: string; delta_amount: number; balance_after: number }>;
      assert.equal(ledgerRows.length, 2);
      assert.equal(ledgerRows[0].delta_amount, -1000);
      assert.equal(ledgerRows[0].balance_after, 24000);
      assert.equal(ledgerRows[1].delta_amount, -12000);
      assert.equal(ledgerRows[1].balance_after, 12000);
      const integrity = verifyLedgerAndAuditIntegrity();
      assert.equal(integrity.walletLedgerValid, true);
    });

    await test('12. Video transcoding (WebM->H.264/AAC faststart MP4), remux, corrupt rejection, dedup, mirror & visibility', async () => {
      const { execFileSync } = await import('node:child_process');
      const cryptoMod = await import('node:crypto');
      const {
        hasFastStartMoovFirst,
        parseHttpByteRange,
        probeMediaFile,
        processPrivateVideo,
        processUploadedVideo,
        resolveInsideDirectory,
      } = await import('../server/videoProcessor');
      const {
        createServerSocialPost,
        findMediaAssetByHash,
        getServerSocialPostById,
        listServerSocialPostsForViewer,
        readMediaBlobMirror,
        saveMediaBlobMirror,
        upsertMediaAsset,
      } = await import('../server/store');

      const mediaRoot = path.join(tmpDir, 'media_test');
      const uploadsDir = path.join(mediaRoot, 'uploads');
      const originalsDir = path.join(uploadsDir, 'originals');
      const thumbsDir = path.join(uploadsDir, 'thumbs');
      const privDir = path.join(mediaRoot, 'private');
      fs.mkdirSync(uploadsDir, { recursive: true });
      fs.mkdirSync(originalsDir, { recursive: true });
      fs.mkdirSync(thumbsDir, { recursive: true });
      fs.mkdirSync(privDir, { recursive: true });

      // Generate a real non-MP4 WebM video (MPEG/VP8 or Matroska MPEG4 fallback depending on available encoder)
      const srcMkv = path.join(mediaRoot, 'sample_source.mkv');
      execFileSync(
        'ffmpeg',
        [
          '-y',
          '-hide_banner',
          '-loglevel',
          'error',
          '-f',
          'lavfi',
          '-i',
          'testsrc=duration=1.2:size=320x240:rate=24',
          '-f',
          'lavfi',
          '-i',
          'sine=frequency=440:duration=1.2:sample_rate=44100',
          '-c:v',
          'mpeg4',
          '-c:a',
          'mp2',
          srcMkv,
        ],
        { timeout: 30_000 }
      );
      const mkvBuf = fs.readFileSync(srcMkv);
      assert.ok(mkvBuf.length > 500, 'Synthetic MKV source video should be generated');

      const transcodedRes = await processUploadedVideo({
        inputBuffer: mkvBuf,
        originalExt: '.mkv',
        uploadsDir,
        originalsDir,
        thumbsDir,
        baseId: 'test_transcode_1',
        preserveOriginal: true,
      });
      assert.equal(transcodedRes.ok, true, transcodedRes.error);
      assert.equal(transcodedRes.transcoded, true);
      assert.equal(transcodedRes.mimeType, 'video/mp4');
      assert.equal(transcodedRes.videoCodec, 'h264');
      assert.equal(transcodedRes.pixFmt, 'yuv420p');
      assert.equal(transcodedRes.audioCodec, 'aac');
      assert.ok(transcodedRes.outputFullPath && fs.existsSync(transcodedRes.outputFullPath));
      assert.equal(hasFastStartMoovFirst(transcodedRes.outputFullPath!), true, 'Transcoded MP4 must place moov atom first');
      assert.ok(transcodedRes.thumbnailFullPath && fs.statSync(transcodedRes.thumbnailFullPath).size > 100);
      assert.ok(transcodedRes.originalStoragePath?.startsWith('uploads/originals/'));

      // Re-processing the compliant H.264/AAC MP4 should remux without re-encoding
      const compliantMp4Buf = fs.readFileSync(transcodedRes.outputFullPath!);
      const remuxRes = await processUploadedVideo({
        inputBuffer: compliantMp4Buf,
        originalExt: '.mp4',
        uploadsDir,
        originalsDir,
        thumbsDir,
        baseId: 'test_remux_1',
        preserveOriginal: true,
      });
      assert.equal(remuxRes.ok, true, remuxRes.error);
      assert.equal(remuxRes.transcoded, false);
      assert.equal(remuxRes.videoCodec, 'h264');
      assert.equal(remuxRes.audioCodec, 'aac');
      assert.equal(hasFastStartMoovFirst(remuxRes.outputFullPath!), true);
      const probed = await probeMediaFile(remuxRes.outputFullPath!);
      assert.equal(probed.ok, true);
      assert.equal(probed.hasVideo, true);
      assert.equal(probed.hasAudio, true);

      // Private video processing produces in-memory MP4 + JPEG thumbnail buffers ready for AES-256-GCM encryption
      const privRes = await processPrivateVideo({
        inputBuffer: mkvBuf,
        originalExt: '.mkv',
        workDir: privDir,
        baseId: 'test_priv_1',
      });
      assert.equal(privRes.ok, true, privRes.error);
      assert.ok(privRes.mp4Buffer && privRes.mp4Buffer.length > 500);
      assert.ok(privRes.thumbBuffer && privRes.thumbBuffer.length > 100);
      assert.equal(privRes.videoCodec, 'h264');

      // Corrupt / fake file disguised as .mp4 must be rejected cleanly with HTTP 422
      const fakeMp4 = Buffer.from('not-a-real-mp4-video-payload-<!DOCTYPE html><html></html>', 'utf8');
      const badRes = await processUploadedVideo({
        inputBuffer: fakeMp4,
        originalExt: '.mp4',
        uploadsDir,
        originalsDir,
        thumbsDir,
        baseId: 'test_corrupt_1',
      });
      assert.equal(badRes.ok, false);
      assert.equal(badRes.statusCode, 422);

      // Path traversal helper rejects escape segments
      assert.equal(resolveInsideDirectory(uploadsDir, '../secrets.key'), null);
      assert.equal(resolveInsideDirectory(uploadsDir, '../../etc/passwd'), null);
      assert.ok(resolveInsideDirectory(uploadsDir, 'thumbs', 'clip.jpg'));

      // SQLite media_assets deduplication & media_blobs durability mirror
      const hash = cryptoMod.createHash('sha256').update(mkvBuf).digest('hex');
      const asset = upsertMediaAsset({
        id: 'med_test_1',
        ownerUid: 'uid_creator_a',
        visibility: 'public',
        kind: 'video',
        storagePath: transcodedRes.storagePath!,
        originalStoragePath: transcodedRes.originalStoragePath,
        playbackUrl: `/uploads/${transcodedRes.outputFileName}`,
        thumbnailPath: transcodedRes.thumbnailStoragePath,
        thumbnailUrl: `/uploads/thumbs/${transcodedRes.thumbnailFileName}`,
        originalName: 'sample_source.mp4',
        mimeType: 'video/mp4',
        sizeBytes: compliantMp4Buf.length,
        sha256: hash,
        videoCodec: 'h264',
        audioCodec: 'aac',
        width: transcodedRes.width,
        height: transcodedRes.height,
        durationSec: transcodedRes.durationSec,
        transcoded: true,
        status: 'ready',
      });
      const dupLookup = findMediaAssetByHash('uid_creator_a', hash, 'public');
      assert.equal(dupLookup?.id, asset.id);
      assert.equal(findMediaAssetByHash('uid_creator_b', hash, 'public'), null);

      assert.equal(saveMediaBlobMirror(asset.storagePath, compliantMp4Buf, 'video/mp4'), true);
      fs.unlinkSync(transcodedRes.outputFullPath!);
      const restored = readMediaBlobMirror(asset.storagePath);
      assert.ok(restored && restored.data.equals(compliantMp4Buf), 'media_blobs mirror should restore deleted file identically');

      // HTTP RFC 7233 byte-range parsing checks
      assert.deepEqual(parseHttpByteRange(undefined, 1000), { status: 200, start: 0, end: 999, length: 1000, total: 1000 });
      assert.deepEqual(parseHttpByteRange('bytes=0-15', 1000), { status: 206, start: 0, end: 15, length: 16, total: 1000 });
      assert.deepEqual(parseHttpByteRange('bytes=900-', 1000), { status: 206, start: 900, end: 999, length: 100, total: 1000 });
      assert.deepEqual(parseHttpByteRange('bytes=-100', 1000), { status: 206, start: 900, end: 999, length: 100, total: 1000 });
      assert.equal(parseHttpByteRange('bytes=5000-6000', 1000).status, 416);

      // Post persistence, cross-user visibility, private isolation, deduplication & ownership protection
      const pubPost = createServerSocialPost({
        id: 'v_test_pub_1',
        authorUid: 'uid_creator_a',
        authorHandle: '@creator_a',
        authorName: 'Creator A',
        caption: 'Public persistent MP4 clip #VybeConnect',
        mediaUrl: asset.playbackUrl,
        posterUrl: asset.thumbnailUrl,
        mediaType: 'video',
        mediaId: asset.id,
        storagePath: asset.storagePath,
        mimeType: 'video/mp4',
        videoCodec: 'h264',
        audioCodec: 'aac',
        durationSec: asset.durationSec,
        fileSizeBytes: asset.sizeBytes,
        videoStatus: 'ready',
        clientRequestId: 'req_pub_dedup_1',
        isPrivate: false,
        category: 'Creators',
        hashtags: ['#VybeConnect'],
      });
      const dupPost = createServerSocialPost({
        id: 'v_test_pub_dup_ignored',
        authorUid: 'uid_creator_a',
        authorHandle: '@creator_a',
        authorName: 'Creator A',
        caption: 'Duplicate retry',
        mediaUrl: asset.playbackUrl,
        mediaType: 'video',
        clientRequestId: 'req_pub_dedup_1',
        isPrivate: false,
        category: 'Creators',
      });
      assert.equal(dupPost.id, pubPost.id, 'Duplicate clientRequestId must return existing post');

      const privPost = createServerSocialPost({
        id: 'v_test_priv_1',
        authorUid: 'uid_creator_a',
        authorHandle: '@creator_a',
        authorName: 'Creator A',
        caption: 'Private clip only for owner',
        mediaUrl: '/api/media/private/priv_test_vid_1',
        mediaType: 'video',
        videoStatus: 'ready',
        isPrivate: true,
        category: 'Creators',
      });

      // Another account cannot overwrite Creator A's post ID
      assert.throws(() => {
        createServerSocialPost({
          id: pubPost.id,
          authorUid: 'uid_creator_b',
          authorHandle: '@creator_b',
          authorName: 'Creator B',
          caption: 'Hijack attempt',
          category: 'Creators',
        });
      }, /POST_OWNERSHIP_CONFLICT/);

      // Guest (logged out) sees public post ONLY
      const guestFeed = listServerSocialPostsForViewer(undefined);
      assert.ok(guestFeed.some((p) => p.id === pubPost.id));
      assert.ok(!guestFeed.some((p) => p.id === privPost.id));

      // Second authorized user sees public post ONLY
      const otherFeed = listServerSocialPostsForViewer('uid_creator_b');
      assert.ok(otherFeed.some((p) => p.id === pubPost.id));
      assert.ok(!otherFeed.some((p) => p.id === privPost.id));

      // Owner logging back in sees BOTH public and private posts with full codec/storage metadata
      const ownerFeed = listServerSocialPostsForViewer('uid_creator_a');
      assert.ok(ownerFeed.some((p) => p.id === pubPost.id));
      assert.ok(ownerFeed.some((p) => p.id === privPost.id));
      const refetched = getServerSocialPostById(pubPost.id);
      assert.equal(refetched?.storagePath, asset.storagePath);
      assert.equal(refetched?.videoCodec, 'h264');
      assert.equal(refetched?.audioCodec, 'aac');
      assert.equal(refetched?.videoStatus, 'ready');
    });

    await test('13. Authoritative wallet sync: stale Firestore rejection, concurrency, account switch & logout/login', async () => {
      const { createWalletSyncController, ZERO_WALLET_STATE } = await import('../src/lib/walletSync');
      const {
        ensureServerWallet,
        sendAuthoritativeGift,
        upsertServerUserAccount,
      } = await import('../server/store');

      // Ensure authoritative SQLite balances for two distinct accounts with separated VC & earnings
      const uidA = 'uid_sync_user_a';
      const uidB = 'uid_sync_user_b';
      upsertServerUserAccount({
        uid: uidA,
        handle: '@sync_a',
        displayName: 'Sync User A',
        email: 'synca@example.com',
      });
      upsertServerUserAccount({
        uid: uidB,
        handle: '@sync_b',
        displayName: 'Sync User B',
        email: 'syncb@example.com',
      });
      ensureServerWallet(uidA, '@sync_a');
      ensureServerWallet(uidB, '@sync_b');
      getSqlDb()
        .prepare('UPDATE wallets SET purchased_coins = 1000, bonus_coins = 300 WHERE uid = ?')
        .run(uidA);
      const giftRes = sendAuthoritativeGift({
        senderUid: uidA,
        senderHandle: '@sync_a',
        recipientUid: uidB,
        recipientHandle: '@sync_b',
        giftId: 'lov_velvet_rose',
        quantity: 2,
        fundingSource: 'purchased',
        contextType: 'video',
        contextId: 'vid_sync_1',
        clientRequestId: 'sync_gift_idem_1',
      });
      assert.equal(giftRes.ok, true, giftRes.ok ? '' : giftRes.error);
      if (!giftRes.ok) throw new Error('Expected authoritative gift send to succeed');
      assert.ok(giftRes.giftEvent.creatorShareKes > 0 && giftRes.giftEvent.platformShareKes > 0);
      assert.equal(
        Math.round(
          (giftRes.giftEvent.creatorShareKes /
            (giftRes.giftEvent.creatorShareKes + giftRes.giftEvent.platformShareKes)) *
            100
        ),
        70,
        '70% creator / 30% platform gift split must remain preserved'
      );

      const sync = createWalletSyncController(uidA);

      // 1) Before server hydration, an initial Firestore snapshot can populate cache
      const preServerFs = sync.applyUpdate({
        uid: uidA,
        source: 'firestore',
        wallet: { ...ZERO_WALLET_STATE, purchasedCoins: 20 },
      });
      assert.equal(preServerFs.accepted, true);
      assert.equal(preServerFs.reason, 'applied_firestore_initial');

      // 2) Server hydration from SQLite supersedes Firestore and locks out stale snapshots
      const serverTicket1 = sync.allocateServerSeq();
      const serverWalletA1 = ensureServerWallet(uidA, '@sync_a');
      const serverTicket2 = sync.allocateServerSeq();
      const updatedServerWalletA = {
        ...serverWalletA1,
        purchasedCoins: Math.max(0, serverWalletA1.purchasedCoins - 50),
        giftSpendingVc: serverWalletA1.giftSpendingVc + 50,
      };

      // Newer mutation settles before older GET completes (concurrent updates)
      const applyNewer = sync.applyUpdate({
        uid: uidA,
        source: 'server',
        wallet: updatedServerWalletA,
        serverSeq: serverTicket2.seq,
      });
      assert.equal(applyNewer.accepted, true);
      assert.equal(applyNewer.wallet.purchasedCoins, updatedServerWalletA.purchasedCoins);

      // Older in-flight server GET returns late -> must NOT regress wallet
      const applyOlder = sync.applyUpdate({
        uid: uidA,
        source: 'server',
        wallet: serverWalletA1,
        serverSeq: serverTicket1.seq,
      });
      assert.equal(applyOlder.accepted, false);
      assert.equal(applyOlder.reason, 'ignored_stale_server_seq');
      assert.equal(sync.getSnapshot().wallet.purchasedCoins, updatedServerWalletA.purchasedCoins);

      // Stale/zero Firestore snapshot fires later -> must NOT overwrite server-verified wallet
      const staleFs = sync.applyUpdate({
        uid: uidA,
        source: 'firestore',
        wallet: { ...ZERO_WALLET_STATE, purchasedCoins: 0, bonusCoins: 0, availableEarningsKes: 0 },
      });
      assert.equal(staleFs.accepted, false);
      assert.equal(staleFs.reason, 'ignored_stale_firestore_snapshot');
      assert.equal(sync.getSnapshot().wallet.purchasedCoins, updatedServerWalletA.purchasedCoins);
      assert.equal(sync.getSnapshot().wallet.bonusCoins, 300);

      // 3) Switch account to User B -> resets state cleanly & rejects late User A updates
      const lateTicketA = sync.allocateServerSeq();
      sync.setActiveAccount(uidB);
      assert.equal(sync.getSnapshot().wallet.purchasedCoins, 0);
      assert.equal(sync.getSnapshot().authoritativeHydrated, false);

      const leakedFromA = sync.applyUpdate({
        uid: uidA,
        source: 'server',
        wallet: serverWalletA1,
        serverSeq: lateTicketA.seq,
      });
      assert.equal(leakedFromA.accepted, false);
      assert.equal(leakedFromA.reason, 'ignored_uid_mismatch');

      // Hydrate User B from SQLite and verify creator earnings balance cannot be cleared by Firestore
      const serverWalletB = ensureServerWallet(uidB, '@sync_b');
      assert.ok(serverWalletB.availableEarningsKes > 0);
      const applyB = sync.applyUpdate({
        uid: uidB,
        source: 'server',
        wallet: serverWalletB,
      });
      assert.equal(applyB.accepted, true);
      assert.equal(applyB.wallet.availableEarningsKes, serverWalletB.availableEarningsKes);

      const staleFsB = sync.applyUpdate({
        uid: uidB,
        source: 'firestore',
        wallet: { ...ZERO_WALLET_STATE },
      });
      assert.equal(staleFsB.accepted, false);
      assert.equal(sync.getSnapshot().wallet.availableEarningsKes, serverWalletB.availableEarningsKes);

      // 4) Logout and log back in as User A -> exact SQLite balances restored consistently
      sync.reset();
      assert.equal(sync.getSnapshot().activeUid, null);
      assert.equal(sync.getSnapshot().wallet.purchasedCoins, 0);

      sync.setActiveAccount(uidA);
      const reloginA = ensureServerWallet(uidA, '@sync_a');
      const appliedRelogin = sync.applyUpdate({
        uid: uidA,
        source: 'server',
        wallet: reloginA,
      });
      assert.equal(appliedRelogin.accepted, true);
      assert.equal(appliedRelogin.wallet.purchasedCoins, serverWalletA1.purchasedCoins);
      assert.equal(appliedRelogin.wallet.bonusCoins, 300);
      assert.equal(appliedRelogin.wallet.giftSpendingVc, serverWalletA1.giftSpendingVc);
    });

    await test('14. Firebase Auth validation, authorized-domain diagnostics, reset/login errors & config integrity', async () => {
      const {
        extractFirebaseAuthCode,
        formatFirebaseAuthError,
        isLocalIpAliasHost,
        validateEmailInput,
        validatePasswordForLogin,
        validatePasswordForRegistration,
      } = await import('../src/lib/authErrors');
      const firebaseConfigRaw = JSON.parse(
        fs.readFileSync(path.join(process.cwd(), 'firebase-applet-config.json'), 'utf8')
      ) as Record<string, unknown>;

      // Existing Firebase project & database preserved, with no private service-account secrets
      assert.equal(firebaseConfigRaw.projectId, 'gen-lang-client-0003053036');
      assert.equal(
        firebaseConfigRaw.firestoreDatabaseId,
        'ai-studio-vybeconnect-0f1ebdcb-9084-441c-b173-e24a4d541e79'
      );
      assert.equal(firebaseConfigRaw.authDomain, 'gen-lang-client-0003053036.firebaseapp.com');
      assert.equal('private_key' in firebaseConfigRaw, false);
      assert.equal('client_email' in firebaseConfigRaw, false);

      // Email & password validation for login vs registration
      assert.ok(validateEmailInput(''));
      assert.ok(validateEmailInput('invalid-email'));
      assert.equal(validateEmailInput('creator@vybeconnect.co.ke'), null);

      assert.ok(validatePasswordForLogin('12345'));
      assert.equal(validatePasswordForLogin('123456'), null);

      assert.ok(validatePasswordForRegistration('short1'));
      assert.ok(validatePasswordForRegistration('onlyletters'));
      assert.ok(validatePasswordForRegistration('12345678'));
      assert.ok(validatePasswordForRegistration('ValidPass1', 'Mismatch1'));
      assert.equal(validatePasswordForRegistration('ValidPass1', 'ValidPass1'), null);

      // Authorized domain diagnostics & 127.0.0.1 detection
      assert.equal(isLocalIpAliasHost('127.0.0.1'), true);
      assert.equal(isLocalIpAliasHost('localhost'), false);

      const unauthCustom = formatFirebaseAuthError(
        { code: 'auth/unauthorized-domain' },
        { hostname: 'vybeconnect.example.com', mode: 'google' }
      );
      assert.equal(unauthCustom.isUnauthorizedDomain, true);
      assert.equal(unauthCustom.isLocalIpAlias, false);
      assert.equal(unauthCustom.suggestedEmailFallback, true);
      assert.ok(unauthCustom.message.includes('vybeconnect.example.com'));
      assert.ok(unauthCustom.message.includes('gen-lang-client-0003053036'));

      const unauthLocalIp = formatFirebaseAuthError(
        new Error('Firebase: Error (auth/unauthorized-domain).'),
        { hostname: '127.0.0.1', mode: 'google' }
      );
      assert.equal(unauthLocalIp.code, 'auth/unauthorized-domain');
      assert.equal(unauthLocalIp.isUnauthorizedDomain, true);
      assert.equal(unauthLocalIp.isLocalIpAlias, true);
      assert.ok(unauthLocalIp.message.includes('http://localhost'));

      // Login, signup, reset & Google error mapping
      assert.equal(
        extractFirebaseAuthCode(new Error('Firebase: Error (auth/invalid-credential).')),
        'auth/invalid-credential'
      );
      const badLogin = formatFirebaseAuthError(
        { code: 'auth/invalid-credential' },
        { mode: 'signin' }
      );
      assert.ok(badLogin.message.includes('Forgot Password'));

      const resetPrivacy = formatFirebaseAuthError(
        { code: 'auth/user-not-found' },
        { mode: 'reset' }
      );
      assert.ok(resetPrivacy.message.includes('If an account exists'));

      const existingEmail = formatFirebaseAuthError(
        { code: 'auth/email-already-in-use' },
        { mode: 'signup' }
      );
      assert.ok(existingEmail.message.includes('already exists'));

      const blockedPopup = formatFirebaseAuthError(
        { code: 'auth/popup-blocked' },
        { mode: 'google' }
      );
      assert.equal(blockedPopup.suggestedEmailFallback, true);

      const disabledGoogle = formatFirebaseAuthError(
        { code: 'auth/operation-not-allowed' },
        { mode: 'google' }
      );
      assert.ok(disabledGoogle.message.includes('Google'));
      assert.equal(disabledGoogle.suggestedEmailFallback, true);
    });

    console.log(`\nALL ${passed} SECURITY TESTS PASSED.`);
  } finally {
    resetSqlDbForTest();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
