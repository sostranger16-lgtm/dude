import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { requestGoogleAccessTokenDirect } from './googleIdentity.ts';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const GOOGLE_OAUTH_CLIENT_ID = firebaseConfig.oAuthClientId || '';

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/documents',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/presentations',
  'https://www.googleapis.com/auth/drive.file',
];

const basicGoogleProvider = new GoogleAuthProvider();
basicGoogleProvider.setCustomParameters({ prompt: 'select_account' });

const workspaceGoogleProvider = new GoogleAuthProvider();
workspaceGoogleProvider.setCustomParameters({ prompt: 'consent select_account' });
for (const scope of WORKSPACE_SCOPES) {
  workspaceGoogleProvider.addScope(scope);
}

// Cache Workspace OAuth access token strictly in memory (never localStorage/sessionStorage)
let cachedWorkspaceToken: string | null = null;

export function getWorkspaceAccessToken(): string | null {
  return cachedWorkspaceToken;
}

export function clearWorkspaceAccessToken(): void {
  cachedWorkspaceToken = null;
}

onAuthStateChanged(auth, (user) => {
  if (!user) {
    cachedWorkspaceToken = null;
  }
});

export function getFriendlyAuthError(error: unknown): { message: string; code: string } {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';
  const rawMessage = error instanceof Error ? error.message : String(error);

  switch (code) {
    case 'auth/popup-blocked':
      return {
        code,
        message:
          'Pop-up was blocked by the browser. Use the embedded "Sign in with Google" button above, click "Direct Google OAuth", or open the app in a new tab.',
      };
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return {
        code,
        message:
          'The sign-in pop-up closed before finishing. Try the embedded Google Sign-In button, Direct Google OAuth, or open the app in a new tab.',
      };
    case 'auth/unauthorized-domain':
      return {
        code,
        message: `Pop-up sign-in hit a domain restriction for ${window.location.hostname}. Try the embedded Google Sign-In button or Direct Google OAuth instead.`,
      };
    case 'auth/operation-not-allowed':
      return {
        code,
        message:
          'This sign-in method is currently disabled on the auth backend. Please use one of the Google Sign-In options on the Google tab.',
      };
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return {
        code,
        message: 'Invalid email or password. Please check your credentials and try again.',
      };
    case 'auth/email-already-in-use':
      return {
        code,
        message: 'An account with this email already exists. Switch to Sign In instead.',
      };
    case 'auth/weak-password':
      return {
        code,
        message: 'Password must be at least 6 characters long.',
      };
    default:
      return {
        code,
        message: code ? `${rawMessage} (${code})` : rawMessage || 'Authentication failed. Please try again.',
      };
  }
}

// Method A: Sign in with a Google ID Token from Google Identity Services (FedCM / Embedded Button / One Tap)
export async function signInWithGoogleIdToken(idToken: string): Promise<User> {
  const credential = GoogleAuthProvider.credential(idToken);
  const result = await signInWithCredential(auth, credential);
  return result.user;
}

// Method B: Sign in via Google Identity Services OAuth 2.0 Token Client (bypasses Firebase popup handler)
export async function signInWithGoogleDirectOAuth(): Promise<{ user: User; accessToken: string }> {
  const accessToken = await requestGoogleAccessTokenDirect(
    GOOGLE_OAUTH_CLIENT_ID,
    ['openid', 'email', 'profile'],
    'select_account'
  );
  const credential = GoogleAuthProvider.credential(null, accessToken);
  const result = await signInWithCredential(auth, credential);
  return { user: result.user, accessToken };
}

// Method C: Standard Firebase Google Sign-In Pop-up
export async function signInWithGoogleBasic(): Promise<{ user: User; accessToken: string | null }> {
  const result = await signInWithPopup(auth, basicGoogleProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (credential?.accessToken) {
    cachedWorkspaceToken = credential.accessToken;
  }
  return { user: result.user, accessToken: cachedWorkspaceToken };
}

// Method D: Firebase Redirect Sign-In
export async function signInWithGoogleRedirect(): Promise<void> {
  await signInWithRedirect(auth, basicGoogleProvider);
}

export async function checkGoogleRedirectResult(): Promise<User | null> {
  const result = await getRedirectResult(auth);
  if (!result) return null;
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (credential?.accessToken) {
    cachedWorkspaceToken = credential.accessToken;
  }
  return result.user;
}

export async function signInWithGoogleWorkspace(): Promise<{ user: User | null; accessToken: string | null }> {
  try {
    const result = await signInWithPopup(auth, workspaceGoogleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (credential?.accessToken) {
      cachedWorkspaceToken = credential.accessToken;
    }
    return { user: result.user, accessToken: cachedWorkspaceToken };
  } catch (err) {
    // Fallback to Google Identity Services direct OAuth token client if Firebase popup fails
    if (GOOGLE_OAUTH_CLIENT_ID) {
      const accessToken = await requestGoogleAccessTokenDirect(
        GOOGLE_OAUTH_CLIENT_ID,
        WORKSPACE_SCOPES,
        'consent select_account'
      );
      cachedWorkspaceToken = accessToken;
      if (!auth.currentUser) {
        const credential = GoogleAuthProvider.credential(null, accessToken);
        const credRes = await signInWithCredential(auth, credential);
        return { user: credRes.user, accessToken };
      }
      return { user: auth.currentUser, accessToken };
    }
    throw err;
  }
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return cred.user;
}

export async function registerWithEmail(
  fullName: string,
  email: string,
  password: string
): Promise<User> {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (fullName.trim()) {
    await updateProfile(cred.user, { displayName: fullName.trim().slice(0, 120) });
  }
  await sendEmailVerification(cred.user);
  return cred.user;
}

export async function resendVerificationEmail(): Promise<void> {
  if (!auth.currentUser) throw new Error('No signed-in user.');
  await sendEmailVerification(auth.currentUser);
}

export async function sendResetPasswordEmail(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function signOutUser(): Promise<void> {
  cachedWorkspaceToken = null;
  if (typeof window !== 'undefined' && window.google?.accounts?.id) {
    try {
      window.google.accounts.id.disableAutoSelect();
    } catch {
      // ignore if GIS not initialized
    }
  }
  await signOut(auth);
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in with your Google or email account first.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}

export async function testFirestoreConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

testFirestoreConnection();
