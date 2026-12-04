# Scope decisions — Star Map cost index shows every system, NPC job fee is its own layer

_Recorded 2026-12-03._

- **The Star Map's Manufacturing cost index layer colours every system ESI publishes an index for, with or without an NPC industry station.** A pilot siting their own structure needs the index wherever they could anchor it, and the old NPC-station filter greyed out most of New Eden as if it had no index. Only a system ESI leaves out (wormhole space) is the faint dot, named "No cost index". The build-there hint and the cost-index popover keep the NPC-station filter (20261025-112928): they move a plan to a facility that must exist, and no ESI endpoint lists player structures.
- **"NPC station job fee" is its own Color by layer.** It colours only systems with an NPC station that runs industry jobs, by the whole manufacturing job fee there as a share of EIV: the cost index, the SCC surcharge, the fixed NPC station tax and, in Exordium, the regional tax, all from `jobFee` with the NPC station preset. Everything else is "No NPC industry station". Its buckets start at 5%, because no NPC station fee is below the 4.25% fixed part.
- **The fee layer has no Cheaper nearby line.** That hint compares raw cost indices, so it would set an index against a fee and print an index under a fee legend; the layer's own colours already show cheaper stations nearby. On the cost index layer the hint still names only systems with an NPC industry station, so it now shows for systems without one too.
- **Reaction cost index is unchanged:** highsec stays "Highsec: no reactions".
