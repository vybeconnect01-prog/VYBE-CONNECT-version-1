import crypto from 'crypto';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { COIN_PACKAGES, roundCurrency2, usdToVc } from '../src/data/giftCatalogue';
import { getSafeAppOrigin, isPaystackAnyKeyValue } from './paystack';
import {
  appendWebhookLog,
  cancelUserSubscription,
  createPendingPaymentTransaction,
  ensureServerWallet,
  getEconomyConfig,
  getPaymentTransactionByGatewayOrderId,
  getPaymentTransactionByReference,
  getPayoutReceiptByRefOrId,
  getPremiumPlanConfig,
  getUserAccountByUid,
  getUserPremiumState,
  listCoinPackages,
  markPaymentTransactionStatus,
  normalizeSubscriptionPlanId,
  reconcilePaymentCreditReversal,
  transitionWithdrawalStatus,
  verifyAndCreditPaymentTransaction,
} from './store';

export const PAYPAL_CURRENCY = 'USD' as const;

export function getPayPalSubscriptionCatalog() {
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
    },
    {
      id: 'vybe_plus_annual' as const,
      name: 'VYBE PREMIUM Annual',
      priceKes: annualKes,
      priceUsd: Math.max(0.5, Math.round((annualKes / kesPerUsd) * 100) / 100),
    },
  ];
}

export type PayPalMode = 'sandbox' | 'live' | 'unconfigured';

export interface PayPalConfigInspection {
  configured: boolean;
  mode: PayPalMode;
  baseUrl: string;
  clientId?: string;
  clientSecret?: string;
  webhookId?: string;
  webhookConfigured: boolean;
  keyMismatch: boolean;
  reason?: 'ok' | 'missing' | 'paystack_key_mismatch';
}

export interface PayPalRuntimeDeps {
  fetchFn?: typeof fetch;
}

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

export function isTrustedPayPalUrl(rawUrl?: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'paypal.com' || host.endsWith('.paypal.com');
  } catch {
    return false;
  }
}

export function inspectPayPalConfig(
  env: NodeJS.ProcessEnv = process.env
): PayPalConfigInspection {
  const explicitMode = (env.PAYPAL_MODE || '').trim().toLowerCase();
  const hasSandboxOverride = Boolean(
    env.PAYPAL_SANDBOX_CLIENT_ID?.trim() && env.PAYPAL_SANDBOX_CLIENT_SECRET?.trim()
  );
  const resolvedMode: 'sandbox' | 'live' =
    explicitMode === 'live'
      ? 'live'
      : explicitMode === 'sandbox'
      ? 'sandbox'
      : env.NODE_ENV === 'production' && !hasSandboxOverride
      ? 'live'
      : 'sandbox';

  const rawClientId =
    resolvedMode === 'live'
      ? env.PAYPAL_LIVE_CLIENT_ID || env.PAYPAL_CLIENT_ID || ''
      : env.PAYPAL_SANDBOX_CLIENT_ID || env.PAYPAL_CLIENT_ID || '';
  const rawClientSecret =
    resolvedMode === 'live'
      ? env.PAYPAL_LIVE_CLIENT_SECRET || env.PAYPAL_CLIENT_SECRET || ''
      : env.PAYPAL_SANDBOX_CLIENT_SECRET || env.PAYPAL_CLIENT_SECRET || '';
  const rawWebhookId =
    resolvedMode === 'live'
      ? env.PAYPAL_LIVE_WEBHOOK_ID || env.PAYPAL_WEBHOOK_ID || ''
      : env.PAYPAL_SANDBOX_WEBHOOK_ID || env.PAYPAL_WEBHOOK_ID || '';

  const clientId = rawClientId ? stripWrappingQuotes(rawClientId) : '';
  const clientSecret = rawClientSecret ? stripWrappingQuotes(rawClientSecret) : '';
  const webhookId = rawWebhookId ? stripWrappingQuotes(rawWebhookId) : '';

  const keyMismatch =
    isPaystackAnyKeyValue(clientId) || isPaystackAnyKeyValue(clientSecret);

  const baseUrl =
    resolvedMode === 'live'
      ? 'https://api-m.paypal.com'
      : 'https://api-m.sandbox.paypal.com';

  if (keyMismatch) {
    return {
      configured: false,
      mode: 'unconfigured',
      baseUrl,
      webhookConfigured: Boolean(webhookId),
      keyMismatch: true,
      reason: 'paystack_key_mismatch',
    };
  }

  if (!clientId || !clientSecret) {
    return {
      configured: false,
      mode: 'unconfigured',
      baseUrl,
      webhookConfigured: Boolean(webhookId),
      keyMismatch: false,
      reason: 'missing',
    };
  }

  return {
    configured: true,
    mode: resolvedMode,
    baseUrl,
    clientId,
    clientSecret,
    webhookId: webhookId || undefined,
    webhookConfigured: Boolean(webhookId),
    keyMismatch: false,
    reason: 'ok',
  };
}

export function generatePayPalReference(): string {
  return `PPREF_${Date.now()}_${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

async function safeParseJson<T>(res: Response): Promise<T | null> {
  try {
    const raw = await res.text();
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function getPayPalAccessToken(
  deps?: PayPalRuntimeDeps
): Promise<{
  baseUrl: string;
  mode: 'sandbox' | 'live';
  accessToken: string;
  webhookId?: string;
} | null> {
  const cfg = inspectPayPalConfig();
  if (!cfg.configured || !cfg.clientId || !cfg.clientSecret || cfg.mode === 'unconfigured') {
    return null;
  }

  const fetchImpl = deps?.fetchFn ?? fetch;
  const basicAuth = Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString('base64');

  const res = await fetchImpl(`${cfg.baseUrl}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basicAuth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
    signal: AbortSignal.timeout(15_000),
  });

  const data = await safeParseJson<{ access_token?: string; error?: string; error_description?: string }>(
    res
  );

  if (!res.ok || !data?.access_token) {
    let mismatchHint = '';
    if (res.status === 401) {
      const otherMode: 'sandbox' | 'live' = cfg.mode === 'live' ? 'sandbox' : 'live';
      const otherBaseUrl =
        otherMode === 'live'
          ? 'https://api-m.paypal.com'
          : 'https://api-m.sandbox.paypal.com';
      try {
        const probeRes = await fetchImpl(`${otherBaseUrl}/v1/oauth2/token`, {
          method: 'POST',
          headers: {
            Authorization: `Basic ${basicAuth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: 'grant_type=client_credentials',
          signal: AbortSignal.timeout(10_000),
        });
        if (probeRes.ok) {
          mismatchHint =
            otherMode === 'sandbox'
              ? ' Detected valid PayPal SANDBOX credentials while PAYPAL_MODE is set to "live". Set PAYPAL_MODE=sandbox in Secrets for Sandbox checkout.'
              : ' Detected valid PayPal LIVE credentials while PAYPAL_MODE is set to "sandbox". Set PAYPAL_MODE=live in Secrets for Live checkout.';
        }
      } catch {
        // ignore probe failure
      }
    }

    console.error(
      '[PayPal][OAuth][Failed]',
      JSON.stringify({
        mode: cfg.mode,
        httpStatus: res.status,
        error: data?.error || 'oauth_failed',
        hasModeMismatch: Boolean(mismatchHint),
      })
    );
    throw new Error(
      res.status === 401
        ? `PayPal authentication failed in ${cfg.mode} mode against ${cfg.baseUrl} (HTTP 401).${mismatchHint || ' Verify PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET, and PAYPAL_MODE match.'}`
        : data?.error_description || 'Unable to authenticate with PayPal OAuth gateway.'
    );
  }

  return {
    baseUrl: cfg.baseUrl,
    mode: cfg.mode,
    accessToken: data.access_token,
    webhookId: cfg.webhookId,
  };
}

export async function diagnosePayPalGatewayHealth(
  deps?: PayPalRuntimeDeps
): Promise<{
  configured: boolean;
  mode: PayPalMode;
  baseUrl: string;
  webhookConfigured: boolean;
  oauthOk: boolean;
  error?: string;
}> {
  const cfg = inspectPayPalConfig();
  if (!cfg.configured) {
    return {
      configured: false,
      mode: cfg.mode,
      baseUrl: cfg.baseUrl,
      webhookConfigured: cfg.webhookConfigured,
      oauthOk: false,
      error: cfg.keyMismatch ? 'Paystack key saved in PayPal credentials.' : 'PayPal credentials missing.',
    };
  }
  try {
    const token = await getPayPalAccessToken(deps);
    return {
      configured: true,
      mode: cfg.mode,
      baseUrl: cfg.baseUrl,
      webhookConfigured: cfg.webhookConfigured,
      oauthOk: Boolean(token?.accessToken),
    };
  } catch (err) {
    return {
      configured: true,
      mode: cfg.mode,
      baseUrl: cfg.baseUrl,
      webhookConfigured: cfg.webhookConfigured,
      oauthOk: false,
      error: err instanceof Error ? err.message : 'PayPal OAuth verification failed.',
    };
  }
}

export interface CreatePayPalOrderParams {
  authUser: DecodedIdToken | undefined;
  body: {
    packageId?: string;
    kind?: 'coin_package' | 'subscription';
    customAmountUsd?: number;
    customAmountKes?: number;
  };
  origin: string;
  biometricCheck: (uid: string) => { ok: true } | { ok: false; error: string };
  deps?: PayPalRuntimeDeps;
}

export async function createPayPalCheckoutOrder(
  params: CreatePayPalOrderParams
): Promise<{ httpStatus: number; body: Record<string, unknown> }> {
  const cfg = inspectPayPalConfig();
  if (!cfg.configured) {
    return {
      httpStatus: 422,
      body: {
        success: false,
        configured: false,
        mode: cfg.mode,
        error: cfg.keyMismatch
          ? 'The keys saved in PAYPAL_CLIENT_ID / PAYPAL_CLIENT_SECRET belong to Paystack. Move them to PAYSTACK_SECRET_KEY and add real PayPal REST credentials from developer.paypal.com.'
          : 'PayPal credentials are not configured on the server. Add PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET to environment secrets to initiate PayPal checkout.',
      },
    };
  }

  const uid = params.authUser?.uid;
  if (!uid) {
    return { httpStatus: 401, body: { success: false, error: 'Authenticated user required.' } };
  }

  const bioCheck = params.biometricCheck(uid);
  if (!bioCheck.ok) {
    return {
      httpStatus: 428,
      body: { success: false, code: 'BIOMETRIC_REQUIRED', error: bioCheck.error },
    };
  }

  const { packageId, kind, customAmountUsd, customAmountKes } = params.body;
  const econCfg = getEconomyConfig();
  const kesPerUsd = Math.max(1, econCfg.kesPerUsd || 130);
  const minDepositUsd = Math.max(1, Number(econCfg.minDepositUsd ?? 1));
  const standardMaxUsd = Math.max(minDepositUsd, Number(econCfg.standardMaxDepositUsd ?? 500));
  const highValueThresholdUsd = Math.max(1, Number(econCfg.highValueDepositReviewUsd ?? 500));
  const userAccount = getUserAccountByUid(uid);
  const effectiveMaxUsd = Math.max(standardMaxUsd, Number(userAccount?.vipDepositLimitUsd ?? 0));

  let amountKes = 0;
  let amountUsd = 0;
  let baseCoins = 0;
  let bonusCoins = 0;
  let requiresReview = false;
  let resolvedPackageId = packageId;
  let description = 'VYBE CONNECT Purchase';
  let customPayload: Record<string, unknown> = { uid };

  if (kind === 'subscription') {
    const planConfig = getPremiumPlanConfig();
    if (!planConfig.enabled) {
      return {
        httpStatus: 400,
        body: { success: false, error: 'VYBE PREMIUM memberships are currently paused by the administrator.' },
      };
    }
    const normalizedPlanId = normalizeSubscriptionPlanId(packageId);
    const sub = getPayPalSubscriptionCatalog().find((s) => s.id === normalizedPlanId);
    if (!sub) {
      return { httpStatus: 400, body: { error: 'Invalid VYBE+ subscription package.' } };
    }
    resolvedPackageId = sub.id;
    amountKes = sub.priceKes;
    amountUsd = sub.priceUsd;
    description = `${sub.name} (KES ${amountKes.toLocaleString()})`;
    customPayload = {
      ...customPayload,
      kind: 'subscription',
      planId: sub.id,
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
    description = `Custom Deposit: ${baseCoins.toLocaleString()} VC ($${amountUsd.toFixed(2)} USD) via PayPal`;
    customPayload = {
      uid,
      kind: 'coin_package',
      pkg: 'custom',
      coinsVc: baseCoins,
      bonusVc: 0,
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
    description = `Purchased ${pkg.name} (${baseCoins.toLocaleString()} VC · $${amountUsd.toFixed(2)} USD) via PayPal`;
    customPayload = {
      uid,
      kind: 'coin_package',
      pkg: pkg.id,
      coinsVc: baseCoins,
      bonusVc: bonusCoins,
      usd: amountUsd,
      kes: amountKes,
    };
  }

  let appUrl = '';
  try {
    const parsedOrigin = new URL(params.origin);
    appUrl = parsedOrigin.origin;
  } catch {
    return { httpStatus: 400, body: { success: false, error: 'Invalid application return origin.' } };
  }

  try {
    const authResult = await getPayPalAccessToken(params.deps);
    if (!authResult) {
      return {
        httpStatus: 422,
        body: { success: false, configured: false, error: 'PayPal not configured.' },
      };
    }

    const reference = generatePayPalReference();
    const compactCustomObj = {
      u: uid,
      k: customPayload.kind === 'subscription' ? 's' : 'c',
      p: customPayload.planId || customPayload.pkg || packageId,
      v: Number(customPayload.coinsVc ?? 0),
      b: Number(customPayload.bonusVc ?? 0),
      m: amountKes,
    };
    let compactCustomId = JSON.stringify(compactCustomObj);
    if (compactCustomId.length > 127) {
      compactCustomId = JSON.stringify({
        u: uid.slice(0, 64),
        k: compactCustomObj.k,
        p: String(compactCustomObj.p ?? '').slice(0, 24),
      });
    }

    console.info(
      '[PayPal][CreateOrder][Request]',
      JSON.stringify({
        reference,
        mode: authResult.mode,
        uid,
        kind: kind === 'subscription' ? 'subscription' : 'coin_package',
        packageId: resolvedPackageId ?? null,
        currency: PAYPAL_CURRENCY,
        amountUsd,
        amountKes,
      })
    );

    const fetchImpl = params.deps?.fetchFn ?? fetch;
    const orderRes = await fetchImpl(`${authResult.baseUrl}/v2/checkout/orders`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${authResult.accessToken}`,
        'Content-Type': 'application/json',
        'PayPal-Request-Id': reference,
      },
      body: JSON.stringify({
        intent: 'CAPTURE',
        purchase_units: [
          {
            reference_id: reference,
            invoice_id: reference,
            description: description.slice(0, 127),
            custom_id: compactCustomId,
            amount: {
              currency_code: PAYPAL_CURRENCY,
              value: amountUsd.toFixed(2),
            },
          },
        ],
        application_context: {
          brand_name: 'VYBE CONNECT',
          shipping_preference: 'NO_SHIPPING',
          user_action: 'PAY_NOW',
          return_url: `${appUrl}/?paypal_order=1&vybe_ref=${encodeURIComponent(reference)}${
            kind === 'subscription' ? '&vybe_kind=sub' : ''
          }`,
          cancel_url: `${appUrl}/?paypal_cancel=1&vybe_ref=${encodeURIComponent(reference)}${
            kind === 'subscription' ? '&vybe_kind=sub' : ''
          }`,
        },
      }),
      signal: AbortSignal.timeout(15_000),
    });

    const orderData = await safeParseJson<{
      id?: string;
      status?: string;
      message?: string;
      details?: Array<{ issue?: string; description?: string }>;
      links?: { rel?: string; href?: string }[];
    }>(orderRes);

    const approveLink =
      orderData?.links?.find(
        (l) => l.rel?.toLowerCase() === 'approve' && isTrustedPayPalUrl(l.href)
      ) ??
      orderData?.links?.find(
        (l) => l.rel?.toLowerCase() === 'payer-action' && isTrustedPayPalUrl(l.href)
      );
    const approvalUrl = approveLink?.href?.trim();

    console.info(
      '[PayPal][CreateOrder][Response]',
      JSON.stringify({
        reference,
        httpStatus: orderRes.status,
        ok: orderRes.ok,
        orderId: orderData?.id || null,
        status: orderData?.status || null,
        hasApprovalUrl: Boolean(approvalUrl && isTrustedPayPalUrl(approvalUrl)),
      })
    );

    if (!orderRes.ok || !orderData?.id || !approvalUrl || !isTrustedPayPalUrl(approvalUrl)) {
      const detailMsg =
        orderData?.details?.[0]?.description ||
        orderData?.details?.[0]?.issue ||
        orderData?.message;
      return {
        httpStatus: 422,
        body: {
          success: false,
          configured: true,
          mode: authResult.mode,
          reference,
          error: detailMsg || 'PayPal order initialization failed.',
        },
      };
    }

    const handle = params.authUser?.email
      ? `@${params.authUser.email.split('@')[0]}`
      : `@user_${uid.slice(0, 6)}`;

    createPendingPaymentTransaction({
      uid,
      handle,
      provider: 'paypal',
      reference,
      gatewayOrderId: orderData.id,
      kind: kind === 'subscription' ? 'subscription' : 'coin_package',
      packageId: resolvedPackageId,
      amount: amountUsd,
      currency: PAYPAL_CURRENCY,
      baseCoins,
      bonusCoins,
      amountKes,
      usdAmount: amountUsd,
      requiresReview,
      description,
    });

    return {
      httpStatus: 200,
      body: {
        success: true,
        configured: true,
        mode: authResult.mode,
        orderId: orderData.id,
        reference,
        approvalUrl,
        approveUrl: approvalUrl,
        amountUsd,
        amountKes,
        currency: PAYPAL_CURRENCY,
        coinsVc: baseCoins,
        bonusVc: bonusCoins,
        requiresReview,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to reach PayPal gateway.';
    console.error('[PayPal][CreateOrder][Error]', JSON.stringify({ mode: cfg.mode, error: msg }));
    return {
      httpStatus: 422,
      body: {
        success: false,
        configured: true,
        mode: cfg.mode,
        error: msg,
      },
    };
  }
}

interface PayPalOrderPayload {
  id?: string;
  status?: string;
  name?: string;
  message?: string;
  details?: Array<{ issue?: string; description?: string }>;
  purchase_units?: {
    reference_id?: string;
    custom_id?: string;
    payments?: {
      captures?: {
        id?: string;
        amount?: { value?: string; currency_code?: string };
        custom_id?: string;
        status?: string;
      }[];
    };
  }[];
}

export async function captureAndSettlePayPalOrder(
  rawOrderId: string,
  uid: string,
  email?: string,
  deps?: PayPalRuntimeDeps
): Promise<{
  httpStatus: number;
  body: Record<string, unknown>;
}> {
  const cfg = inspectPayPalConfig();
  if (!cfg.configured) {
    return {
      httpStatus: 422,
      body: {
        configured: false,
        verified: false,
        error:
          'PayPal capture is unavailable until valid PayPal Client ID and Secret are configured.',
      },
    };
  }

  const cleanOrderId = String(rawOrderId || '').trim();
  if (!cleanOrderId || !/^[A-Za-z0-9_-]{6,64}$/.test(cleanOrderId)) {
    return {
      httpStatus: 400,
      body: { verified: false, error: 'Valid PayPal order ID is required.' },
    };
  }

  const existingTx = getPaymentTransactionByGatewayOrderId(cleanOrderId);
  if (existingTx && existingTx.uid !== uid) {
    return {
      httpStatus: 401,
      body: { verified: false, error: 'This PayPal order belongs to another user account.' },
    };
  }

  const handle = email ? `@${email.split('@')[0]}` : `@user_${uid.slice(0, 6)}`;
  if (existingTx?.processed) {
    return {
      httpStatus: 200,
      body: {
        verified: true,
        alreadyCredited: true,
        paymentStatus: 'successful',
        reference: existingTx.reference,
        orderId: cleanOrderId,
        amountKes: existingTx.amountKes,
        usdAmount: existingTx.usdAmount,
        purchasedVc: existingTx.baseCoins,
        bonusVc: existingTx.bonusCoins,
        currency: PAYPAL_CURRENCY,
        wallet: ensureServerWallet(uid, handle),
        transaction: existingTx,
      },
    };
  }

  const authResult = await getPayPalAccessToken(deps);
  if (!authResult) {
    return {
      httpStatus: 422,
      body: { configured: false, verified: false, error: 'PayPal not configured.' },
    };
  }

  const fetchImpl = deps?.fetchFn ?? fetch;
  let captureRes = await fetchImpl(
    `${authResult.baseUrl}/v2/checkout/orders/${encodeURIComponent(cleanOrderId)}/capture`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${authResult.accessToken}`,
        'Content-Type': 'application/json',
        'PayPal-Request-Id': `capture_${cleanOrderId}`,
      },
      signal: AbortSignal.timeout(15_000),
    }
  );

  let captureData = await safeParseJson<PayPalOrderPayload>(captureRes);

  // If PayPal reports ORDER_ALREADY_CAPTURED (422), fetch order details idempotently
  const alreadyCapturedIssue = captureData?.details?.some(
    (d) => d.issue === 'ORDER_ALREADY_CAPTURED'
  );
  if (captureRes.status === 422 && alreadyCapturedIssue) {
    captureRes = await fetchImpl(
      `${authResult.baseUrl}/v2/checkout/orders/${encodeURIComponent(cleanOrderId)}`,
      {
        headers: {
          Authorization: `Bearer ${authResult.accessToken}`,
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(15_000),
      }
    );
    captureData = await safeParseJson<PayPalOrderPayload>(captureRes);
  }

  const unit = captureData?.purchase_units?.[0];
  const firstCapture = unit?.payments?.captures?.[0];
  const captureStatus = firstCapture?.status || captureData?.status;

  console.info(
    '[PayPal][Capture][Response]',
    JSON.stringify({
      orderId: cleanOrderId,
      mode: authResult.mode,
      httpStatus: captureRes.status,
      orderStatus: captureData?.status || null,
      captureStatus: captureStatus || null,
    })
  );

  if (
    !captureRes.ok ||
    captureData?.status !== 'COMPLETED' ||
    (firstCapture && firstCapture.status !== 'COMPLETED')
  ) {
    const isPendingGateway =
      captureData?.status === 'PENDING' ||
      captureData?.status === 'PAYER_ACTION_REQUIRED' ||
      firstCapture?.status === 'PENDING';

    if (existingTx && !existingTx.processed && !isPendingGateway) {
      markPaymentTransactionStatus({
        reference: existingTx.reference,
        paymentStatus: 'failed',
        verificationStatus: 'failed',
        failureReason:
          captureData?.message ||
          `PayPal order status: ${captureData?.status || captureRes.status}`,
      });
    }
    return {
      httpStatus: isPendingGateway ? 202 : 400,
      body: {
        verified: false,
        pending: isPendingGateway,
        paymentStatus: isPendingGateway ? 'pending' : 'failed',
        reference: existingTx?.reference,
        error:
          captureData?.message ||
          (isPendingGateway
            ? 'PayPal capture is still pending completion. No coins credited yet.'
            : 'PayPal order not completed. No coins were credited.'),
      },
    };
  }

  const rawCustom = firstCapture?.custom_id || unit?.custom_id || '{}';
  let metadata: Record<string, unknown> = {};
  try {
    metadata = JSON.parse(rawCustom) as Record<string, unknown>;
  } catch {
    metadata = {};
  }

  const metaUid = String(metadata.u || metadata.uid || '');
  if (metaUid && metaUid !== uid) {
    return {
      httpStatus: 401,
      body: {
        verified: false,
        error: 'This PayPal order belongs to another user account.',
      },
    };
  }

  const settledCurrency = String(firstCapture?.amount?.currency_code || PAYPAL_CURRENCY).toUpperCase();
  const usdAmount = Number(firstCapture?.amount?.value ?? 0);

  if (
    !Number.isFinite(usdAmount) ||
    usdAmount <= 0 ||
    settledCurrency !== PAYPAL_CURRENCY ||
    (existingTx && Math.round(usdAmount * 100) + 1 < Math.round(existingTx.usdAmount * 100))
  ) {
    if (existingTx && !existingTx.processed) {
      markPaymentTransactionStatus({
        reference: existingTx.reference,
        paymentStatus: 'failed',
        verificationStatus: 'failed',
        failureReason: `PayPal amount/currency mismatch (${settledCurrency} ${usdAmount} vs USD ${existingTx.usdAmount})`,
      });
    }
    return {
      httpStatus: 400,
      body: {
        verified: false,
        paymentStatus: 'failed',
        error: 'PayPal capture amount or currency did not match the initialized order.',
      },
    };
  }

  const kesPerUsd = Math.max(1, getEconomyConfig().kesPerUsd || 130);
  const verifiedRef =
    existingTx?.reference ||
    unit?.reference_id ||
    (typeof metadata.r === 'string' ? metadata.r : '') ||
    `PP_${String(captureData?.id || cleanOrderId)}`;

  const pkgId =
    existingTx?.packageId ||
    (typeof metadata.p === 'string'
      ? metadata.p
      : typeof metadata.packageId === 'string'
      ? metadata.packageId
      : typeof metadata.pkg === 'string'
      ? metadata.pkg
      : '');
  const isSubscription =
    existingTx?.kind === 'subscription' || metadata.k === 's' || metadata.kind === 'subscription';
  const matchedPkg =
    listCoinPackages().find((p) => p.id === pkgId) ||
    COIN_PACKAGES.find((p) => p.id === pkgId);

  const amountKes = existingTx
    ? existingTx.amountKes
    : typeof metadata.m === 'number'
    ? metadata.m
    : matchedPkg
    ? matchedPkg.kes
    : Math.round(usdAmount * kesPerUsd);

  const purchasedVc = isSubscription
    ? 0
    : existingTx
    ? existingTx.baseCoins
    : matchedPkg
    ? matchedPkg.vc
    : pkgId === 'custom'
    ? Math.max(0, usdToVc(usdAmount, getEconomyConfig()))
    : Math.max(0, Number(metadata.v ?? metadata.coinsVc ?? 0));
  const bonusVc = isSubscription
    ? 0
    : existingTx
    ? existingTx.bonusCoins
    : matchedPkg
    ? matchedPkg.bonusVc ?? 0
    : pkgId === 'custom'
    ? 0
    : Math.max(0, Number(metadata.b ?? metadata.bonusVc ?? 0));

  const resolvedPkg = isSubscription ? normalizeSubscriptionPlanId(pkgId) : pkgId || undefined;

  const settled = verifyAndCreditPaymentTransaction({
    reference: verifiedRef,
    uid,
    handle,
    provider: 'paypal',
    kind: isSubscription ? 'subscription' : 'coin_package',
    packageId: resolvedPkg,
    baseCoins: purchasedVc,
    bonusCoins: bonusVc,
    amountKes,
    usdAmount,
    currency: settledCurrency,
    gatewayAmount: usdAmount,
    gatewayOrderId: String(captureData?.id || cleanOrderId),
  });

  return {
    httpStatus: 200,
    body: {
      verified: true,
      alreadyCredited: settled.duplicate,
      pendingReview: Boolean((settled as { pendingReview?: boolean }).pendingReview),
      requiresReview: Boolean(settled.transaction.requiresReview),
      reviewStatus: settled.transaction.reviewStatus ?? 'none',
      paymentStatus: 'successful',
      reference: verifiedRef,
      orderId: String(captureData?.id || cleanOrderId),
      amountKes,
      usdAmount,
      purchasedVc: (settled as { pendingReview?: boolean }).pendingReview ? 0 : purchasedVc,
      pendingVc: (settled as { pendingReview?: boolean }).pendingReview ? purchasedVc : 0,
      bonusVc,
      currency: settledCurrency,
      wallet: settled.wallet,
      transaction: settled.transaction,
      metadata,
      ...(isSubscription ? { premiumState: getUserPremiumState(uid) } : {}),
    },
  };
}

export interface ProcessPayPalWebhookParams {
  headers: Record<string, string | string[] | undefined>;
  rawBody: unknown;
  deps?: PayPalRuntimeDeps;
}

export async function processPayPalWebhook(
  params: ProcessPayPalWebhookParams
): Promise<{ httpStatus: number; body: Record<string, unknown> }> {
  const cfg = inspectPayPalConfig();
  if (!cfg.configured) {
    return {
      httpStatus: 500,
      body: {
        received: false,
        error: 'PayPal credentials are not configured on the server.',
      },
    };
  }
  if (!cfg.webhookId) {
    return {
      httpStatus: 500,
      body: {
        received: false,
        error: 'PAYPAL_WEBHOOK_ID is not configured on the server.',
      },
    };
  }

  if (!Buffer.isBuffer(params.rawBody) || params.rawBody.length === 0) {
    return {
      httpStatus: 400,
      body: { received: false, error: 'Raw PayPal webhook JSON payload is required.' },
    };
  }

  const readHeader = (name: string): string => {
    const val = params.headers[name.toLowerCase()];
    return Array.isArray(val) ? String(val[0] || '') : String(val || '');
  };

  const transmissionId = readHeader('paypal-transmission-id').trim();
  const transmissionTime = readHeader('paypal-transmission-time').trim();
  const certUrl = readHeader('paypal-cert-url').trim();
  const authAlgo = readHeader('paypal-auth-algo').trim();
  const transmissionSig = readHeader('paypal-transmission-sig').trim();

  if (
    !transmissionId ||
    !transmissionTime ||
    !certUrl ||
    !authAlgo ||
    !transmissionSig ||
    !isTrustedPayPalUrl(certUrl)
  ) {
    console.warn('[PayPal][Webhook][InvalidHeaders]');
    return {
      httpStatus: 401,
      body: { received: false, error: 'Missing or untrusted PayPal webhook signature headers.' },
    };
  }

  let webhookEvent: {
    id?: string;
    event_type?: string;
    resource?: {
      id?: string;
      status?: string;
      custom_id?: string;
      invoice_id?: string;
      payout_batch_id?: string;
      payout_item_id?: string;
      sender_item_id?: string;
      transaction_status?: string;
      payout_item?: { sender_item_id?: string; receiver?: string };
      amount?: { value?: string; currency_code?: string };
      supplementary_data?: { related_ids?: { order_id?: string } };
      purchase_units?: PayPalOrderPayload['purchase_units'];
    };
  };

  try {
    webhookEvent = JSON.parse(params.rawBody.toString('utf8')) as typeof webhookEvent;
  } catch {
    return { httpStatus: 400, body: { received: false, error: 'Invalid PayPal JSON payload.' } };
  }

  try {
    const authResult = await getPayPalAccessToken(params.deps);
    if (!authResult) {
      return {
        httpStatus: 500,
        body: { received: false, error: 'PayPal authentication unavailable.' },
      };
    }

    const fetchImpl = params.deps?.fetchFn ?? fetch;
    const verifyRes = await fetchImpl(
      `${authResult.baseUrl}/v1/notifications/verify-webhook-signature`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${authResult.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          auth_algo: authAlgo,
          cert_url: certUrl,
          transmission_id: transmissionId,
          transmission_sig: transmissionSig,
          transmission_time: transmissionTime,
          webhook_id: cfg.webhookId,
          webhook_event: webhookEvent,
        }),
        signal: AbortSignal.timeout(15_000),
      }
    );

    const verifyJson = await safeParseJson<{ verification_status?: string }>(verifyRes);
    if (!verifyRes.ok || verifyJson?.verification_status !== 'SUCCESS') {
      console.warn(
        '[PayPal][Webhook][SignatureRejected]',
        JSON.stringify({
          eventId: webhookEvent.id || null,
          eventType: webhookEvent.event_type || null,
          httpStatus: verifyRes.status,
          verificationStatus: verifyJson?.verification_status || null,
        })
      );
      return {
        httpStatus: 401,
        body: { received: false, error: 'PayPal webhook signature verification failed.' },
      };
    }

    const eventType = String(webhookEvent.event_type || '').trim();
    const resource = webhookEvent.resource ?? {};
    const orderId =
      resource.supplementary_data?.related_ids?.order_id ||
      (eventType.startsWith('CHECKOUT.ORDER') ? resource.id : undefined);

    const rawCustom =
      resource.custom_id ||
      resource.purchase_units?.[0]?.custom_id ||
      resource.purchase_units?.[0]?.payments?.captures?.[0]?.custom_id ||
      '{}';
    let metadata: Record<string, unknown> = {};
    try {
      metadata = JSON.parse(rawCustom) as Record<string, unknown>;
    } catch {
      metadata = {};
    }

    const invoiceRef = typeof resource.invoice_id === 'string' ? resource.invoice_id.trim() : '';
    const unitRef =
      typeof resource.purchase_units?.[0]?.reference_id === 'string'
        ? resource.purchase_units[0].reference_id.trim()
        : '';
    const metaRef = typeof metadata.r === 'string' ? metadata.r : invoiceRef || unitRef;
    const existingTx =
      (orderId ? getPaymentTransactionByGatewayOrderId(orderId) : undefined) ||
      (metaRef ? getPaymentTransactionByReference(metaRef) : undefined);

    const resolvedRef =
      existingTx?.reference || metaRef || (orderId ? `PP_${orderId}` : `PP_EVT_${webhookEvent.id || transmissionId}`);

    const webhookAmountUsd = Number(
      resource.amount?.value ??
        resource.purchase_units?.[0]?.payments?.captures?.[0]?.amount?.value ??
        existingTx?.usdAmount ??
        0
    );
    const kesPerUsd = Math.max(1, getEconomyConfig().kesPerUsd || 130);
    const resolvedKes = existingTx?.amountKes ?? Math.round(webhookAmountUsd * kesPerUsd);

    const logInserted = appendWebhookLog({
      id: `ppwh_${webhookEvent.id || transmissionId}`,
      event: eventType || 'PAYPAL_EVENT',
      reference: resolvedRef,
      status: String(resource.status || 'RECEIVED'),
      amountKes: resolvedKes,
      receivedAt: new Date().toISOString(),
    });

    if (
      eventType === 'PAYMENT.CAPTURE.COMPLETED' ||
      eventType === 'CHECKOUT.ORDER.COMPLETED' ||
      eventType === 'PAYMENT.SALE.COMPLETED'
    ) {
      const targetUid = existingTx?.uid || String(metadata.u || metadata.uid || '');
      const currency = String(
        resource.amount?.currency_code ||
          resource.purchase_units?.[0]?.payments?.captures?.[0]?.amount?.currency_code ||
          PAYPAL_CURRENCY
      ).toUpperCase();
      const resourceStatus = String(resource.status || 'COMPLETED').toUpperCase();

      if (
        targetUid &&
        resourceStatus === 'COMPLETED' &&
        Number.isFinite(webhookAmountUsd) &&
        webhookAmountUsd > 0 &&
        currency === PAYPAL_CURRENCY &&
        (!existingTx || Math.round(webhookAmountUsd * 100) + 1 >= Math.round(existingTx.usdAmount * 100))
      ) {
        const pkgId = existingTx?.packageId || (typeof metadata.p === 'string' ? metadata.p : '');
        const isSubscription = existingTx?.kind === 'subscription' || metadata.k === 's';
        const matchedPkg =
          listCoinPackages().find((p) => p.id === pkgId) ||
          COIN_PACKAGES.find((p) => p.id === pkgId);
        const purchasedVc = isSubscription
          ? 0
          : existingTx
          ? existingTx.baseCoins
          : matchedPkg
          ? matchedPkg.vc
          : pkgId === 'custom'
          ? Math.max(0, usdToVc(webhookAmountUsd, getEconomyConfig()))
          : Math.max(0, Number(metadata.v ?? 0));
        const bonusVc = isSubscription
          ? 0
          : existingTx
          ? existingTx.bonusCoins
          : matchedPkg
          ? matchedPkg.bonusVc ?? 0
          : pkgId === 'custom'
          ? 0
          : Math.max(0, Number(metadata.b ?? 0));

        verifyAndCreditPaymentTransaction({
          reference: resolvedRef,
          uid: targetUid,
          handle: `@user_${targetUid.slice(0, 6)}`,
          provider: 'paypal',
          kind: isSubscription ? 'subscription' : 'coin_package',
          packageId: isSubscription ? normalizeSubscriptionPlanId(pkgId) : pkgId || undefined,
          baseCoins: purchasedVc,
          bonusCoins: bonusVc,
          amountKes: resolvedKes,
          usdAmount: existingTx?.usdAmount ?? webhookAmountUsd,
          currency,
          gatewayAmount: webhookAmountUsd,
          gatewayOrderId: orderId,
        });
      }
    } else if (
      eventType === 'PAYMENT.CAPTURE.DENIED' ||
      eventType === 'PAYMENT.CAPTURE.DECLINED' ||
      eventType === 'CHECKOUT.ORDER.VOIDED' ||
      eventType === 'BILLING.SUBSCRIPTION.PAYMENT.FAILED'
    ) {
      if (existingTx && !existingTx.processed) {
        markPaymentTransactionStatus({
          reference: existingTx.reference,
          paymentStatus: 'failed',
          verificationStatus: 'failed',
          failureReason: `PayPal webhook ${eventType}`,
        });
      }
    } else if (
      eventType === 'BILLING.SUBSCRIPTION.CANCELLED' ||
      eventType === 'BILLING.SUBSCRIPTION.SUSPENDED'
    ) {
      const targetUid = existingTx?.uid || String(metadata.u || metadata.uid || '');
      if (targetUid) {
        cancelUserSubscription({
          uid: targetUid,
          reason: `PayPal webhook ${eventType}`,
          actorUid: 'paypal_webhook',
          actorRole: 'provider_webhook',
        });
      }
    } else if (
      eventType === 'PAYMENT.CAPTURE.REFUNDED' ||
      eventType === 'PAYMENT.CAPTURE.REVERSED' ||
      eventType === 'CUSTOMER.DISPUTE.CREATED'
    ) {
      if (existingTx) {
        reconcilePaymentCreditReversal(
          existingTx.reference,
          eventType === 'CUSTOMER.DISPUTE.CREATED' ? 'chargeback' : 'refunded'
        );
      }
    } else if (eventType.startsWith('PAYMENT.PAYOUTS-ITEM.')) {
      const itemRef = String(
        resource.payout_item?.sender_item_id ||
          resource.sender_item_id ||
          resource.payout_batch_id ||
          ''
      ).trim();
      const payoutReceipt = itemRef ? getPayoutReceiptByRefOrId(itemRef) : null;
      if (payoutReceipt) {
        const mappedStatus =
          eventType === 'PAYMENT.PAYOUTS-ITEM.SUCCEEDED'
            ? 'completed'
            : eventType === 'PAYMENT.PAYOUTS-ITEM.RETURNED' ||
              eventType === 'PAYMENT.PAYOUTS-ITEM.REFUNDED' ||
              eventType === 'PAYMENT.PAYOUTS-ITEM.UNCLAIMED'
            ? 'reversed'
            : eventType === 'PAYMENT.PAYOUTS-ITEM.FAILED' ||
              eventType === 'PAYMENT.PAYOUTS-ITEM.DENIED' ||
              eventType === 'PAYMENT.PAYOUTS-ITEM.BLOCKED' ||
              eventType === 'PAYMENT.PAYOUTS-ITEM.CANCELED'
            ? 'failed'
            : null;
        if (mappedStatus) {
          transitionWithdrawalStatus({
            idOrRef: payoutReceipt.reference,
            nextStatus: mappedStatus,
            actorUid: 'paypal_webhook',
            actorRole: 'provider_webhook',
            providerMode: 'paypal_payout',
            providerReference: String(
              resource.payout_item_id || resource.payout_batch_id || payoutReceipt.providerReference || itemRef
            ),
            providerStatus: String(resource.transaction_status || eventType),
            verifiedProviderConfirmation: true,
            note: `PayPal verified webhook ${eventType}`,
            failureReason:
              mappedStatus === 'completed' ? undefined : `PayPal reported ${eventType}`,
          });
        }
      }
    }

    console.info(
      '[PayPal][Webhook][Processed]',
      JSON.stringify({
        eventId: webhookEvent.id || null,
        eventType,
        reference: resolvedRef,
        duplicateWebhook: !logInserted,
      })
    );

    return {
      httpStatus: 200,
      body: {
        received: true,
        verified: true,
        duplicate: !logInserted,
        eventType,
        reference: resolvedRef,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'PayPal webhook processing error';
    console.error('[PayPal][Webhook][Error]', JSON.stringify({ error: msg }));
    return {
      httpStatus: 500,
      body: { received: false, error: 'Unable to verify PayPal webhook.' },
    };
  }
}

export function getSafeRedirectOrigin(req: Parameters<typeof getSafeAppOrigin>[0]): string {
  return getSafeAppOrigin(req);
}

export function isPayPalPayoutsEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return (
    String(env.PAYPAL_PAYOUTS_ENABLED || '').trim().toLowerCase() === 'true' &&
    inspectPayPalConfig(env).configured
  );
}

export async function initiatePayPalPayout(params: {
  reference: string;
  netKes: number;
  kesPerUsd: number;
  recipientEmail: string;
  note?: string;
  deps?: PayPalRuntimeDeps;
}): Promise<{
  ok: boolean;
  nextStatus?: 'processing';
  providerReference?: string;
  providerStatus?: string;
  error?: string;
}> {
  if (!isPayPalPayoutsEnabled()) {
    return {
      ok: false,
      error:
        'Automated PayPal Payouts are disabled until merchant Payouts API approval (PAYPAL_PAYOUTS_ENABLED=true).',
    };
  }
  try {
    const authResult = await getPayPalAccessToken(params.deps);
    if (!authResult) {
      return { ok: false, error: 'PayPal credentials are not configured.' };
    }
    const usdAmount = Math.max(0.5, params.netKes / Math.max(1, params.kesPerUsd));
    const fetchImpl = params.deps?.fetchFn ?? fetch;
    const res = await fetchImpl(`${authResult.baseUrl}/v1/payments/payouts`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${authResult.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sender_batch_header: {
          sender_batch_id: params.reference,
          email_subject: 'You received a Creator Earnings payout from Vybe Connect',
          email_message: `Vybe Connect payout reference ${params.reference}`,
        },
        items: [
          {
            recipient_type: 'EMAIL',
            amount: {
              value: usdAmount.toFixed(2),
              currency: PAYPAL_CURRENCY,
            },
            note: params.note || `Vybe Connect Creator Earnings (${params.reference})`,
            sender_item_id: params.reference,
            receiver: params.recipientEmail.trim(),
          },
        ],
      }),
      signal: AbortSignal.timeout(15_000),
    });

    const data = await safeParseJson<{
      name?: string;
      message?: string;
      batch_header?: { payout_batch_id?: string; batch_status?: string };
    }>(res);

    const batchId = data?.batch_header?.payout_batch_id;
    if (!res.ok || !batchId) {
      return {
        ok: false,
        error: data?.message || `PayPal Payouts API rejected request (HTTP ${res.status}).`,
      };
    }

    // PayPal Payouts settle asynchronously; wait for webhook/verify confirmation before marking 'completed'
    return {
      ok: true,
      nextStatus: 'processing',
      providerReference: batchId,
      providerStatus: String(data?.batch_header?.batch_status || 'PENDING').toLowerCase(),
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to reach PayPal Payouts gateway.',
    };
  }
}

export async function verifyPayPalPayoutBatch(
  batchId: string,
  reference: string,
  deps?: PayPalRuntimeDeps
): Promise<{
  ok: boolean;
  nextStatus?: 'processing' | 'completed' | 'failed' | 'reversed';
  providerStatus?: string;
  providerReference?: string;
  error?: string;
}> {
  try {
    const authResult = await getPayPalAccessToken(deps);
    if (!authResult) {
      return { ok: false, error: 'PayPal credentials are not configured.' };
    }
    const fetchImpl = deps?.fetchFn ?? fetch;
    const res = await fetchImpl(
      `${authResult.baseUrl}/v1/payments/payouts/${encodeURIComponent(batchId)}`,
      {
        headers: { Authorization: `Bearer ${authResult.accessToken}` },
        signal: AbortSignal.timeout(15_000),
      }
    );
    const data = await safeParseJson<{
      message?: string;
      batch_header?: { payout_batch_id?: string; batch_status?: string };
      items?: Array<{
        payout_item_id?: string;
        transaction_status?: string;
        payout_item?: { sender_item_id?: string };
      }>;
    }>(res);
    if (!res.ok) {
      return { ok: false, error: data?.message || `PayPal payout lookup returned HTTP ${res.status}.` };
    }
    const matchedItem =
      data?.items?.find((i) => i.payout_item?.sender_item_id === reference) ?? data?.items?.[0];
    const txStatus = String(
      matchedItem?.transaction_status || data?.batch_header?.batch_status || 'PENDING'
    ).toUpperCase();

    const mapped: 'processing' | 'completed' | 'failed' | 'reversed' =
      txStatus === 'SUCCESS'
        ? 'completed'
        : txStatus === 'RETURNED' || txStatus === 'REFUNDED' || txStatus === 'UNCLAIMED'
        ? 'reversed'
        : txStatus === 'DENIED' || txStatus === 'FAILED' || txStatus === 'CANCELED' || txStatus === 'BLOCKED'
        ? 'failed'
        : 'processing';

    return {
      ok: true,
      nextStatus: mapped,
      providerStatus: txStatus.toLowerCase(),
      providerReference: matchedItem?.payout_item_id || data?.batch_header?.payout_batch_id || batchId,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to query PayPal Payout status.',
    };
  }
}
