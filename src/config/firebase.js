// Firebase Client SDK Initialization
// Supports Live Firebase Project (.env VITE_FIREBASE_*) and automatic fallback check

import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore, serverTimestamp } from 'firebase/firestore';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';

export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || ''
};

export const SUPER_ADMIN_EMAIL = (import.meta.env.VITE_SUPER_ADMIN_EMAIL || '').trim().toLowerCase();
export const RECAPTCHA_APP_CHECK_SITE_KEY = (import.meta.env.VITE_FIREBASE_RECAPTCHA_SITE_KEY || '').trim();

export const isLiveFirebaseConfigured = () => {
  const key = firebaseConfig.apiKey || '';
  const pid = firebaseConfig.projectId || '';
  return Boolean(
    key &&
    pid &&
    !key.includes('Mock') &&
    !key.includes('your_firebase') &&
    !pid.includes('your-project-id')
  );
};

export const isDemoModeAllowed = () => {
  if (isLiveFirebaseConfigured()) return false;
  return Boolean(import.meta.env?.DEV || import.meta.env?.VITE_ALLOW_DEMO === 'true');
};

let firebaseApp = null;
let firebaseAuth = null;
let db = null;
let appCheck = null;

if (isLiveFirebaseConfigured()) {
  firebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);
  if (RECAPTCHA_APP_CHECK_SITE_KEY && typeof window !== 'undefined') {
    try {
      appCheck = initializeAppCheck(firebaseApp, {
        provider: new ReCaptchaV3Provider(RECAPTCHA_APP_CHECK_SITE_KEY),
        isTokenAutoRefreshEnabled: true
      });
    } catch (err) {
      console.warn('Firebase App Check init skipped:', err?.message || err);
    }
  }
  firebaseAuth = getAuth(firebaseApp);
  db = getFirestore(firebaseApp);
}

/**
 * Returns a secondary Auth instance so Gym Owners / Super Admins can provision
 * staff or member credentials without signing out their own active session.
 */
export function getSecondaryAuth() {
  if (!isLiveFirebaseConfigured()) {
    throw new Error('Firebase is not configured.');
  }
  const SECONDARY_NAME = 'FitPulseProvisioningApp';
  const existing = getApps().find((a) => a.name === SECONDARY_NAME);
  const secondaryApp = existing || initializeApp(firebaseConfig, SECONDARY_NAME);
  return getAuth(secondaryApp);
}

export { firebaseApp, firebaseAuth, db, appCheck, serverTimestamp };
