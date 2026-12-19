# Scope decisions — Languages: AI-translated catalogues, browser detection, English-only server copy

_Recorded 2026-12-19._

- **Eight languages ship: en, de, fr, ru, ja, ko, es, zh.** Chinese is Simplified only (the zh locale file). The catalogues for the other seven were written by AI agents and reviewed by a second AI pass in context. No human has checked them. Wording the reviewers flagged as unclear stays as is until a native speaker rules on it.
- **The language is chosen at boot, not from Dexie.** The saved choice lives in localStorage (`neocom.language`), because it is needed before the first render. With no saved choice, the first supported language in `navigator.languages` wins, else English. The Settings picker offers "Automatic (browser)" plus each language that has a locale file.
- **English stays English in four places.** Server push copy (`pollDomains/copy`, shared with `functions/`, which has no stored locale), in-game mail text, chat messages and developer errors. Translating them needs a stored per-user language first.
- **`en.json` is the source.** `src/i18n/localeParity.ts` fails the build if another locale has an empty value or changes a `{{token}}`, `$t(...)` or tag. Plural forms follow each language's `Intl.PluralRules` categories. `_zero` forms are kept because i18next honours them in every language.
- **A plural key is never a two-way switch.** ja, ko and zh have only `other`, so the wallet fold choice uses plain option keys.
- **Known limits, not fixed here.** Some sentences are built from fragments around inputs or numbers (buyback pay line, `*.unit` suffixes, `stackAffix` words). They read stiffly in some languages. The fix is whole-sentence keys, one feature at a time.
- **A missing or stale key is not a CI failure.** i18next falls back to English, and a hard failure would block every PR that adds, renames or removes English text until seven translations are updated. `compareLocale` still lists missing and extra keys; they get translated and pruned in a follow-up batch.
