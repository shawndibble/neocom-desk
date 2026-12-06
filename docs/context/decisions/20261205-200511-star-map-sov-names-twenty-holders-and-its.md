# Scope decisions — Star Map sov names twenty holders and its legend filters

_Recorded 2026-12-05._

- **Sov holder names twenty alliances, not ten.** The ten largest keep their filled hues; the next ten reuse the same hues as hollow rings, and every other alliance stays the grey "Other alliance". Supersedes "A legend names the ten largest holders" in 20261201-150551-star-map-is-a-travel-tab-over-the.md. Striped or two-tone dots were rejected: a sov dot is about 6px across, too small for stripes to read, while filled against hollow still does. A region whose main holder is ringed takes the hue at half strength so it never reads as the filled twin.
- **The sov legend filters the map.** Each holder, Other alliance and No sov is a toggle, with Show all · Hide all, so a reader can isolate one group's footprint. A hidden holder's systems drop to the faint dot, and region tints recompute from the holders still shown. The filter is session-only and resets on a layer change; it is not put in the URL, so a shared or reopened map never arrives with half of null missing. Other layers' legends stay read-only until one has categories worth isolating.
