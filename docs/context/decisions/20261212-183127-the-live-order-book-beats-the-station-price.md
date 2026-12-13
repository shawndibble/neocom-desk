# Scope decisions — The live order book beats the station price summary

_Recorded 2026-12-12._

- **An open order's station price comes from the live region order book when we have it.** The book is cached for 5 minutes and the station price summary for 15. A live rival replaces the summary price. A complete live book with no rival clears one the summary reported. A truncated book with no rival proves nothing, so the summary stands.
