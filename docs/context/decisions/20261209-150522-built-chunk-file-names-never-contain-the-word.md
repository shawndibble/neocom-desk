# Scope decisions — Built chunk file names never contain the word miner

_Recorded 2026-12-09._

- **A built JS chunk's file name has `miner` replaced with `mnr` (`src/app/chunkFileName.ts`).** Bitdefender's Online Threat Prevention blocked `assets/bookDocs-*.js` on neocomdesk.com as `GT:JS.Application.Miner`: the chunk is plain Corp Tax Book code, and its only match is the static import of `./minerRunningAccount-*.js`. Mining is core EVE vocabulary, so source files keep `miner` names; only the emitted URL changes, and the chunk's `name` (which `src/app/lazyChunks.ts` keys on) stays as it was.
