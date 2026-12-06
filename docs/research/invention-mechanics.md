# Invention mechanics: fees, durations, rigs, chance, contract data

Researched 2026-12-05 for the Invention Plan (`docs/context/decisions/20261205-155955-an-invention-plan-is-its-own-single-page.md`). Each claim names its source; **Unverified** marks the gaps.

## Job installation cost (copying = activity 5, invention = activity 8)

`fee = base × (costIndex × structureCostBonus × rigCostBonus + facilityTax + SCC + alphaTax)`

- `base = 2% × EIV`, EIV = Σ ME0 base materials × CCP adjusted price ([CCP 2014](https://www.eveonline.com/news/view/eve-industry-all-you-want-to-know)).
  - Copying uses the EIV of the blueprint's own product (the T1 item), per run.
  - Invention uses the EIV of the T2 product. A player checked this on a Vexor/Ishtar ([forum 2020](https://forums.eveonline.com/t/job-cost-of-invention-and-copy/260821)).
  - **Unverified:** whether the base is one product run for 10-run module inventions.
  - **Unverified:** whether the copy fee scales by runs × copies or by runs only.
- `costIndex` is the system's `copying` or `invention` index from ESI `/industry/systems`.
- SCC is 4% since 1 Feb 2024 ([nosygamer](https://nosygamer.blogspot.com/2024/02/another-increase-to-scc-surcharge.html)).
  - The July 2025 temporary cut to 2% applies to ME/TE research only ([CCP](https://www.eveonline.com/news/view/exploration-and-industry-balance-rework)).
  - **Unverified:** that copying uses 4%.
- Alpha clone tax: 0.25% (June 2023).
- Structure cost bonus (SDE attr 2601): Raitaru 0.97, Azbel 0.96, Sotiyo 0.95.
- Facility tax is set by the owner.
- Already in the repo:
  - `src/features/industry/inventionSources.ts` uses T1 EIV with the copying index and T2 EIV with the invention index.
  - `src/engine/industry/invention.ts` `researchJobFee` applies 2% and SCC 4%.
- Gaps in the repo:
  - Lab-rig cost reduction is not modelled.
  - Science jobs reuse the manufacturing `FACILITY_PRESETS`.
  - The copy fee covers 1 run only.

## Durations

- Base times are in the SDE, already baked into `public/data/invention.json` (`copyTime` per run, `invention.time`).
- Copy time per run is 80% of the build time.
- **Unverified (inferred):** total copy time = copyTime × runs × copies.
- Skills (SDE `public/data/skills.json`):
  - Science: −5% copy time per level.
  - Advanced Industry: −3% per level on "manufacturing and research times". **Unverified:** that it covers invention and copying.
  - Laboratory Operation: slots only.
  - No skill speeds invention.
- Implants: Zainou 'Beancounter' Science SC-801/803/805 give −1/3/5% copy time. No implant speeds invention.
- Structure time bonus (attr 2602): Raitaru 0.85, Azbel 0.80, Sotiyo 0.70. It applies to invention ([EVE Uni](https://wiki.eveuniversity.org/Invention)).

## Lab rigs (SDE attrs 2593 time, 2595 cost; security multipliers 2355/2356/2357)

| Rig                                                | Time     | Cost     |
| -------------------------------------------------- | -------- | -------- |
| M-Set Invention Accelerator I/II                   | −20/−24% | —        |
| M-Set Invention Cost Optimization I/II             | —        | −10/−12% |
| M-Set Blueprint Copy Accelerator I/II              | −20/−24% | —        |
| M-Set Blueprint Copy Cost Optimization I/II        | —        | −10/−12% |
| L-Set Invention / Blueprint Copy Optimization I/II | −20/−24% | −10/−12% |
| XL-Set Laboratory Optimization I/II                | −20/−24% | −10/−12% |

- Security multiplier: highsec ×1.0, lowsec ×1.9, nullsec ×2.1. **Unverified:** wormholes, presumed ×2.1.
- No lab rig reduces datacores (attr 2594 = 0 on all of them).

## Chance and decryptors

- `P = base × (1 + (sci1 + sci2)/30 + encryption/40) × decryptor`, capped at 1 ([EVE Uni](https://wiki.eveuniversity.org/Invention)). Already implemented.
- Base chance comes from SDE `probability`: modules/ammo 34%, frigates/destroyers 30%, cruisers/BCs 26%, battleships 22%, freighters 18%.
- An invented copy is ME 2 / TE 4. Its base runs are the SDE product `quantity` (Ishtar 1, Damage Control II 10).
- Decryptors (multiplier, ME, TE, runs):

| Decryptor              | Multiplier | ME  | TE  | Runs |
| ---------------------- | ---------- | --- | --- | ---- |
| Accelerant             | 1.2        | +2  | +10 | +1   |
| Attainment             | 1.8        | −1  | +4  | +4   |
| Augmentation           | 0.6        | −2  | +2  | +9   |
| Optimized Attainment   | 1.9        | +1  | −2  | +2   |
| Optimized Augmentation | 0.9        | +2  | 0   | +7   |
| Parity                 | 1.5        | +1  | −2  | +3   |
| Process                | 1.1        | +3  | +6  | 0    |
| Symmetry               | 1.0        | +1  | +8  | +2   |

## Comparable contract asks

- ESI contract items expose:
  - `is_blueprint_copy`
  - `runs`: remaining runs on a copy, −1 on an original
  - `material_efficiency`
  - `time_efficiency`
- Caching: the region list is cached 1800 s, items 3600 s.
- The repo already ingests the EVE Ref public-contracts archive about every 30 minutes (`functions/src/publicContractsArchive.ts`). Its rows (`BpcContractRow`) carry me, te, runs, price, isBlueprintCopy and isMultiType, so the sale panel needs no new crawl.
- Filter out `isMultiType` bundles: their price covers every item in the contract.

## Recent changes

- Feb 2024: SCC raised to 4%.
- Jul 2025: SCC cut for ME/TE research only.
- May 2026 (23.02): fees +5% only in the Exordium starter region.
- No 2024–2026 change found to the chance formula, decryptors, datacores, lab rigs or copying. **Unverified:** whether Equinox or Revenant changed anything for industry.
