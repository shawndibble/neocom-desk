# Sync backend setup (one-time)

The app itself stays on GitHub Pages. Firebase hosts only the sync backend:
Firestore (editable data: Skill Plans, Build Plans + `sync.`-prefixed
settings) and one Cloud Function (`mintFirebaseToken`) that exchanges a
verified EVE access token for a Firebase custom token (uid
`char:{characterId}`, custom claim `ownerHash`). EVE refresh tokens never
reach Firebase (ADR 0001).

## Prerequisites

- Firebase project `neocom-desk` (already referenced by `.firebaserc` and
  `.env` `VITE_FIREBASE_*`).
- **Blaze (pay-as-you-go) plan** — required to deploy Cloud Functions v2.
  Hobby-scale usage stays inside the free quotas, but the plan must be Blaze.
- Firebase Authentication initialized once (Build → Authentication → Get
  started). No sign-in provider needs enabling: custom-token sign-in works
  out of the box.
- Firestore database created (Build → Firestore → Create database,
  production mode; rules are deployed below).
- Node 24 locally (functions runtime is `nodejs24`).

## Function configuration (required)

The function only accepts EVE access tokens minted for **this** application.
Every EVE token carries the generic `"EVE Online"` audience, so without this
check a token from _any_ third-party EVE app would be accepted.

Set `EVE_CLIENT_ID` to the app's EVE application client ID(s). It's
comma-separated: dev (`localhost` callback) and prod (GitHub Pages callback)
are separate EVE application registrations, but both point at this one
deployed function, so it must accept either. Cloud Functions v2 loads it from
a dotenv file in `functions/`:

```sh
# functions/.env  (picked up by firebase deploy and the emulator)
EVE_CLIENT_ID=<dev client_id>,<prod client_id>
```

The dev value matches `VITE_EVE_CLIENT_ID` in the root `.env`; the prod value
matches the `VITE_EVE_CLIENT_ID` GitHub Actions repo variable that the deploy
workflow builds with.

The function **fails closed**: it throws at cold start (and deployment fails)
when `EVE_CLIENT_ID` is missing, instead of silently accepting any EVE app's
tokens. The callable is also capped at `maxInstances: 5` — hobby-scale abuse
ceiling.

Optional hardening (not enabled): Firebase **App Check** can additionally
require that callable requests come from the deployed web app. It needs
console setup (reCAPTCHA/attestation provider + client SDK wiring) before
enforcement, otherwise it locks everyone out — leave it off until that is
done deliberately.

## Commands

```sh
npm install -g firebase-tools   # or use npx firebase-tools
firebase login
cd <repo root>

# install + verify the function locally first
npm --prefix functions install
npm --prefix functions test
npm --prefix functions run typecheck

# deploy the callable function + Firestore rules/indexes
firebase deploy --only functions,firestore
```

`firebase deploy --only functions` runs the predeploy TypeScript build
automatically. To deploy rules alone: `firebase deploy --only firestore:rules`.

### Functions are routers, not one per action

`functions/src/index.ts` deploys 14 functions: five routers (`communityCall`,
`corpTaxBookCall`, `alertsCall`, `vettingCall`, `fleetCall`), `mintFirebaseToken`, `mutamarketEstimate`,
the scheduled jobs and the triggers. Every other "callable" (`editCorpTaxBookCallable`, `fileSrpClaimCallable`,
`registerDevice`, and so on) is an **action** registered on a router and called from
the client with `callRouted` (`src/sync/routedCallable.ts`). A deploy has a per-minute
mutation quota, so a new callable is a `communityAction` / `corpTaxBookAction` /
`vettingAction` registration in `index.ts`, or an entry of the alerts or fleet action table
(`alertsActions.ts`, `fleetActions.ts`: each entry names its `auth` posture, and the group says whether
its calls stamp book versions), never a new `export const`.
`functions/src/deployedFunctions.test.ts` fails if one is added without review.

When a deploy finds functions on the project that the source no longer exports (the old
per-name callables), it asks to delete them. Answer yes. If it hits a 429, rerun it, or
delete in batches: `firebase functions:delete a b c --region us-central1 --force`.

### Fleet ops

`fleetCall` serves every Fleet Op action. One of them, the public link read, needs no
session. A change goes out with:

```sh
firebase deploy --only functions:fleetCall,functions:dailyHousekeeping,functions:communityCall,functions:corpTaxBookCall,firestore:rules,firestore:indexes
```

`dailyHousekeeping` deletes expired attendance, and the Community and Corp Tax Book
routers delete a deleted owner's ops.

### Vetting has its own router, deployed by hand

`vettingCall` serves every vetting action (`functions/src/vettingStore.ts`). It is a router of
its own because some of its actions are public: an applicant has no Neocom Desk session, so
those prove the caller by the EVE access token or the review key in the request, not by
Firebase auth. Nothing deploys it automatically. A change to vetting goes out with:

```sh
firebase deploy --only functions:vettingCall,functions:dailyHousekeeping,firestore:rules
```

`dailyHousekeeping` carries the vetting retention sweep. The rules close `vetting`,
`vettingReviews` (and its `inputs`) and `vettingThrottle` under `corps/{id}` to every client;
deploy them before or with the function, never after. The sweep's collection-group index on
`vettingReviews.expiresAt` is in `firestore.indexes.json`
(`firebase deploy --only firestore:indexes`); until it is deployed the sweep falls back to a
per-corporation scan. The same sweep deletes stale `vettingThrottle` counters with a
collection-group query on `windowStart`, which needs its own `COLLECTION_GROUP` field override
there and falls back the same way without it.

`vettingCall` also sends the `vettingShared` push (ADR 0027): when a report is shared and the
corp's `notifyReviewers` setting is on, the submit action pushes to the devices of that
corporation's known reviewers that enabled the event. It is sent from inside the action, so
there is no trigger to deploy and no secret to set (FCM through the Admin SDK). The reviewers
are those the overview saw holding the role in the last 30 days, kept (with the EVE account
each was on, so a report is never pushed to its own pilot's other character) in
`corps/{id}/vetting/reviewers`, which the existing `vetting` rule already closes. The push names
no pilot, goes to at most 50 reviewers (the most recently seen) and holds the submit up for at
most 3 seconds; one that fails or runs out of time is logged and the report is shared regardless.

`syncCorpTaxBooks` sends the `corpTaxBookSyncStopped` push (ADR 0027) the same way: when a run
stops a corporation's Automatic sync for any reason but the book being turned off, it pushes to
the devices that enabled the event of the book's editors (`corps/{id}/officers` docs that may
edit, checked in the last 30 days) and of the holder, unless the holder lost the role or left the
corporation. FCM through the Admin SDK again, so redeploying `syncCorpTaxBooks` is all it needs.
At most 25 editors; the run waits at most 5 seconds for them, and a push that fails or runs out
of time is logged and the stop stands regardless.

### Index exemptions are a one-way-ish deploy

`firestore.indexes.json`'s `fieldOverrides` exempt every field of every synced
collection group from automatic indexing and re-enable only `ownerHash` — the
one field the client ever filters on (issue #583). Deploying them
(`firebase deploy --only firestore:indexes`) **deletes** the single-field
indexes they turn off; reverting rebuilds those from scratch, taking time
proportional to the stored data. So treat that deploy as deliberate, and
afterwards confirm a real sync still pulls (the failure mode is a
`failed-precondition` on the `ownerHash` query, which looks exactly like a
missing composite index). Adding a `where`/`orderBy` on any other synced
field means re-enabling that field here first.

## What to verify afterwards

1. **Function exists**: Firebase console → Functions shows `mintFirebaseToken`
   (v2 callable, us-central1, runtime nodejs24).
2. **Token exchange works**: from the running app (signed into a character),
   trigger a sync; Authentication → Users should show a uid like
   `char:94832766`.
3. **Rules are live**: Firestore → Rules shows the deployed
   `firestore.rules` (reads/writes only under
   `/characters/{uid}/plans|buildPlans|settings` for
   `request.auth.uid == uid`; single-doc `get`/`update` additionally require
   the doc's `ownerHash` to match the token claim, while `list` is uid-only —
   the client always queries `where('ownerHash', '==', <hash>)`). The Rules
   Playground can simulate: a get of `/characters/char:1/plans/x` as uid
   `char:2` must be denied.
4. **Data flows**: create a Skill Plan on device A, sync, then sync on
   device B logged into the same character — the plan appears. Deleting a
   plan leaves a `deleted: true` tombstone doc that disappears after 30 days.
   Build Plans behave identically under `/characters/{uid}/buildPlans`.

## Client model (for reference)

- One Firebase session per app instance; the client signs in **as the active
  character** and re-authenticates on character switch
  (`ensureSignedIn(characterId)` in `src/sync/syncAuth.ts`).
- Same character on another device → same uid → same docs (cross-device sync).
- If a character's ownerHash changes (character sold), the client wipes its
  local plans for that character before syncing, and Firestore rules stop the
  new owner from reading the previous owner's docs.
- UI must delete Skill Plans via `markPlanDeleted()` and Build Plans via
  `markBuildPlanDeleted()` (both record the tombstone that propagates the
  delete), and write synced settings via `setSyncedSetting()`.

## Environment overrides (tests only)

`EVE_JWKS_URL`, `EVE_ISSUER`, `EVE_AUDIENCE` override the verification
defaults (`https://login.eveonline.com/oauth/jwks`, issuer
`https://login.eveonline.com` or `login.eveonline.com`, audience
`EVE Online`). Do not set these in production. `EVE_CLIENT_ID` is different:
it is **required** in every environment (see "Function configuration").
