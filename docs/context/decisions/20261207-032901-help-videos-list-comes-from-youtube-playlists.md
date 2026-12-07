# Scope decisions — Help videos list comes from YouTube playlists

_Recorded 2026-12-07._

- **Help › Videos lists the @neocomdesk YouTube playlists, so a new upload shows up without a release.** An hourly GitHub Actions job (`public-data-help-videos.yml`) publishes `help-videos/videos.json` to R2. A public playlist whose description has an `App order: <n>` line is a Help section, ordered by `n` and titled by its `App name:` line or its title. A video in it is listed only while it is public, so unlisted page clips and scheduled uploads never show. A video's in-app name is its description's `App name:` line, else the curated name for that video id, else its YouTube title; its summary is the `App summary:` line, else the curated summary, else none. The app keeps the curated `VIDEO_GROUPS` list as the fallback when the file is missing or broken. The Login list and the page play buttons stay curated in `videoCatalog.ts`: they are chosen per page, not per upload.
