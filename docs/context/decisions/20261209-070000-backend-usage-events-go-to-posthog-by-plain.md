# Scope decisions — Backend usage events go to PostHog by plain fetch, named and anonymous

_Recorded 2026-12-09._

- **Cloud Functions send two typed events to PostHog: `callable_action` and `corp_book_sync_run`.** A callable carries its router group, action name, `ok` or `error` and the error code; the Corp Tax Book sync carries its run counts. Extends 20261209 (PostHog replaces Firebase Analytics) to the backend. Add a name to `ServerEvents` in `functions/src/serverAnalytics.ts` before sending a new one.
- **No ids, names or amounts, and one fixed distinct id (`server`) with no person profile.** The backend is where Character and corporation data lives, so an event is a name, an outcome and counts, never a request body or a caller.
- **A plain `fetch` to PostHog's `/capture/` endpoint, not `posthog-node`.** Two events need no SDK, queue or flush timer, and the app's deploy stays free of another dependency. A request times out after 2 s and never throws, so analytics cannot fail a callable.
- **A callable does not wait for the send; the scheduled sync does.** A callable's reply is not delayed, so an event can be lost if the instance freezes first; a count from here is a floor, not exact. The scheduled sync has no caller to keep waiting, so it awaits its one event.
- **Enabled by `POSTHOG_KEY` (and `POSTHOG_HOST`) in `functions/.env`.** The key is a public project key, so it is not a secret and no function needs a `secrets:` entry. Unset, `trackServer` does nothing. The browser's opt-out does not apply: nothing here is about a person.
