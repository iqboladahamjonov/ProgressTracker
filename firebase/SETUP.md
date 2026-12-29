# Firebase setup for cross-device sync

Project: **`progress-tracker-prod-apps`** · Firestore location: **eur3 (Europe)** · Sign-in page: `https://progress-tracker-prod-apps.web.app/auth/finish`

The extension's Firebase web config is in `apps/extension/src/sync/config.ts`. It's public by design. Security comes from the Firestore rules in this folder and the API-key restrictions below, and all synced content is end-to-end encrypted.

## 1. One-time console setup

Done already:
- [x] Create the project (Spark plan).
- [x] **Authentication → Sign-in method:** enable **Email/Password**, then **Email link (passwordless sign-in)**.
- [x] **Firestore Database:** create in **production mode**, location **eur3**.

Also done (29 Dec 2026):
- [x] **Authentication → Settings → Authorized domains:** check that `progress-tracker-prod-apps.web.app` and `progress-tracker-prod-apps.firebaseapp.com` are listed (they're added by default).
- [x] **Authentication → Settings → User actions:** turn on **Email enumeration protection**.
- [x] **Authentication → Templates → Email address sign-in:** optionally set the sender name to "Progress Tracker".
- [x] **Restrict the API key:**
  1. In [Google Cloud console](https://console.cloud.google.com/apis/credentials?project=progress-tracker-prod-apps), go to **APIs & Services → Credentials** and open the **Browser key (auto created by Firebase)**.
  2. Under **API restrictions**, choose **Restrict key** and allow only:
     - **Identity Toolkit API**
     - **Token Service API**
     - **Cloud Firestore API**
  3. Leave **Application restrictions** at **None**. Browser extensions don't send a website referrer, so a referrer restriction would block sign-in.
  4. Verified on 29 Dec 2026: the key works for Identity Toolkit and is refused (403) by other APIs, e.g. Remote Config.
- [x] **Optional:** Project settings → Integrations → **Google Analytics → Unlink**. The extension doesn't use Analytics.

## 2. Deploy the rules and the sign-in page

You need Node.js. Run from the repository root:

```bash
cd firebase
npx -y firebase-tools@latest login                      # opens a browser: sign in with the Google account that owns the project
npx -y firebase-tools@latest deploy --only firestore:rules,firestore:indexes,hosting --project progress-tracker-prod-apps
```

Then check:
- https://progress-tracker-prod-apps.web.app shows the small "Progress Tracker" page;
- https://progress-tracker-prod-apps.web.app/auth/finish says "This page only works with a sign-in link…";
- **Firestore → Rules** in the console shows the deployed rules.

Redeploy after changing `firestore.rules` or anything in `hosting/`. Nothing else in the repository needs deploying; the extension itself is published through the stores.

## 3. Rules tests (optional, needs Java 21+)

```bash
cd firebase
npm install
npm run test:rules        # starts the Firestore emulator and runs test/rules.test.mjs
```

## 4. Limits and costs to watch

On the free Spark plan:
- **Firestore:** 50,000 reads, 20,000 writes and 20,000 deletes per day.
- **Authentication:** email-link sign-ins are limited per day (see the Usage tab).

The extension pulls about once a minute only while a view is open, and every 15 minutes otherwise. One query per pull counts as at least one read.

If usage gets close to the limits (Firebase console → Usage and billing), switch to the pay-as-you-go **Blaze** plan and set a budget alert.

## What's stored

| Path | Fields | Contents |
|---|---|---|
| `users/{uid}` | `passphrase`, `recovery`, `keyCheck`, `createdAt` | The data key, wrapped (encrypted) by the passphrase and by the recovery key |
| `users/{uid}/records/{rid}` | `iv`, `ct`, `deleted`, `updatedAt`, `deviceId`, `serverAt` | One encrypted bar, focus history or settings record. `rid` is an HMAC, not the bar key |

Firebase Authentication also stores the user's email address.
