// WebAuthn Platform Biometrics (Fingerprint / Face ID / Screen Lock) + Server-Hashed Backup PIN Client

export type BiometricPurpose = 'enroll' | 'login' | 'deposit' | 'withdrawal' | 'manage';

export interface BiometricSecurityStatus {
  enabled: boolean;
  hasPasskey: boolean;
  hasPin: boolean;
  totpEnabled?: boolean;
  failedAttempts?: number;
  lockedUntil?: string;
  credentialId?: string;
  credentialLabel?: string;
  protectLogin: boolean;
  protectDeposit: boolean;
  protectWithdrawal: boolean;
  updatedAt?: string;
}

export const DEFAULT_BIOMETRIC_STATUS: BiometricSecurityStatus = {
  enabled: false,
  hasPasskey: false,
  hasPin: false,
  totpEnabled: false,
  protectLogin: false,
  protectDeposit: false,
  protectWithdrawal: false,
};

export function isWebAuthnSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.PublicKeyCredential !== 'undefined' &&
    Boolean(navigator.credentials?.create) &&
    Boolean(navigator.credentials?.get)
  );
}

export async function isPlatformBiometricAvailable(): Promise<boolean> {
  if (!isWebAuthnSupported()) return false;
  try {
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

function bufferToBase64Url(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToUint8Array(base64url: string): Uint8Array<ArrayBuffer> {
  const padLen = (4 - (base64url.length % 4)) % 4;
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen);
  const raw = atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i++) {
    bytes[i] = raw.charCodeAt(i);
  }
  return bytes;
}

export async function fetchBiometricStatus(idToken: string): Promise<BiometricSecurityStatus> {
  const res = await fetch('/api/security/biometric/status', {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (!res.ok) return DEFAULT_BIOMETRIC_STATUS;
  const data = (await res.json()) as { status?: BiometricSecurityStatus };
  return data.status ?? DEFAULT_BIOMETRIC_STATUS;
}

export async function requestBiometricChallenge(
  idToken: string,
  purpose: BiometricPurpose
): Promise<{ challenge: string; credentialId: string | null }> {
  const res = await fetch('/api/security/biometric/challenge', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ purpose }),
  });
  const data = (await res.json()) as {
    challenge?: string;
    credentialId?: string | null;
    error?: string;
  };
  if (!res.ok || !data.challenge) {
    throw new Error(data.error || 'Unable to start biometric challenge.');
  }
  return { challenge: data.challenge, credentialId: data.credentialId ?? null };
}

export async function enrollDeviceBiometrics(params: {
  idToken: string;
  uid: string;
  email: string;
  displayName: string;
  pin?: string;
  protectLogin: boolean;
  protectDeposit: boolean;
  protectWithdrawal: boolean;
  manageProof?: string;
  preferPasskey?: boolean;
}): Promise<{ status: BiometricSecurityStatus; loginProof?: string; usedPinOnly: boolean }> {
  const {
    idToken,
    uid,
    email,
    displayName,
    pin,
    protectLogin,
    protectDeposit,
    protectWithdrawal,
    manageProof,
    preferPasskey = true,
  } = params;

  let credentialId: string | undefined;
  let clientDataJSON: string | undefined;
  let publicKeySpki: string | undefined;
  let publicKeyAlg: number | undefined;
  let credentialLabel: string | undefined;
  let usedPinOnly = false;

  if (preferPasskey && isWebAuthnSupported()) {
    try {
      const { challenge } = await requestBiometricChallenge(idToken, 'enroll');
      const userIdBytes = new TextEncoder().encode(uid.slice(0, 64));
      const rpId = window.location.hostname;
      const cred = (await navigator.credentials.create({
        publicKey: {
          challenge: base64UrlToUint8Array(challenge),
          rp: {
            name: 'VYBE CONNECT',
            id: rpId,
          },
          user: {
            id: userIdBytes,
            name: email || uid,
            displayName: displayName || 'Vybe Creator',
          },
          pubKeyCredParams: [
            { type: 'public-key', alg: -7 }, // ES256
            { type: 'public-key', alg: -257 }, // RS256
          ],
          authenticatorSelection: {
            authenticatorAttachment: 'platform',
            userVerification: 'required',
            residentKey: 'preferred',
          },
          timeout: 60000,
          attestation: 'none',
        },
      })) as PublicKeyCredential | null;

      if (cred) {
        const resp = cred.response as AuthenticatorAttestationResponse;
        credentialId = cred.id || bufferToBase64Url(cred.rawId);
        clientDataJSON = bufferToBase64Url(resp.clientDataJSON);
        const spkiBuf = typeof resp.getPublicKey === 'function' ? resp.getPublicKey() : null;
        if (spkiBuf) {
          const spkiBytes = new Uint8Array(spkiBuf);
          let spkiBin = '';
          for (let i = 0; i < spkiBytes.byteLength; i += 1) {
            spkiBin += String.fromCharCode(spkiBytes[i]);
          }
          publicKeySpki = btoa(spkiBin);
          publicKeyAlg =
            typeof resp.getPublicKeyAlgorithm === 'function'
              ? resp.getPublicKeyAlgorithm()
              : -7;
        }
        const ua = navigator.userAgent || '';
        credentialLabel = /iPhone|iPad|Mac/i.test(ua)
          ? 'Face ID / Touch ID'
          : /Android|Samsung/i.test(ua)
          ? 'Android Fingerprint / Biometrics'
          : 'Windows Hello / Device Biometrics';
      }
    } catch (err) {
      if (!pin?.trim()) {
        const msg = err instanceof Error ? err.message : '';
        if (
          msg.toLowerCase().includes('not enabled') ||
          msg.toLowerCase().includes('not allowed') ||
          msg.toLowerCase().includes('frame')
        ) {
          throw new Error(
            'Device biometric prompt was blocked in this embedded frame. Add a 6-digit Security PIN below so protection works everywhere, or open in a full browser tab for Fingerprint/Face ID.'
          );
        }
        throw new Error(msg || 'Biometric registration cancelled.');
      }
      usedPinOnly = true;
    }
  } else {
    usedPinOnly = true;
  }

  const res = await fetch('/api/security/biometric/enroll', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
      ...(manageProof ? { 'X-Biometric-Proof': manageProof } : {}),
    },
    body: JSON.stringify({
      credentialId,
      credentialLabel,
      clientDataJSON,
      publicKeySpki,
      publicKeyAlg,
      rpId: window.location.hostname,
      pin: pin?.trim() || undefined,
      protectLogin,
      protectDeposit,
      protectWithdrawal,
    }),
  });
  const data = (await res.json()) as {
    status?: BiometricSecurityStatus;
    loginProof?: string;
    error?: string;
  };
  if (!res.ok || !data.status) {
    throw new Error(data.error || 'Failed to save biometric security settings.');
  }
  return { status: data.status, loginProof: data.loginProof, usedPinOnly };
}

export async function verifyWithDevicePasskey(
  idToken: string,
  purpose: BiometricPurpose
): Promise<string> {
  if (!isWebAuthnSupported()) {
    throw new Error('Device biometrics are not supported in this browser.');
  }
  const { challenge, credentialId } = await requestBiometricChallenge(idToken, purpose);
  const assertion = (await navigator.credentials.get({
    publicKey: {
      challenge: base64UrlToUint8Array(challenge),
      rpId: window.location.hostname,
      ...(credentialId
        ? {
            allowCredentials: [
              {
                id: base64UrlToUint8Array(credentialId),
                type: 'public-key',
              },
            ],
          }
        : {}),
      userVerification: 'required',
      timeout: 60000,
    },
  })) as PublicKeyCredential | null;

  if (!assertion) {
    throw new Error('Biometric verification was cancelled.');
  }

  const resp = assertion.response as AuthenticatorAssertionResponse;
  const res = await fetch('/api/security/biometric/verify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      purpose,
      credentialId: assertion.id || bufferToBase64Url(assertion.rawId),
      clientDataJSON: bufferToBase64Url(resp.clientDataJSON),
      authenticatorData: bufferToBase64Url(resp.authenticatorData),
      signature: bufferToBase64Url(resp.signature),
    }),
  });
  const data = (await res.json()) as { biometricProof?: string; error?: string };
  if (!res.ok || !data.biometricProof) {
    throw new Error(data.error || 'Biometric verification failed.');
  }
  return data.biometricProof;
}

export async function verifyWithBackupPin(
  idToken: string,
  purpose: BiometricPurpose,
  pin: string
): Promise<string> {
  const res = await fetch('/api/security/biometric/verify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ purpose, pin: pin.trim() }),
  });
  const data = (await res.json()) as { biometricProof?: string; error?: string };
  if (!res.ok || !data.biometricProof) {
    throw new Error(data.error || 'Incorrect 6-digit Security PIN.');
  }
  return data.biometricProof;
}

export async function verifyWithTotpCode(
  idToken: string,
  purpose: BiometricPurpose,
  totpCode: string
): Promise<string> {
  const res = await fetch('/api/security/biometric/verify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ purpose, totpCode: totpCode.trim() }),
  });
  const data = (await res.json()) as { biometricProof?: string; error?: string };
  if (!res.ok || !data.biometricProof) {
    throw new Error(data.error || 'Incorrect 2FA or recovery code.');
  }
  return data.biometricProof;
}

export async function setupTotp2fa(
  idToken: string,
  manageProof?: string
): Promise<{ secret: string; otpauthUri: string; recoveryCodes: string[] }> {
  const res = await fetch('/api/security/2fa/setup', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
      ...(manageProof ? { 'X-Biometric-Proof': manageProof } : {}),
    },
  });
  const data = (await res.json()) as {
    secret?: string;
    otpauthUri?: string;
    recoveryCodes?: string[];
    error?: string;
  };
  if (!res.ok || !data.secret || !data.otpauthUri) {
    throw new Error(data.error || 'Unable to start 2FA setup.');
  }
  return {
    secret: data.secret,
    otpauthUri: data.otpauthUri,
    recoveryCodes: data.recoveryCodes || [],
  };
}

export async function enableTotp2fa(
  idToken: string,
  code: string
): Promise<{ status: BiometricSecurityStatus; loginProof?: string }> {
  const res = await fetch('/api/security/2fa/enable', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ code: code.trim() }),
  });
  const data = (await res.json()) as {
    status?: BiometricSecurityStatus;
    loginProof?: string;
    error?: string;
  };
  if (!res.ok || !data.status) {
    throw new Error(data.error || 'Invalid 2FA verification code.');
  }
  return { status: data.status, loginProof: data.loginProof };
}

export async function disableTotp2fa(
  idToken: string,
  options: { manageProof?: string; code?: string }
): Promise<BiometricSecurityStatus> {
  const res = await fetch('/api/security/2fa/disable', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
      ...(options.manageProof ? { 'X-Biometric-Proof': options.manageProof } : {}),
    },
    body: JSON.stringify({ code: options.code?.trim() }),
  });
  const data = (await res.json()) as { status?: BiometricSecurityStatus; error?: string };
  if (!res.ok || !data.status) {
    throw new Error(data.error || 'Failed to disable 2FA.');
  }
  return data.status;
}

export async function updateBiometricPreferences(
  idToken: string,
  prefs: {
    enabled?: boolean;
    protectLogin?: boolean;
    protectDeposit?: boolean;
    protectWithdrawal?: boolean;
  },
  manageProof?: string
): Promise<BiometricSecurityStatus> {
  const res = await fetch('/api/security/biometric/preferences', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
      ...(manageProof ? { 'X-Biometric-Proof': manageProof } : {}),
    },
    body: JSON.stringify(prefs),
  });
  const data = (await res.json()) as { status?: BiometricSecurityStatus; error?: string };
  if (!res.ok || !data.status) {
    throw new Error(data.error || 'Failed to update biometric security preferences.');
  }
  return data.status;
}
