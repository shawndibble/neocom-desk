# Scope decisions — A Survey connection names its refinery on an unlabelled Assignment it leaves billing (issue #6768)

_Recorded 2026-12-05 · issue #6768._

- **When a live Survey connection covers an entry whose growth Assignment is unpaid, unlabelled and not a Default-System one, that Assignment takes the survey's refinery as its label** (`planSurveyRelabels`, `src/engine/miningTax/surveyConnection.ts`). This replaces the last line of `20261205-150751-the-book-names-the-refinery-it-knows-for.md`. A pilot whose corp book auto-assigned the day before the survey connected saw "refinery not recorded yet": the book could not tell two Ainsan refineries apart, and the survey that named Coesite Collector skipped the Assignment as already billing.
- **The open-day estimate row takes that label when the book cannot place the refinery** (`personal.ts`: the book's refinery name first, else the label on the pilot's own Assignment). The corp view absorbs the pilot's Assignment and shows its own estimate row, so a label on the Assignment alone never reached the row or its detail.
- **The survey must claim every ore on the Assignment.** A day that mixes ore from the surveyed moon with ore from another refinery is left unlabelled, since the label is never overwritten later.
- **The label is where the ore was mined, so the Payee does not need to match.** The book's corp Payee and the survey's Payee may be different records. Only the label changes; the Payee, rate and ore stay. An existing label is never overwritten, and two surveys that both claim the ore label nothing.
- **The corp-book row detail shows the same place as the row** (`displayPlaceLabel`, `src/features/miningTax/assignmentLabel.ts`): the Assignment label, else the open row's refinery, else "refinery not recorded yet".
