# Scope decisions — The live order book beats the station price summary

_Recorded 2026-12-12._

- **An open order's station price comes from the live region order book when we have it.** The Order Book is cached for 5 minutes and the Price Aggregate for 15, and a refresh drops both. A live rival replaces the Price Aggregate. A complete live book with no rival clears one the Price Aggregate reported. A truncated book proves nothing about what it left out, so the better of the two prices stands. A player structure has no Price Aggregate, so its station price comes from the structure book alone.
