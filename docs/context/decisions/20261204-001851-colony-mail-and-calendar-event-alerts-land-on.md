# Scope decisions — Colony, mail and calendar-event alerts land on their subject (issue #7030)

_Recorded 2026-12-04 · issue #7030._

- **The extractor, mail and calendar-event alerts are subject-routed.** Each fire already carries its planet, mail or event id, and Planetary Industry (`?colony=`), Mail (`?open=&owner=`) and Calendar (`?open=`) already open one item from a link. Supersedes the exclusion of these kinds in `20260908-123516-an-alert-lands-on-its-row-not-just.md`, which held because a colony was not addressable then. Subject-less rows still land on the page.
- **A missing subject is harmless.** A deleted mail, past event or removed colony opens the page with no error: the pages ignore an id that matches nothing.
- **Push click.** These five kinds are fired by the client poller, not the server push handler. `fireDelivery` stores and sends `subjectId` for them, so an OS notification click and the Alerts panel row land the same. Server-pushed kinds are unchanged.
