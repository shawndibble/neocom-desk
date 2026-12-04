# Scope decisions — Colony, mail and calendar-event alerts land on their subject (issue #7030)

_Recorded 2026-12-04 · issue #7030._

- **The extractor, mail and calendar-event alerts are subject-routed.** Each fire already carries its planet, mail or event id, and Planetary Industry (`?colony=`), Mail (`?open=&owner=`) and Calendar (`?open=`) already open one item from a link. Supersedes the exclusion of these kinds in `20260908-123516-an-alert-lands-on-its-row-not-just.md`, which held because a colony was not addressable then. Subject-less rows still land on the page.
- **A missing subject is harmless.** A deleted mail, past event or removed colony opens the page with no error: the pages ignore an id that matches nothing.
- **A push click follows the stored subject.** The alert row stores `subjectId` from the fire. A closed-app push is built from the same fire in the poller, and a push without a subject lands on the page as before.
