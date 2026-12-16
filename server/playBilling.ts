/**
 * Google Play Billing (Coming Soon)
 *
 * Integration is prepared architecturally for future Android TWA / Google Play Billing
 * purchase verification, renewal sync, and refund handling, but is disabled until
 * Google Play Developer Console billing credentials are configured.
 *
 * No Google Play service account credentials or startup checks are required.
 */

export const GOOGLE_PLAY_BILLING_COMING_SOON = true;

export interface GooglePlayConfigInspection {
  enabled: boolean;
  configured: boolean;
  comingSoon: boolean;
  packageName: string;
  reason: 'coming_soon' | 'disabled';
}

export interface PlayBillingRuntimeDeps {
  fetchFn?: typeof fetch;
}

export function inspectGooglePlayConfig(
  env: NodeJS.ProcessEnv = process.env
): GooglePlayConfigInspection {
  const packageName = String(env.GOOGLE_PLAY_PACKAGE_NAME || '').trim();
  return {
    enabled: false,
    configured: false,
    comingSoon: GOOGLE_PLAY_BILLING_COMING_SOON,
    packageName,
    reason: 'coming_soon',
  };
}

export async function verifyGooglePlaySubscriptionPurchase(_params: {
  uid: string;
  handle: string;
  sku?: string;
  purchaseToken: string;
  orderId?: string;
  deps?: PlayBillingRuntimeDeps;
}): Promise<{ httpStatus: number; body: Record<string, unknown> }> {
  return {
    httpStatus: 503,
    body: {
      verified: false,
      enabled: false,
      configured: false,
      comingSoon: true,
      error:
        'Google Play Billing is Coming Soon. Please complete your purchase using PayPal (preferred) or Paystack.',
    },
  };
}
