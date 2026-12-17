import firebaseConfig from '../../firebase-applet-config.json';

export type AuthFlowMode = 'signin' | 'signup' | 'reset' | 'google';

export interface FormattedAuthError {
  code: string;
  message: string;
  isUnauthorizedDomain: boolean;
  isLocalIpAlias: boolean;
  suggestedEmailFallback: boolean;
}

export function extractFirebaseAuthCode(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const raw = (err as { code?: unknown }).code;
    if (typeof raw === 'string' && raw.trim()) {
      return raw.trim();
    }
  }
  const msg = err instanceof Error ? err.message : String(err || '');
  const match = msg.match(/\((auth\/[a-z0-9-]+)\)/i) || msg.match(/\b(auth\/[a-z0-9-]+)\b/i);
  return match ? match[1].toLowerCase() : '';
}

export function getCurrentAuthHostname(): string {
  if (typeof window !== 'undefined' && window.location?.hostname) {
    return window.location.hostname;
  }
  return '';
}

export function isLocalIpAliasHost(hostname: string): boolean {
  const clean = hostname.trim().toLowerCase();
  return clean === '127.0.0.1' || clean === '0.0.0.0' || clean === '[::1]';
}

export function validateEmailInput(email: string): string | null {
  const clean = email.trim();
  if (!clean) {
    return 'Please enter your email address.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean) || clean.length > 160) {
    return 'Please enter a valid email address.';
  }
  return null;
}

export function validatePasswordForLogin(password: string): string | null {
  if (!password) {
    return 'Please enter your password.';
  }
  if (password.length < 6) {
    return 'Password must be at least 6 characters.';
  }
  return null;
}

export function validatePasswordForRegistration(
  password: string,
  confirmPassword?: string
): string | null {
  if (!password) {
    return 'Please create a password.';
  }
  if (password.length < 8) {
    return 'New accounts require at least 8 characters.';
  }
  if (!/[a-zA-Z]/.test(password) || !/\d/.test(password)) {
    return 'Password must include at least one letter and one number.';
  }
  if (confirmPassword !== undefined && password !== confirmPassword) {
    return 'Passwords do not match.';
  }
  return null;
}

export function formatFirebaseAuthError(
  err: unknown,
  options: { hostname?: string; mode?: AuthFlowMode } = {}
): FormattedAuthError {
  const code = extractFirebaseAuthCode(err);
  const hostname = (options.hostname ?? getCurrentAuthHostname()).trim();
  const mode = options.mode ?? 'signin';
  const localIp = hostname ? isLocalIpAliasHost(hostname) : false;

  if (code === 'auth/unauthorized-domain') {
    const projectId = firebaseConfig.projectId;
    const hostLabel = hostname || 'this domain';
    const localNote = localIp
      ? ' Open the app via http://localhost instead of an IP address, or authorize this host.'
      : '';
    return {
      code,
      isUnauthorizedDomain: true,
      isLocalIpAlias: localIp,
      suggestedEmailFallback: true,
      message: `Google Sign-In is not yet authorized for "${hostLabel}". Add "${hostLabel}" in Firebase Console → ${projectId} → Authentication → Settings → Authorized domains, or sign in with Email & Password below.${localNote}`,
    };
  }

  if (code === 'auth/operation-not-allowed') {
    const methodLabel = mode === 'google' ? 'Google' : 'Email/Password';
    return {
      code,
      isUnauthorizedDomain: false,
      isLocalIpAlias: localIp,
      suggestedEmailFallback: mode === 'google',
      message: `${methodLabel} sign-in is disabled on Firebase project ${firebaseConfig.projectId}. Enable it in Firebase Console → Authentication → Sign-in method.`,
    };
  }

  if (code === 'auth/email-already-in-use') {
    return {
      code,
      isUnauthorizedDomain: false,
      isLocalIpAlias: localIp,
      suggestedEmailFallback: false,
      message: 'An account with this email already exists. Switch to Sign In or reset your password.',
    };
  }

  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return {
      code,
      isUnauthorizedDomain: false,
      isLocalIpAlias: localIp,
      suggestedEmailFallback: false,
      message:
        mode === 'reset'
          ? 'If an account exists for that email, a password reset link has been sent.'
          : 'Incorrect email or password. Check your details or use Forgot Password.',
    };
  }

  if (code === 'auth/invalid-email' || code === 'auth/missing-email') {
    return {
      code,
      isUnauthorizedDomain: false,
      isLocalIpAlias: localIp,
      suggestedEmailFallback: false,
      message: 'Please enter a valid email address.',
    };
  }

  if (code === 'auth/weak-password') {
    return {
      code,
      isUnauthorizedDomain: false,
      isLocalIpAlias: localIp,
      suggestedEmailFallback: false,
      message: 'Password is too weak. Use at least 8 characters with letters and numbers.',
    };
  }

  if (code === 'auth/missing-password') {
    return {
      code,
      isUnauthorizedDomain: false,
      isLocalIpAlias: localIp,
      suggestedEmailFallback: false,
      message: 'Please enter your password.',
    };
  }

  if (code === 'auth/too-many-requests') {
    return {
      code,
      isUnauthorizedDomain: false,
      isLocalIpAlias: localIp,
      suggestedEmailFallback: false,
      message: 'Too many attempts. Please wait a minute and try again.',
    };
  }

  if (code === 'auth/user-disabled') {
    return {
      code,
      isUnauthorizedDomain: false,
      isLocalIpAlias: localIp,
      suggestedEmailFallback: false,
      message: 'This account has been disabled. Contact vybeconnect01@gmail.com for assistance.',
    };
  }

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return {
      code,
      isUnauthorizedDomain: false,
      isLocalIpAlias: localIp,
      suggestedEmailFallback: false,
      message: 'Google Sign-In was cancelled before completion. Tap Continue with Google to try again.',
    };
  }

  if (code === 'auth/popup-blocked') {
    return {
      code,
      isUnauthorizedDomain: false,
      isLocalIpAlias: localIp,
      suggestedEmailFallback: true,
      message:
        'Your browser blocked the Google Sign-In popup. Allow popups for this site or sign in with Email & Password below.',
    };
  }

  if (code === 'auth/account-exists-with-different-credential') {
    return {
      code,
      isUnauthorizedDomain: false,
      isLocalIpAlias: localIp,
      suggestedEmailFallback: true,
      message:
        'An account already exists with this email using Email & Password. Sign in with your email and password instead.',
    };
  }

  if (code === 'auth/network-request-failed') {
    return {
      code,
      isUnauthorizedDomain: false,
      isLocalIpAlias: localIp,
      suggestedEmailFallback: false,
      message: 'Network error while contacting Firebase Authentication. Check your connection and try again.',
    };
  }

  if (code === 'auth/requires-recent-login') {
    return {
      code,
      isUnauthorizedDomain: false,
      isLocalIpAlias: localIp,
      suggestedEmailFallback: false,
      message: 'For your security, please sign out and sign back in before completing this action.',
    };
  }

  return {
    code,
    isUnauthorizedDomain: false,
    isLocalIpAlias: localIp,
    suggestedEmailFallback: false,
    message:
      err instanceof Error && err.message
        ? err.message
        : 'Unable to authenticate right now. Please try again.',
  };
}
