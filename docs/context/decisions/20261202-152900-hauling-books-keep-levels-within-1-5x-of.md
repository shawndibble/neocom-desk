# Scope decisions — Hauling books keep levels within 1.5x of the best price and ship brotli

_Recorded 2026-12-02._

- **Each side of a station's hauling book keeps only levels within 1.5x of its best price** (sells at most 1.5x the lowest ask, buys at least the highest bid / 1.5), still capped at 30 levels. Jita's object was 4.6 MB raw / 1.23 MB gzipped (Sentry "Large HTTP payload" on `/market/hauling`); deep levels at 2-4x the best price never pay for a haul, and the Fuzzwork-down price fallback treats kept units as a floor anyway. Rules out a hard 10-level cap: `walkLadder` walks deep for large holds, and a count cap would undercount volume on cheap, deep books.
- **Books are stored brotli-compressed (`Content-Encoding: br`), `max-age=900`.** About 23% smaller than gzip for the same data. 900 s still fits the 30-minute publish cycle. With the band, Jita drops from 1.23 MB to about 0.74 MB on the wire. Serving only the types a scan needs (per-type shards or a filtering Worker) is ruled out for now: survivors span all types, and a Worker would parse the whole object per request.
