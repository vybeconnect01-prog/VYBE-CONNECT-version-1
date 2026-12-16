import crypto from 'crypto';
import type { Request } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { COIN_PACKAGES, roundCurrency2, usdToVc } from '../src/data/giftCatalogue';
import {
  appendWebhookLog,
  cancelUserSubscription,
  createPendingPaymentTransaction,
  ensureServerWallet,
  getEconomyConfig,
  getPaymentTransactionByReference,
  getPayoutReceiptByRefOrId,
  getPremiumPlanConfig,
  getUserAccountByUid,
  getUserPremiumState,
  hasVerifiedPaystackRef,
  listCoinPackages,
  markPaymentTransactionStatus,
  markVerifiedPaystackRef,
  normalizeSubscriptionPlanId,
  reconcilePaymentCreditReversal,
  transitionWithdrawalStatus,
  verifyAndCreditPaymentTransaction,
} from './store';

export const PAYSTACK_CURRENCY = 'KES' as const;

export function getPaystackSubscriptionCatalog() {
  const cfg = getPremiumPlanConfig();
  const kesPerUsd = Math.max(1, getEconomyConfig().kesPerUsd || 130);
  const monthlyKes = cfg.monthlyPriceKes;
  const annualKes = cfg.annualPriceKes;
  return [
    {
      id: 'vybe_plus_monthly' as const,
      name: 'VYBE PREMIUM Monthly',
      priceKes: monthlyKes,
      priceUsd: Math.max(0.5, Math.round((monthlyKes / kesPerUsd) * 100) / 100),
      paystackPlanCode: cfg.paystackMonthlyPlanCode,
    },
    {
      id: 'vybe_plus_annual' as const,
      name: 'VYBE PREMIUM Annual',
      priceKes: annualKes,
      priceUsd: Math.max(0.5, Math.round((annualKes / kesPerUsd) * 100) / 100),
      paystackPlanCode: cfg.paystackAnnualPlanCode,
    },
  ];
}

export type PaystackKeyMode = 'test' | 'live' | 'unconfigured';

export interface PaystackKeyInspection {
  configured: boolean;
  mode: PaystackKeyMode;
  secretKey?: string;
  reason?:
    | 'ok'
    | 'missing'
    | 'public_key_used'
    | 'invalid_format'
    | 'live_mode_blocked_by_test_setting';
}

export interface PaystackRuntimeDeps {
  fetchFn?: typeof fetch;
  lookupFirebaseUserEmail?: (uid: string) => Promise<string | undefined>;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function stripWrappingQuotes(val: string): string {
  const trimmed = val.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function normalizePaystackSecretCandidate(val?: string): string {
  if (typeof val !== 'string') return '';
  let cleaned = stripWrappingQuotes(val);
  if (/^PAYSTACK_SECRET_KEY\s*=/i.test(cleaned)) {
    cleaned = stripWrappingQuotes(cleaned.replace(/^PAYSTACK_SECRET_KEY\s*=/i, ''));
  }
  if (/^Bearer\s+/i.test(cleaned)) {
    cleaned = stripWrappingQuotes(cleaned.replace(/^Bearer\s+/i, ''));
  }
  return cleaned.replace(/\s+/g, '').trim();
}

export function isPaystackSecretValue(val?: string): boolean {
  const cleaned = normalizePaystackSecretCandidate(val);
  return /^sk_(test|live)_[A-Za-z0-9._-]{8,}$/i.test(cleaned);
}

export function isPaystackAnyKeyValue(val?: string): boolean {
  const cleaned = normalizePaystackSecretCandidate(val);
  return /^(pk|sk)_(test|live)_[A-Za-z0-9._-]{8,}$/i.test(cleaned);
}

export function inspectPaystackSecretKey(
  env: NodeJS.ProcessEnv = process.env
): PaystackKeyInspection {
  const rawEnv = normalizePaystackSecretCandidate(env.PAYSTACK_SECRET_KEY);
  const paypalSecret = normalizePaystackSecretCandidate(env.PAYPAL_CLIENT_SECRET);
  const paypalId = normalizePaystackSecretCandidate(env.PAYPAL_CLIENT_ID);

  let candidate = '';
  if (rawEnv) {
    candidate = rawEnv;
  } else if (isPaystackSecretValue(paypalSecret)) {
    candidate = paypalSecret;
  } else if (isPaystackSecretValue(paypalId)) {
    candidate = paypalId;
  }

  if (!candidate) {
    return { configured: false, mode: 'unconfigured', reason: 'missing' };
  }

  if (/^pk_(test|live)_/i.test(candidate)) {
    return { configured: false, mode: 'unconfigured', reason: 'public_key_used' };
  }

  if (!isPaystackSecretValue(candidate)) {
    return { configured: false, mode: 'unconfigured', reason: 'invalid_format' };
  }

  const mode: PaystackKeyMode = /^sk_live_/i.test(candidate) ? 'live' : 'test';
  const configuredMode = (env.PAYSTACK_MODE || '').trim().toLowerCase();
  if (configuredMode === 'test' && mode === 'live') {
    return {
      configured: false,
      mode: 'unconfigured',
      reason: 'live_mode_blocked_by_test_setting',
    };
  }

  return {
    configured: true,
    mode,
    secretKey: candidate,
    reason: 'ok',
  };
}

export function getPaystackSecretKey(env: NodeJS.ProcessEnv = process.env): string | undefined {
  return inspectPaystackSecretKey(env).secretKey;
}

export function maskEmailForLog(email?: string): string {
  if (!email || !email.includes('@')) return 'unavailable';
  const [local, domain] = email.split('@', 2);
  const head = local ? local.slice(0, 1) : '';
  return `${head}***@${domain}`;
}

export function generatePaystackReference(): string {
  return `VYBE_${Date.now()}_${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
}

export function kesToSubunits(amountKes: number): number {
  return Math.round(amountKes * 100);
}

export function getSafeAppOrigin(req: Pick<Request, 'headers' | 'protocol'>): string {
  const configured = process.env.APP_URL ? stripWrappingQuotes(process.env.APP_URL) : '';
  if (configured && /^https?:\/\//i.test(configured)) {
    try {
      const parsed = new URL(configured);
      if (parsed.hostname && parsed.hostname !== '0.0.0.0') {
        return parsed.origin;
      }
    } catch {
      // fall through to request headers
    }
  }

  const protoHeader = String(req.headers['x-forwarded-proto'] || req.protocol || 'http')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000')
    .split(',')[0]
    .trim();
  const normalizedHost = rawHost.startsWith('0.0.0.0')
    ? rawHost.replace('0.0.0.0', 'localhost')
    : rawHost || 'localhost:3000';
  const safeProto = protoHeader === 'https' ? 'https' : 'http';
  return `${safeProto}://${normalizedHost}`;
}

export function buildAndValidatePaystackCallbackUrl(
  origin: string,
  reference: string,
  kind: 'coin_package' | 'subscription' = 'coin_package'
): { valid: true; callbackUrl: string; origin: string } | { valid: false; error: string } {
  try {
    const parsed = new URL('/', origin);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { valid: false, error: 'Callback URL protocol must be http or https.' };
    }
    if (!parsed.hostname || parsed.hostname === '0.0.0.0') {
      return { valid: false, error: 'Callback URL hostname is invalid.' };
    }
    parsed.searchParams.set('paystack_ref', reference);
    if (kind === 'subscription') {
      parsed.searchParams.set('vybe_kind', 'sub');
    }
    return {
      valid: true,
      callbackUrl: parsed.toString(),
      origin: parsed.origin,
    };
  } catch {
    return { valid: false, error: 'Invalid Paystack callback URL configuration.' };
  }
}

export async function resolvePaystackCustomerEmail(
  authUser: DecodedIdToken | undefined,
  lookupFirebaseUserEmail?: (uid: string) => Promise<string | undefined>
): Promise<string | undefined> {
  if (!authUser?.uid) return undefined;

  const candidates: Array<unknown> = [
    authUser.email,
    Array.isArray(authUser.firebase?.identities?.email)
      ? authUser.firebase.identities.email[0]
      : undefined,
    getUserAccountByUid(authUser.uid)?.email,
  ];

  for (const candidate of candidates) {
    if (typeof candidate === 'string') {
      const cleaned = candidate.trim();
      if (EMAIL_RE.test(cleaned)) return cleaned;
    }
  }

  if (lookupFirebaseUserEmail) {
    try {
      const remoteEmail = await lookupFirebaseUserEmail(authUser.uid);
      if (typeof remoteEmail === 'string') {
        const cleaned = remoteEmail.trim();
        if (EMAIL_RE.test(cleaned)) return cleaned;
      }
    } catch {
      // ignore fallback lookup failure
    }
  }

  return undefined;
}

async function safeParseJsonResponse<T>(
  response: globalThis.Response
): Promise<{ parsed: T | null; rawSnippet: string }> {
  const rawText = await response.text();
  if (!rawText) {
    return { parsed: null, rawSnippet: '' };
  }
  try {
    return { parsed: JSON.parse(rawText) as T, rawSnippet: rawText.slice(0, 200) };
  } catch {
    return { parsed: null, rawSnippet: rawText.slice(0, 200) };
  }
}

export interface InitializePaystackParams {
  authUser: DecodedIdToken | undefined;
  body: {
    packageId?: string;
    kind?: 'coin_package' | 'subscription';
    customAmountUsd?: number;
    customAmountKes?: number;
  };
  origin: string;
  biometricCheck: (uid: string) => { ok: true } | { ok: false; error: string };
  deps?: PaystackRuntimeDeps;
}

export async function initializePaystackCheckout(
  params: InitializePaystackParams
): Promise<{ httpStatus: number; body: Record<string, unknown> }> {
  const keyInfo = inspectPaystackSecretKey();
  if (!keyInfo.configured || !keyInfo.secretKey) {
    console.error(
      '[Paystack][Initialize][ConfigError]',
      JSON.stringify({
        reason: keyInfo.reason,
        mode: keyInfo.mode,
      })
    );
    const errorMessage =
      keyInfo.reason === 'public_key_used'
        ? 'PAYSTACK_SECRET_KEY is currently set to a public key (pk_...). Replace it with your Paystack secret key (sk_test_... or sk_live_...).'
        : keyInfo.reason === 'live_mode_blocked_by_test_setting'
        ? 'Live Paystack key blocked while PAYSTACK_MODE=test is active. Use a sk_test_ secret key for testing.'
        : keyInfo.reason === 'invalid_format'
        ? 'PAYSTACK_SECRET_KEY format is invalid. Expected a Paystack secret key starting with sk_test_ or sk_live_.'
        : 'Paystack secret key is not configured on the server. Add PAYSTACK_SECRET_KEY to environment secrets to initiate checkout.';
    return {
      httpStatus: 422,
      body: {
        configured: false,
        mode: keyInfo.mode,
        reason: keyInfo.reason,
        error: errorMessage,
      },
    };
  }

  const uid = params.authUser?.uid;
  if (!uid) {
    return {
      httpStatus: 401,
      body: { error: 'Authenticated user session is required for Paystack checkout.' },
    };
  }

  const email = await resolvePaystackCustomerEmail(
    params.authUser,
    params.deps?.lookupFirebaseUserEmail
  );
  if (!email) {
    console.error(
      '[Paystack][Initialize][EmailError]',
      JSON.stringify({ uid, reason: 'missing_valid_email' })
    );
    return {
      httpStatus: 400,
      body: { error: 'A valid account email address is required for Paystack checkout.' },
    };
  }

  const bioCheck = params.biometricCheck(uid);
  if (!bioCheck.ok) {
    return {
      httpStatus: 428,
      body: { code: 'BIOMETRIC_REQUIRED', error: bioCheck.error },
    };
  }

  const { packageId, kind, customAmountUsd, customAmountKes } = params.body || {};
  const econCfg = getEconomyConfig();
  const kesPerUsd = Math.max(1, econCfg.kesPerUsd || 130);
  const minDepositUsd = Math.max(1, Number(econCfg.minDepositUsd ?? 1));
  const standardMaxUsd = Math.max(minDepositUsd, Number(econCfg.standardMaxDepositUsd ?? 500));
  const highValueThresholdUsd = Math.max(1, Number(econCfg.highValueDepositReviewUsd ?? 500));
  const userAccount = getUserAccountByUid(uid);
  const effectiveMaxUsd = Math.max(standardMaxUsd, Number(userAccount?.vipDepositLimitUsd ?? 0));
  const resolvedKind: 'coin_package' | 'subscription' =
    kind === 'subscription' ? 'subscription' : 'coin_package';

  let amountKes = 0;
  let amountUsd = 0;
  let baseCoins = 0;
  let bonusCoins = 0;
  let requiresReview = false;
  let resolvedPackageId = packageId;
  let description = 'VYBE CONNECT Coin Purchase';
  let metadata: Record<string, unknown> = { uid };

  let paystackPlanCode: string | undefined;

  if (resolvedKind === 'subscription') {
    const planConfig = getPremiumPlanConfig();
    if (!planConfig.enabled) {
      return {
        httpStatus: 400,
        body: { error: 'VYBE PREMIUM memberships are currently paused by the administrator.' },
      };
    }
    const normalizedPlanId = normalizeSubscriptionPlanId(packageId);
    const sub = getPaystackSubscriptionCatalog().find((s) => s.id === normalizedPlanId);
    if (!sub) {
      return { httpStatus: 400, body: { error: 'Invalid VYBE+ subscription plan.' } };
    }
    resolvedPackageId = sub.id;
    amountUsd = sub.priceUsd;
    amountKes = sub.priceKes;
    paystackPlanCode = sub.paystackPlanCode;
    description = `${sub.name} (KES ${amountKes.toLocaleString()})`;
    metadata = {
      ...metadata,
      kind: 'subscription',
      planId: sub.id,
      packageId: sub.id,
      priceUsd: sub.priceUsd,
      priceKes: sub.priceKes,
    };
  } else if (packageId === 'custom') {
    const rawUsd =
      customAmountUsd !== undefined && customAmountUsd !== null && String(customAmountUsd).trim() !== ''
        ? Number(customAmountUsd)
        : Number(customAmountKes ?? 0) / kesPerUsd;
    const parsedUsd = roundCurrency2(rawUsd);
    if (!Number.isFinite(parsedUsd) || parsedUsd < minDepositUsd) {
      return {
        httpStatus: 400,
        body: { error: `Minimum coin deposit is $${minDepositUsd.toFixed(2)} USD.` },
      };
    }
    if (parsedUsd > effectiveMaxUsd) {
      return {
        httpStatus: 400,
        body: {
          error: `Maximum coin deposit is $${effectiveMaxUsd.toFixed(2)} USD. Request a VIP Higher Limit to deposit more.`,
          requiresVipLimit: true,
        },
      };
    }
    amountUsd = parsedUsd;
    amountKes = Math.max(1, Math.round(amountUsd * kesPerUsd));
    baseCoins = usdToVc(amountUsd, econCfg);
    bonusCoins = 0;
    requiresReview = amountUsd > highValueThresholdUsd;
    resolvedPackageId = 'custom';
    description = `Custom Deposit: ${baseCoins.toLocaleString()} VC ($${amountUsd.toFixed(2)} USD · KES ${amountKes.toLocaleString()})`;
    metadata = {
      ...metadata,
      kind: 'coin_package',
      packageId: 'custom',
      coinsVc: baseCoins,
      bonusVc: 0,
      totalVc: baseCoins,
      usd: amountUsd,
      kes: amountKes,
    };
  } else {
    const pkg =
      listCoinPackages().find((p) => p.id === packageId) ||
      COIN_PACKAGES.find((p) => p.id === packageId);
    if (!pkg) {
      return { httpStatus: 400, body: { error: 'Invalid Vybe Coins package.' } };
    }
    amountUsd = roundCurrency2(pkg.usd > 0 ? pkg.usd : pkg.kes / kesPerUsd);
    if (amountUsd < minDepositUsd) {
      return {
        httpStatus: 400,
        body: { error: `Minimum coin deposit is $${minDepositUsd.toFixed(2)} USD.` },
      };
    }
    if (amountUsd > effectiveMaxUsd) {
      return {
        httpStatus: 400,
        body: {
          error: `Maximum coin deposit is $${effectiveMaxUsd.toFixed(2)} USD. Request a VIP Higher Limit to deposit more.`,
          requiresVipLimit: true,
        },
      };
    }
    amountKes = Math.max(1, Math.round(pkg.kes > 0 ? pkg.kes : amountUsd * kesPerUsd));
    baseCoins = pkg.vc;
    bonusCoins = Math.max(0, pkg.bonusVc ?? 0);
    requiresReview = amountUsd > highValueThresholdUsd;
    resolvedPackageId = pkg.id;
    description = `Purchased ${pkg.name} (${baseCoins.toLocaleString()} VC · $${amountUsd.toFixed(2)} USD) via Paystack`;
    metadata = {
      ...metadata,
      kind: 'coin_package',
      packageId: pkg.id,
      coinsVc: baseCoins,
      bonusVc: bonusCoins,
      totalVc: baseCoins + bonusCoins,
      usd: amountUsd,
      kes: amountKes,
    };
  }

  const amountSubunits = kesToSubunits(amountKes);
  if (!Number.isInteger(amountSubunits) || amountSubunits < 100) {
    return {
      httpStatus: 400,
      body: { error: 'Invalid KES payment subunit amount.' },
    };
  }

  const reference = generatePaystackReference();
  const callbackValidation = buildAndValidatePaystackCallbackUrl(
    params.origin,
    reference,
    resolvedKind
  );
  if (!callbackValidation.valid) {
    console.error(
      '[Paystack][Initialize][CallbackError]',
      JSON.stringify({ reference, error: callbackValidation.error })
    );
    return {
      httpStatus: 400,
      body: { error: callbackValidation.error, reference },
    };
  }

  const handle = `@${email.split('@')[0]}`;
  createPendingPaymentTransaction({
    uid,
    handle,
    provider: 'paystack',
    reference,
    kind: resolvedKind,
    packageId: resolvedPackageId,
    amount: amountKes,
    currency: PAYSTACK_CURRENCY,
    baseCoins,
    bonusCoins,
    amountKes,
    usdAmount: amountUsd,
    requiresReview,
    description,
  });

  const paystackPayload: Record<string, unknown> = {
    email,
    amount: amountSubunits,
    currency: PAYSTACK_CURRENCY,
    reference,
    callback_url: callbackValidation.callbackUrl,
    metadata,
  };
  if (paystackPlanCode) {
    paystackPayload.plan = paystackPlanCode;
  }

  console.info(
    '[Paystack][Initialize][Request]',
    JSON.stringify({
      reference,
      mode: keyInfo.mode,
      uid,
      kind: resolvedKind,
      packageId: resolvedPackageId ?? null,
      currency: PAYSTACK_CURRENCY,
      amountKes,
      amountSubunits,
      callbackOrigin: callbackValidation.origin,
      emailMasked: maskEmailForLog(email),
    })
  );

  const fetchImpl = params.deps?.fetchFn ?? fetch;
  try {
    const response = await fetchImpl('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${keyInfo.secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(paystackPayload),
      signal: AbortSignal.timeout(15_000),
    });

    const { parsed: data, rawSnippet } = await safeParseJsonResponse<{
      status?: boolean;
      message?: string;
      code?: string;
      data?: { authorization_url?: string; access_code?: string; reference?: string };
    }>(response);

    const authUrl = data?.data?.authorization_url?.trim();
    const validAuthUrl = Boolean(authUrl && /^https?:\/\//i.test(authUrl));

    console.info(
      '[Paystack][Initialize][Response]',
      JSON.stringify({
        reference,
        httpStatus: response.status,
        ok: response.ok,
        paystackStatus: Boolean(data?.status),
        paystackMessage: data?.message || (!data && rawSnippet ? 'non_json_response' : null),
        hasAuthorizationUrl: validAuthUrl,
      })
    );

    if (!response.ok || !data?.status || !validAuthUrl || !authUrl) {
      const failureReason =
        response.status === 401
          ? 'Paystack authentication failed (HTTP 401). Verify PAYSTACK_SECRET_KEY.'
          : data?.message ||
            `Paystack initialization failed (HTTP ${response.status}).`;
      markPaymentTransactionStatus({
        reference,
        paymentStatus: 'failed',
        verificationStatus: 'failed',
        failureReason,
      });
      console.error(
        '[Paystack][Initialize][Failed]',
        JSON.stringify({
          reference,
          httpStatus: response.status,
          failureReason,
          parsedJson: Boolean(data),
        })
      );
      return {
        httpStatus: 422,
        body: {
          configured: true,
          mode: keyInfo.mode,
          reference,
          gatewayStatusCode: response.status,
          error: failureReason,
        },
      };
    }

    return {
      httpStatus: 200,
      body: {
        configured: true,
        mode: keyInfo.mode,
        authorization_url: authUrl,
        authorizationUrl: authUrl,
        reference: data.data?.reference || reference,
        amountUsd,
        amountKes,
        amountSubunits,
        currency: PAYSTACK_CURRENCY,
        callbackUrl: callbackValidation.callbackUrl,
        coinsVc: baseCoins,
        bonusVc: bonusCoins,
      },
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Unknown network error';
    markPaymentTransactionStatus({
      reference,
      paymentStatus: 'failed',
      verificationStatus: 'failed',
      failureReason: `Paystack gateway unreachable: ${errMsg}`,
    });
    console.error(
      '[Paystack][Initialize][Exception]',
      JSON.stringify({
        reference,
        mode: keyInfo.mode,
        error: errMsg,
      })
    );
    return {
      httpStatus: 422,
      body: {
        configured: true,
        mode: keyInfo.mode,
        reference,
        error: 'Unable to reach Paystack gateway. Please verify network connectivity and try again.',
      },
    };
  }
}

export async function verifyAndSettlePaystackReference(
  rawReference: string,
  uid: string,
  email?: string,
  deps?: PaystackRuntimeDeps
): Promise<{
  httpStatus: number;
  body: Record<string, unknown>;
}> {
  const keyInfo = inspectPaystackSecretKey();
  if (!keyInfo.configured || !keyInfo.secretKey) {
    return {
      httpStatus: 422,
      body: {
        configured: false,
        verified: false,
        mode: keyInfo.mode,
        error: 'Paystack verification is unavailable until a valid PAYSTACK_SECRET_KEY is configured.',
      },
    };
  }

  const cleanRef = String(rawReference || '').trim();
  if (!cleanRef) {
    return {
      httpStatus: 400,
      body: { verified: false, error: 'Transaction reference is required.' },
    };
  }

  const existingTx = getPaymentTransactionByReference(cleanRef);
  if (existingTx && existingTx.uid !== uid) {
    console.error(
      '[Paystack][Verify][OwnershipError]',
      JSON.stringify({ reference: cleanRef, uid })
    );
    return {
      httpStatus: 401,
      body: {
        verified: false,
        error: 'This payment reference belongs to another user account.',
      },
    };
  }

  const handle = email ? `@${email.split('@')[0]}` : `@user_${uid.slice(0, 6)}`;
  if (existingTx?.processed) {
    console.info(
      '[Paystack][Verify][AlreadyProcessed]',
      JSON.stringify({ reference: existingTx.reference, uid })
    );
    return {
      httpStatus: 200,
      body: {
        verified: true,
        alreadyCredited: true,
        paymentStatus: 'successful',
        status: 'successful',
        reference: existingTx.reference,
        amountKes: existingTx.amountKes,
        usdAmount: existingTx.usdAmount,
        purchasedVc: existingTx.kind === 'subscription' ? 0 : existingTx.baseCoins,
        bonusVc: existingTx.kind === 'subscription' ? 0 : existingTx.bonusCoins,
        currency: existingTx.currency,
        wallet: ensureServerWallet(uid, handle),
        transaction: existingTx,
        ...(existingTx.kind === 'subscription' ? { premiumState: getUserPremiumState(uid) } : {}),
      },
    };
  }

  interface PaystackVerifyApiResponse {
    status?: boolean;
    message?: string;
    data?: {
      status?: string;
      amount?: number;
      currency?: string;
      reference?: string;
      gateway_response?: string;
      metadata?: Record<string, unknown>;
    };
  }

  const fetchImpl = deps?.fetchFn ?? fetch;
  let response: globalThis.Response;
  let payload: PaystackVerifyApiResponse | null = null;

  try {
    response = await fetchImpl(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(cleanRef)}`,
      {
        headers: {
          Authorization: `Bearer ${keyInfo.secretKey}`,
        },
        signal: AbortSignal.timeout(15_000),
      }
    );
    const parsed = await safeParseJsonResponse<PaystackVerifyApiResponse>(response);
    payload = parsed.parsed;
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Network error';
    console.error(
      '[Paystack][Verify][Exception]',
      JSON.stringify({ reference: cleanRef, error: errMsg })
    );
    return {
      httpStatus: 422,
      body: {
        verified: false,
        reference: cleanRef,
        error: 'Unable to reach Paystack verification service.',
      },
    };
  }

  const gatewayStatus = String(payload?.data?.status || '').toLowerCase();
  console.info(
    '[Paystack][Verify][Response]',
    JSON.stringify({
      reference: cleanRef,
      httpStatus: response.status,
      ok: response.ok,
      paystackStatus: Boolean(payload?.status),
      gatewayStatus: gatewayStatus || null,
      currency: payload?.data?.currency || null,
      amountSubunits: payload?.data?.amount ?? null,
    })
  );

  if (!response.ok || !payload?.status) {
    const errMsg =
      payload?.message || `Unable to verify transaction with Paystack (HTTP ${response.status}).`;
    if (existingTx && !existingTx.processed) {
      markPaymentTransactionStatus({
        reference: cleanRef,
        paymentStatus: 'failed',
        verificationStatus: 'failed',
        failureReason: errMsg,
      });
    }
    return {
      httpStatus: 400,
      body: {
        verified: false,
        paymentStatus: 'failed',
        status: 'failed',
        reference: cleanRef,
        error: errMsg,
      },
    };
  }

  if (gatewayStatus === 'ongoing' || gatewayStatus === 'pending' || gatewayStatus === 'processing') {
    return {
      httpStatus: 202,
      body: {
        verified: false,
        pending: true,
        paymentStatus: 'pending',
        status: 'pending',
        reference: cleanRef,
        error: 'Payment is still pending confirmation at Paystack. Try verifying again shortly.',
      },
    };
  }

  if (gatewayStatus !== 'success') {
    const nextStatus: 'cancelled' | 'failed' =
      gatewayStatus === 'abandoned' ? 'cancelled' : 'failed';
    markPaymentTransactionStatus({
      reference: cleanRef,
      paymentStatus: nextStatus,
      verificationStatus: nextStatus,
      failureReason: payload.data?.gateway_response || `Paystack returned status: ${gatewayStatus}`,
    });
    return {
      httpStatus: 400,
      body: {
        verified: false,
        paymentStatus: nextStatus,
        status: nextStatus,
        reference: cleanRef,
        error:
          payload.data?.gateway_response ||
          `Payment was ${nextStatus} on Paystack. No coins were credited.`,
      },
    };
  }

  const meta = (payload.data?.metadata ?? {}) as Record<string, unknown>;
  if (meta.uid && String(meta.uid) !== uid) {
    return {
      httpStatus: 401,
      body: {
        verified: false,
        error: 'This payment reference belongs to another user account.',
      },
    };
  }

  const verifiedRef = String(payload.data?.reference || cleanRef);
  const settledCurrency = String(payload.data?.currency || '').trim().toUpperCase();
  const settledSubunits = Math.round(Number(payload.data?.amount ?? 0));
  const settledMajor = Math.round((settledSubunits / 100) * 100) / 100;
  const kesPerUsd = Math.max(1, getEconomyConfig().kesPerUsd || 130);

  const pkgId =
    existingTx?.packageId || (typeof meta.packageId === 'string' ? meta.packageId : '');
  const kind =
    existingTx?.kind || (meta.kind === 'subscription' ? 'subscription' : 'coin_package');
  const matchedPkg =
    listCoinPackages().find((p) => p.id === pkgId) ||
    COIN_PACKAGES.find((p) => p.id === pkgId);
  const normalizedSubId = normalizeSubscriptionPlanId(
    typeof meta.planId === 'string' ? meta.planId : pkgId
  );
  const matchedSub =
    kind === 'subscription'
      ? getPaystackSubscriptionCatalog().find((s) => s.id === normalizedSubId)
      : undefined;

  // Enforce KES currency on Paystack verification
  if (settledCurrency !== PAYSTACK_CURRENCY || (existingTx && settledCurrency !== existingTx.currency)) {
    const reason = `Currency mismatch (got ${settledCurrency || 'UNKNOWN'}, expected ${
      existingTx?.currency || PAYSTACK_CURRENCY
    })`;
    console.error('[Paystack][Verify][CurrencyMismatch]', JSON.stringify({ reference: verifiedRef, reason }));
    markPaymentTransactionStatus({
      reference: verifiedRef,
      paymentStatus: 'failed',
      verificationStatus: 'failed',
      failureReason: reason,
    });
    return {
      httpStatus: 400,
      body: {
        verified: false,
        paymentStatus: 'failed',
        status: 'failed',
        reference: verifiedRef,
        error: 'Verified Paystack currency did not match KES.',
      },
    };
  }

  const expectedKes = existingTx
    ? existingTx.amountKes
    : matchedSub
    ? matchedSub.priceKes
    : matchedPkg
    ? matchedPkg.kes
    : Number(meta.kes ?? 0);
  const expectedSubunits = expectedKes > 0 ? kesToSubunits(expectedKes) : 0;

  if (!Number.isFinite(settledSubunits) || settledSubunits <= 0 || (expectedSubunits > 0 && settledSubunits !== expectedSubunits)) {
    const reason = `Amount mismatch (got ${settledSubunits} subunits, expected ${expectedSubunits} subunits)`;
    console.error('[Paystack][Verify][AmountMismatch]', JSON.stringify({ reference: verifiedRef, reason }));
    markPaymentTransactionStatus({
      reference: verifiedRef,
      paymentStatus: 'failed',
      verificationStatus: 'failed',
      failureReason: reason,
    });
    return {
      httpStatus: 400,
      body: {
        verified: false,
        paymentStatus: 'failed',
        status: 'failed',
        reference: verifiedRef,
        error: 'Verified Paystack amount did not match your order.',
      },
    };
  }

  const amountKes = existingTx ? existingTx.amountKes : Math.round(settledMajor);
  const usdAmount = existingTx
    ? existingTx.usdAmount
    : Math.round((settledMajor / kesPerUsd) * 100) / 100;

  // Subscriptions never credit virtual coins
  const purchasedVc =
    kind === 'subscription'
      ? 0
      : existingTx
      ? existingTx.baseCoins
      : matchedPkg
      ? matchedPkg.vc
      : pkgId === 'custom'
      ? Math.max(0, usdToVc(usdAmount, getEconomyConfig()))
      : Math.max(0, Number(meta.coinsVc ?? 0));
  const bonusVc =
    kind === 'subscription'
      ? 0
      : existingTx
      ? existingTx.bonusCoins
      : matchedPkg
      ? matchedPkg.bonusVc ?? 0
      : pkgId === 'custom'
      ? 0
      : Math.max(0, Number(meta.bonusVc ?? 0));

  const settled = verifyAndCreditPaymentTransaction({
    reference: verifiedRef,
    uid,
    handle,
    provider: 'paystack',
    kind,
    packageId: kind === 'subscription' ? normalizedSubId : pkgId || undefined,
    baseCoins: purchasedVc,
    bonusCoins: bonusVc,
    amountKes,
    usdAmount,
    currency: settledCurrency,
    gatewayAmount: settledMajor,
  });

  console.info(
    '[Paystack][Verify][Settled]',
    JSON.stringify({
      reference: verifiedRef,
      uid,
      kind,
      duplicate: settled.duplicate,
      purchasedVc,
      bonusVc,
      amountKes,
      currency: settledCurrency,
    })
  );

  const pendingReview = Boolean(settled.pendingReview || settled.transaction.requiresReview);
  return {
    httpStatus: 200,
    body: {
      verified: true,
      alreadyCredited: settled.duplicate,
      pendingReview,
      requiresReview: pendingReview,
      paymentStatus: 'successful',
      status: 'successful',
      reference: verifiedRef,
      amountKes,
      usdAmount,
      purchasedVc: pendingReview ? 0 : purchasedVc,
      bonusVc: pendingReview ? 0 : bonusVc,
      pendingVc: pendingReview ? purchasedVc : 0,
      currency: settledCurrency,
      wallet: settled.wallet,
      transaction: settled.transaction,
      metadata: meta,
      ...(kind === 'subscription' ? { premiumState: getUserPremiumState(uid) } : {}),
    },
  };
}

export function processPaystackWebhook(params: {
  signature: unknown;
  rawBody: unknown;
}): { httpStatus: number; body: Record<string, unknown> } {
  const keyInfo = inspectPaystackSecretKey();
  if (!keyInfo.configured || !keyInfo.secretKey) {
    return {
      httpStatus: 500,
      body: {
        received: false,
        error: 'Paystack webhook secret is not configured on the server.',
      },
    };
  }

  if (typeof params.signature !== 'string' || !Buffer.isBuffer(params.rawBody)) {
    return {
      httpStatus: 401,
      body: { error: 'Missing Paystack webhook signature.' },
    };
  }

  const expectedSig = crypto
    .createHmac('sha512', keyInfo.secretKey)
    .update(params.rawBody)
    .digest('hex');

  const sigBuf = Buffer.from(params.signature, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    console.error('[Paystack][Webhook][SignatureInvalid]');
    return {
      httpStatus: 401,
      body: { error: 'Invalid Paystack webhook signature.' },
    };
  }

  try {
    const payload = JSON.parse(params.rawBody.toString('utf8')) as {
      event?: string;
      data?: {
        id?: number | string;
        reference?: string;
        status?: string;
        amount?: number;
        currency?: string;
      };
    };

    const eventName = String(payload.event || 'unknown');
    const reference = String(payload.data?.reference || '').trim();
    const settledSubunits = Math.round(Number(payload.data?.amount ?? 0));
    const settledMajor = Math.round((settledSubunits / 100) * 100) / 100;
    const settledCurrency = String(payload.data?.currency || '').trim().toUpperCase();
    const eventId = `${eventName}:${payload.data?.id ?? reference}`;

    const inserted = appendWebhookLog({
      id: eventId,
      event: eventName,
      reference,
      status: String(payload.data?.status || 'received'),
      amountKes: settledMajor,
      receivedAt: new Date().toISOString(),
    });

    const pendingTx = reference ? getPaymentTransactionByReference(reference) : undefined;
    const alreadyCreditedBefore = Boolean(
      pendingTx?.processed || (reference && hasVerifiedPaystackRef(reference))
    );

    console.info(
      '[Paystack][Webhook][Received]',
      JSON.stringify({
        reference: reference || null,
        event: eventName,
        insertedLog: inserted,
        alreadyCreditedBefore,
        currency: settledCurrency || null,
        amountSubunits: settledSubunits,
      })
    );

    let creditedNow = false;
    if (reference) {
      if (eventName === 'charge.success') {
        if (pendingTx && !pendingTx.processed) {
          const expectedSubunits = kesToSubunits(pendingTx.amountKes);
          if (
            settledCurrency === PAYSTACK_CURRENCY &&
            settledCurrency === pendingTx.currency &&
            settledSubunits === expectedSubunits
          ) {
            const settled = verifyAndCreditPaymentTransaction({
              reference: pendingTx.reference,
              uid: pendingTx.uid,
              handle: `@user_${pendingTx.uid.slice(0, 6)}`,
              provider: 'paystack',
              kind: pendingTx.kind,
              packageId: pendingTx.packageId,
              baseCoins: pendingTx.baseCoins,
              bonusCoins: pendingTx.bonusCoins,
              amountKes: pendingTx.amountKes,
              usdAmount: pendingTx.usdAmount,
              currency: settledCurrency,
              gatewayAmount: settledMajor,
            });
            creditedNow = !settled.duplicate;
          } else {
            const reason = `Webhook amount/currency mismatch (${settledCurrency} ${settledSubunits} vs ${pendingTx.currency} ${expectedSubunits})`;
            console.error(
              '[Paystack][Webhook][Mismatch]',
              JSON.stringify({ reference, reason })
            );
            markPaymentTransactionStatus({
              reference,
              paymentStatus: 'failed',
              verificationStatus: 'failed',
              failureReason: reason,
            });
          }
        } else if (!pendingTx && inserted && settledCurrency === PAYSTACK_CURRENCY) {
          markVerifiedPaystackRef(reference);
        }
      } else if (
        (eventName === 'charge.failed' || eventName === 'invoice.payment_failed') &&
        pendingTx &&
        !pendingTx.processed
      ) {
        markPaymentTransactionStatus({
          reference,
          paymentStatus: 'failed',
          verificationStatus: 'failed',
          failureReason: `Paystack webhook reported ${eventName}`,
        });
      } else if (eventName === 'subscription.disable' && pendingTx) {
        cancelUserSubscription({
          uid: pendingTx.uid,
          reason: 'Disabled via Paystack webhook subscription.disable',
          actorUid: 'paystack_webhook',
          actorRole: 'provider_webhook',
        });
      } else if (
        (eventName === 'refund.processed' || eventName === 'charge.dispute.create') &&
        pendingTx
      ) {
        reconcilePaymentCreditReversal(
          pendingTx.reference,
          eventName === 'charge.dispute.create' ? 'chargeback' : 'refunded'
        );
      } else if (
        eventName === 'transfer.success' ||
        eventName === 'transfer.failed' ||
        eventName === 'transfer.reversed'
      ) {
        const payoutReceipt = getPayoutReceiptByRefOrId(reference);
        if (payoutReceipt) {
          const targetWdStatus =
            eventName === 'transfer.success'
              ? 'completed'
              : eventName === 'transfer.reversed'
              ? 'reversed'
              : 'failed';
          transitionWithdrawalStatus({
            idOrRef: payoutReceipt.reference,
            nextStatus: targetWdStatus,
            actorUid: 'paystack_webhook',
            actorRole: 'provider_webhook',
            providerMode: 'paystack_transfer',
            providerReference: String(payload.data?.id ?? reference),
            providerStatus: String(payload.data?.status || eventName),
            verifiedProviderConfirmation: true,
            note: `Paystack verified HMAC webhook ${eventName} (${reference})`,
            failureReason:
              targetWdStatus === 'completed'
                ? undefined
                : `Paystack reported ${eventName}`,
          });
        }
      }
    }

    return {
      httpStatus: 200,
      body: {
        received: true,
        idempotentDuplicate: !inserted || alreadyCreditedBefore,
        alreadyCredited: alreadyCreditedBefore,
        creditedNow,
      },
    };
  } catch {
    return {
      httpStatus: 400,
      body: { error: 'Malformed Paystack webhook payload.' },
    };
  }
}

export interface KenyaBankEntry {
  name: string;
  code: string;
  currency: string;
  type: string;
}

export const KENYA_BANKS_FALLBACK: KenyaBankEntry[] = [
  { name: 'KCB Bank Kenya', code: '01', currency: 'KES', type: 'kepss' },
  { name: 'Equity Bank Kenya', code: '68', currency: 'KES', type: 'kepss' },
  { name: 'Co-operative Bank of Kenya', code: '11', currency: 'KES', type: 'kepss' },
  { name: 'NCBA Bank Kenya', code: '07', currency: 'KES', type: 'kepss' },
  { name: 'Absa Bank Kenya', code: '03', currency: 'KES', type: 'kepss' },
  { name: 'Standard Chartered Kenya', code: '02', currency: 'KES', type: 'kepss' },
  { name: 'Stanbic Bank Kenya', code: '31', currency: 'KES', type: 'kepss' },
  { name: 'I&M Bank Kenya', code: '57', currency: 'KES', type: 'kepss' },
  { name: 'Diamond Trust Bank (DTB)', code: '63', currency: 'KES', type: 'kepss' },
  { name: 'Family Bank Kenya', code: '70', currency: 'KES', type: 'kepss' },
];

export function isPaystackTransfersEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return (
    String(env.PAYSTACK_TRANSFER_ENABLED || '').trim().toLowerCase() === 'true' &&
    inspectPaystackSecretKey(env).configured
  );
}

export function normalizeKenyanMpesaPhone(
  rawPhone: string
): { ok: true; msisdn: string } | { ok: false; error: string } {
  const digits = String(rawPhone || '').replace(/[^\d]/g, '');
  let msisdn = '';
  if (digits.startsWith('254') && digits.length === 12) {
    msisdn = digits;
  } else if ((digits.startsWith('07') || digits.startsWith('01')) && digits.length === 10) {
    msisdn = `254${digits.slice(1)}`;
  } else if ((digits.startsWith('7') || digits.startsWith('1')) && digits.length === 9) {
    msisdn = `254${digits}`;
  }
  if (!/^254(7|1)\d{8}$/.test(msisdn)) {
    return {
      ok: false,
      error: 'Enter a valid Safaricom/Airtel Kenyan M-Pesa number (e.g. 0712345678 or 254712345678).',
    };
  }
  return { ok: true, msisdn };
}

export async function fetchPaystackKenyaBanks(
  deps?: PaystackRuntimeDeps
): Promise<{
  banks: KenyaBankEntry[];
  source: 'paystack_live' | 'cbk_directory';
}> {
  const keyInfo = inspectPaystackSecretKey();
  if (!keyInfo.configured || !keyInfo.secretKey) {
    return { banks: KENYA_BANKS_FALLBACK, source: 'cbk_directory' };
  }
  const fetchImpl = deps?.fetchFn ?? fetch;
  try {
    const res = await fetchImpl('https://api.paystack.co/bank?country=kenya&currency=KES', {
      headers: { Authorization: `Bearer ${keyInfo.secretKey}` },
      signal: AbortSignal.timeout(10_000),
    });
    const parsed = await safeParseJsonResponse<{
      status?: boolean;
      data?: Array<{ name?: string; code?: string; currency?: string; type?: string }>;
    }>(res);
    if (res.ok && parsed.parsed?.status && Array.isArray(parsed.parsed.data) && parsed.parsed.data.length > 0) {
      const banks: KenyaBankEntry[] = parsed.parsed.data
        .filter((b) => b.name && b.code)
        .map((b) => ({
          name: String(b.name),
          code: String(b.code),
          currency: String(b.currency || 'KES'),
          type: String(b.type || 'kepss'),
        }));
      if (banks.length > 0) {
        return { banks, source: 'paystack_live' };
      }
    }
  } catch {
    // Fallback cleanly to CBK directory
  }
  return { banks: KENYA_BANKS_FALLBACK, source: 'cbk_directory' };
}

export async function initiatePaystackWithdrawalTransfer(params: {
  reference: string;
  netAmountKes: number;
  channel: 'mpesa' | 'bank';
  destination: string;
  accountName: string;
  bankCode?: string;
  reason?: string;
  deps?: PaystackRuntimeDeps;
}): Promise<{
  ok: boolean;
  nextStatus?: 'processing' | 'completed';
  providerReference?: string;
  providerStatus?: string;
  error?: string;
}> {
  const keyInfo = inspectPaystackSecretKey();
  if (!keyInfo.configured || !keyInfo.secretKey) {
    return { ok: false, error: 'Paystack secret key is not configured for Transfers.' };
  }
  if (!isPaystackTransfersEnabled()) {
    return {
      ok: false,
      error: 'Automated Paystack Transfers are disabled (PAYSTACK_TRANSFER_ENABLED is not true).',
    };
  }

  let recipientPayload: Record<string, unknown>;
  if (params.channel === 'mpesa') {
    const phoneCheck = normalizeKenyanMpesaPhone(params.destination);
    if (!phoneCheck.ok) {
      return { ok: false, error: phoneCheck.error };
    }
    recipientPayload = {
      type: 'mobile_money',
      name: params.accountName || 'Vybe Creator',
      account_number: phoneCheck.msisdn,
      bank_code: 'MPESA',
      currency: PAYSTACK_CURRENCY,
    };
  } else {
    const bankCode = String(params.bankCode || '').trim();
    const accountName = String(params.accountName || '').trim();
    if (!bankCode || !accountName) {
      return {
        ok: false,
        error: 'Kenyan bank code and account holder name are required for bank transfers.',
      };
    }
    recipientPayload = {
      type: 'kepss',
      name: accountName,
      account_number: params.destination.trim(),
      bank_code: bankCode,
      currency: PAYSTACK_CURRENCY,
    };
  }

  const fetchImpl = params.deps?.fetchFn ?? fetch;
  try {
    const recRes = await fetchImpl('https://api.paystack.co/transferrecipient', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${keyInfo.secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(recipientPayload),
      signal: AbortSignal.timeout(15_000),
    });
    const recJson = await safeParseJsonResponse<{
      status?: boolean;
      message?: string;
      data?: { recipient_code?: string };
    }>(recRes);
    const recipientCode = recJson.parsed?.data?.recipient_code;
    if (!recRes.ok || !recJson.parsed?.status || !recipientCode) {
      return {
        ok: false,
        error:
          recJson.parsed?.message ||
          `Paystack recipient creation failed (HTTP ${recRes.status}).`,
      };
    }

    const transferRes = await fetchImpl('https://api.paystack.co/transfer', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${keyInfo.secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        source: 'balance',
        amount: kesToSubunits(params.netAmountKes),
        recipient: recipientCode,
        reference: params.reference,
        currency: PAYSTACK_CURRENCY,
        reason: params.reason || `Vybe Connect Creator Earnings (${params.reference})`,
      }),
      signal: AbortSignal.timeout(15_000),
    });

    const transferJson = await safeParseJsonResponse<{
      status?: boolean;
      message?: string;
      data?: { transfer_code?: string; reference?: string; status?: string };
    }>(transferRes);
    const transferStatus = String(transferJson.parsed?.data?.status || '').toLowerCase();
    const transferCode =
      transferJson.parsed?.data?.transfer_code || transferJson.parsed?.data?.reference;

    if (!transferRes.ok || !transferJson.parsed?.status || !transferCode) {
      return {
        ok: false,
        error:
          transferJson.parsed?.message ||
          `Paystack transfer dispatch failed (HTTP ${transferRes.status}).`,
      };
    }

    // Only report 'completed' if Paystack explicitly returned 'success'; never simulate completion.
    return {
      ok: true,
      nextStatus: transferStatus === 'success' ? 'completed' : 'processing',
      providerReference: transferCode,
      providerStatus: transferStatus || 'pending',
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to reach Paystack Transfers API.',
    };
  }
}

export async function verifyPaystackTransferStatus(
  reference: string,
  deps?: PaystackRuntimeDeps
): Promise<{
  ok: boolean;
  nextStatus?: 'processing' | 'completed' | 'failed' | 'reversed';
  providerStatus?: string;
  providerReference?: string;
  error?: string;
}> {
  const keyInfo = inspectPaystackSecretKey();
  if (!keyInfo.configured || !keyInfo.secretKey) {
    return { ok: false, error: 'Paystack secret key is not configured on the server.' };
  }
  const fetchImpl = deps?.fetchFn ?? fetch;
  try {
    const res = await fetchImpl(
      `https://api.paystack.co/transfer/verify/${encodeURIComponent(reference)}`,
      {
        headers: { Authorization: `Bearer ${keyInfo.secretKey}` },
        signal: AbortSignal.timeout(15_000),
      }
    );
    const parsed = await safeParseJsonResponse<{
      status?: boolean;
      message?: string;
      data?: { status?: string; transfer_code?: string; reference?: string; reason?: string };
    }>(res);
    if (!res.ok || !parsed.parsed?.status) {
      return {
        ok: false,
        error:
          parsed.parsed?.message ||
          `Paystack transfer lookup returned HTTP ${res.status}.`,
      };
    }
    const gwStatus = String(parsed.parsed.data?.status || '').toLowerCase();
    const mapped: 'processing' | 'completed' | 'failed' | 'reversed' =
      gwStatus === 'success'
        ? 'completed'
        : gwStatus === 'reversed'
        ? 'reversed'
        : gwStatus === 'failed' || gwStatus === 'abandoned'
        ? 'failed'
        : 'processing';
    return {
      ok: true,
      nextStatus: mapped,
      providerStatus: gwStatus,
      providerReference:
        parsed.parsed.data?.transfer_code || parsed.parsed.data?.reference || reference,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Paystack transfer verification unreachable.',
    };
  }
}
