/**
 * Cross-device sync configuration.
 *
 * The Firebase web config is public by design: it identifies the project, and access is protected
 * by Firestore security rules (firebase/firestore.rules) and API-key restrictions in Google Cloud.
 * `measurementId` (Google Analytics) is intentionally omitted: the extension has no analytics.
 */
export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyBvWoDasn2UYD7Lh-HkuxgX-JHzNzyT31U',
  authDomain: 'progress-tracker-prod-apps.firebaseapp.com',
  projectId: 'progress-tracker-prod-apps',
  storageBucket: 'progress-tracker-prod-apps.firebasestorage.app',
  messagingSenderId: '569090635532',
  appId: '1:569090635532:web:187dfb5b804026b5213b29',
} as const;

/** Email-link landing page (Firebase Hosting) that hands the sign-in link to the extension. */
export const SIGNIN_LANDING_URL = 'https://progress-tracker-prod-apps.web.app/auth/finish';
export const SIGNIN_LANDING_ORIGIN = 'https://progress-tracker-prod-apps.web.app';

/** Published extension IDs (the landing page tries each). */
export const EXTENSION_IDS = {
  chrome: 'dmehnpaobpcgaombbpfnkljcfcchjkie',
  edge: 'kikpdgmgbcdkjeibplnpnpkjfegmenon',
} as const;
