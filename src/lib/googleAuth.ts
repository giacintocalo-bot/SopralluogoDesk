import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const GMAIL_SCOPES = [
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/gmail.compose',
];

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of GMAIL_SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({ prompt: 'select_account' });

let isSigningIn = false;
// Strictly in-memory token cache (never stored in localStorage / sessionStorage)
let cachedAccessToken: string | null = null;

export function initGoogleAuth(
  onAuthSuccess: (user: User, token: string) => void,
  onAuthFailure: () => void,
): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (user && cachedAccessToken) {
      onAuthSuccess(user, cachedAccessToken);
    } else if (!isSigningIn) {
      cachedAccessToken = null;
      onAuthFailure();
    }
  });
}

export async function signInWithGoogle(): Promise<{ user: User; accessToken: string }> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Impossibile ottenere il token di accesso Google per Gmail.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export function getGoogleAccessToken(): string | null {
  return cachedAccessToken;
}

export function clearGoogleAccessToken(): void {
  cachedAccessToken = null;
}

export async function signOutGoogle(): Promise<void> {
  await auth.signOut();
  cachedAccessToken = null;
}

/**
 * Rileva se l'app è in esecuzione dentro una WebView Android o Capacitor,
 * dove Google blocca l'accesso OAuth web (errore 403 disallowed_useragent).
 */
export function isAndroidWebView(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const hasCapacitor = Boolean(
    (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.() ??
      (window as unknown as { Capacitor?: unknown }).Capacitor,
  );
  const isAndroidWv = /Android/i.test(ua) && /; wv\)/i.test(ua);
  return hasCapacitor || isAndroidWv;
}

export function buildMailtoHref(params: {
  to?: string;
  cc?: string;
  subject?: string;
  body?: string;
}): string {
  const cleanAddr = (raw?: string) =>
    (raw || '')
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .join(',');

  const to = cleanAddr(params.to);
  const queryParts: string[] = [];
  const cc = cleanAddr(params.cc);
  if (cc) queryParts.push(`cc=${encodeURIComponent(cc)}`);
  if (params.subject) queryParts.push(`subject=${encodeURIComponent(params.subject)}`);
  if (params.body) queryParts.push(`body=${encodeURIComponent(params.body)}`);

  const qs = queryParts.length > 0 ? `?${queryParts.join('&')}` : '';
  return `mailto:${to}${qs}`;
}

