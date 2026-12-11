# Scope decisions — A built chunk never holds an unquoted miner key before an array

_Recorded 2026-12-11._

- **No emitted chunk contains `miner:[`, and the build fails if one does (`antivirusFlaggedCode` in `src/app/chunkFileName.ts`).** Bitdefender kept blocking `bookDocs-*.js` as `GT:JS.Application.Miner` after the file names were cleaned (see the decision on built chunk file names). Bisecting copies of the file under Bitdefender Total Security showed the signature is the literal text `miner:[` from the rate-scope table in `src/engine/corpTaxBook/bookDocs.ts`: a quoted key, a computed key, a `["miner", [...]]` pair or removing the entry all pass, and `minerId` and `miner:{` are fine. The table is now a `Map` built from pairs, so the minifier emits the passing shape. Source names and the stored `miner` scope value are unchanged.
