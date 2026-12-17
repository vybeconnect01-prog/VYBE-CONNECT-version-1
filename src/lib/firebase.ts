import { initializeApp } from 'firebase/app';
import {
  type Auth,
  browserLocalPersistence,
  browserPopupRedirectResolver,
  browserSessionPersistence,
  getAuth,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  User,
} from 'firebase/auth';
import {
  disableNetwork,
  doc,
  enableNetwork,
  type Firestore,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  setLogLevel,
} from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';
import { isFirestoreOfflineError } from './firestoreError';

const app = initializeApp(firebaseConfig);
const firestoreDatabaseId = (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId;

function createResilientFirestore(): Firestore {
  const settings = { experimentalAutoDetectLongPolling: true };
  try {
    return firestoreDatabaseId
      ? initializeFirestore(app, settings, firestoreDatabaseId)
      : initializeFirestore(app, settings);
  } catch {
    return firestoreDatabaseId ? getFirestore(app, firestoreDatabaseId) : getFirestore(app);
  }
}

function createPersistentAuth(): Auth {
  if (typeof window === 'undefined') {
    return getAuth(app);
  }
  try {
    return initializeAuth(app, {
      persistence: [
        indexedDBLocalPersistence,
        browserLocalPersistence,
        browserSessionPersistence,
      ],
      popupRedirectResolver: browserPopupRedirectResolver,
    });
  } catch {
    return getAuth(app);
  }
}

export const db = createResilientFirestore();
// Keep internal SDK stream retry warnings quiet so structured handleFirestoreError logs stay clear.
setLogLevel('silent');
export const auth = createPersistentAuth();
export const storage = getStorage(app);

let persistenceInitPromise: Promise<void> | null = null;

export async function ensureAuthPersistence(): Promise<void> {
  if (typeof window === 'undefined') return;
  if (!persistenceInitPromise) {
    persistenceInitPromise = (async () => {
      try {
        await setPersistence(auth, indexedDBLocalPersistence);
        return;
      } catch {
        // Fallback to localStorage persistence if IndexedDB is blocked
      }
      try {
        await setPersistence(auth, browserLocalPersistence);
      } catch {
        // Keep initialized persistence fallback
      }
    })();
  }
  await persistenceInitPromise;
}

export const GOOGLE_WORKSPACE_SCOPES: string[] = [
  'https://www.googleapis.com/auth/calendar',
  'https://www.googleapis.com/auth/calendar.acls',
  'https://www.googleapis.com/auth/calendar.acls.readonly',
  'https://www.googleapis.com/auth/calendar.app.created',
  'https://www.googleapis.com/auth/calendar.calendarlist',
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
  'https://www.googleapis.com/auth/calendar.calendars',
  'https://www.googleapis.com/auth/calendar.calendars.readonly',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.events.freebusy',
  'https://www.googleapis.com/auth/calendar.events.owned',
  'https://www.googleapis.com/auth/calendar.events.owned.readonly',
  'https://www.googleapis.com/auth/calendar.events.public.readonly',
  'https://www.googleapis.com/auth/calendar.events.readonly',
  'https://www.googleapis.com/auth/calendar.freebusy',
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/calendar.settings.readonly',
  'https://www.googleapis.com/auth/meetings.space.created',
  'https://www.googleapis.com/auth/meetings.space.readonly',
  'https://www.googleapis.com/auth/meetings.space.settings',
  'https://www.googleapis.com/auth/contacts',
  'https://www.googleapis.com/auth/contacts.other.readonly',
  'https://www.googleapis.com/auth/contacts.readonly',
  'https://www.googleapis.com/auth/directory.readonly',
  'https://www.googleapis.com/auth/user.addresses.read',
  'https://www.googleapis.com/auth/user.birthday.read',
  'https://www.googleapis.com/auth/user.emails.read',
  'https://www.googleapis.com/auth/user.gender.read',
  'https://www.googleapis.com/auth/user.organization.read',
  'https://www.googleapis.com/auth/user.phonenumbers.read',
];

export const googleAuthProvider = new GoogleAuthProvider();
for (const scope of GOOGLE_WORKSPACE_SCOPES) {
  googleAuthProvider.addScope(scope);
}

export function createGoogleSignInProvider(loginHint?: string): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.addScope('email');
  provider.addScope('profile');
  provider.setCustomParameters({
    prompt: 'select_account',
    ...(loginHint && loginHint.includes('@') ? { login_hint: loginHint.trim() } : {}),
  });
  return provider;
}

export function createPhoneEmailAuthProvider(loginHint?: string): GoogleAuthProvider {
  return createGoogleSignInProvider(loginHint);
}

// Strict in-memory Google Workspace OAuth access token cache (never stored in Web Storage).
let cachedWorkspaceAccessToken: string | null = null;
let isWorkspaceSigningIn = false;

export function setWorkspaceAccessToken(token: string | null): void {
  cachedWorkspaceAccessToken = token;
}

export function getWorkspaceAccessToken(): string | null {
  return cachedWorkspaceAccessToken;
}

export function clearWorkspaceAccessToken(): void {
  cachedWorkspaceAccessToken = null;
}

export function initWorkspaceAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
): () => void {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedWorkspaceAccessToken) {
        onAuthSuccess?.(user, cachedWorkspaceAccessToken);
      } else if (!isWorkspaceSigningIn) {
        cachedWorkspaceAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedWorkspaceAccessToken = null;
      onAuthFailure?.();
    }
  });
}

export async function connectGoogleWorkspace(): Promise<{
  user: User;
  accessToken: string;
}> {
  try {
    isWorkspaceSigningIn = true;
    await ensureAuthPersistence();
    const result = await signInWithPopup(auth, googleAuthProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error(
        'Google Workspace permissions were not granted. Please click "Sign in with Google" and allow access.'
      );
    }
    cachedWorkspaceAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedWorkspaceAccessToken };
  } finally {
    isWorkspaceSigningIn = false;
  }
}

let firestoreReachable = true;
let firestoreNetworkPaused = false;
let connectionProbePromise: Promise<boolean> | null = null;

export function isFirestoreReachable(): boolean {
  return firestoreReachable;
}

async function pauseFirestoreNetwork(): Promise<void> {
  firestoreReachable = false;
  if (firestoreNetworkPaused) return;
  firestoreNetworkPaused = true;
  try {
    await disableNetwork(db);
  } catch {
    // Ignore disableNetwork race
  }
}

async function resumeFirestoreNetwork(): Promise<void> {
  if (!firestoreNetworkPaused) return;
  firestoreNetworkPaused = false;
  try {
    await enableNetwork(db);
  } catch {
    // Ignore enableNetwork race
  }
}

export async function ensureFirestoreAuthTokenReady(
  targetUser: User | null = auth.currentUser
): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    await pauseFirestoreNetwork();
    return false;
  }
  try {
    await auth.authStateReady();
  } catch {
    // Continue to active user check
  }
  const activeUser = targetUser ?? auth.currentUser;
  if (!activeUser) {
    return true;
  }
  try {
    await activeUser.getIdToken();
    return true;
  } catch (error) {
    if (isFirestoreOfflineError(error)) {
      await pauseFirestoreNetwork();
      return false;
    }
    return true;
  }
}

export async function testFirestoreConnection(): Promise<boolean> {
  if (connectionProbePromise) {
    return connectionProbePromise;
  }
  connectionProbePromise = (async () => {
    try {
      const authReadyForNet = await ensureFirestoreAuthTokenReady();
      if (!authReadyForNet) {
        return false;
      }
      await resumeFirestoreNetwork();
      await getDocFromServer(doc(db, 'test', 'connection'));
      firestoreReachable = true;
      return true;
    } catch (error) {
      if (isFirestoreOfflineError(error)) {
        await pauseFirestoreNetwork();
        return false;
      }
      firestoreReachable = true;
      return true;
    } finally {
      connectionProbePromise = null;
    }
  })();
  return connectionProbePromise;
}

if (typeof window !== 'undefined') {
  window.addEventListener('offline', () => {
    void pauseFirestoreNetwork();
  });
  window.addEventListener('online', () => {
    void testFirestoreConnection();
  });
}

void testFirestoreConnection();
