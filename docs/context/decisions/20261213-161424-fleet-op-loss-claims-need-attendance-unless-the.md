# Scope decisions — Fleet Op loss claims need attendance unless the creator adds them

_Recorded 2026-12-13._

- **A pilot files a loss only if tracking saw them on the op.** A Sign-up alone is not enough, and the server enforces it. The loss must fall in the op's time (5 minutes of slack) and be filed within the claim window. A loss inside a recorded tracking gap is the one exception: a pilot tracking never saw may claim it if they signed up, attended or are in the op's audience, and the claim is flagged. Ops that reimburse losses share their gap times with every viewer so the form can be offered.
- **The op's creator can add any pilot's loss.** The victim is read from the killmail. None of the filing rules apply; what would have refused it shows as a flag, and the claim is marked as added by the creator.
- **Terms are priced by the corp SRP engine, with one addition.** A percent rule may carry its own percentage (rule sets saved before this did), which corp's "pay corp percent" cannot.
- **The doctrine option is set on the rule set, not per hull.** Rule sets outlive ops, so they cannot point at one op's fits. A match means the exact modules and rigs of one of the op's fits. It is checked on the creator's device and only changes the suggestion; the creator still decides.
