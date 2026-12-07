# Scope decisions — Work-through only queues orders in the system the character is in

_Recorded 2026-12-07._

- **The work-through queue skips an order whose system is not the owning character's current system.** An order can only be changed in game from where its character is, so queueing a Jita order while the pilot sits in Amarr is a dead step. The table still lists every order. The rule is same system, not the Daytrading skill's range: the skill level is not modelled. An order or character whose system is unknown stays in the queue, so a missing location scope never empties it. The location is read once when the page loads, not polled, so the queue does not shift under the order being worked. A player-structure order's system comes from the structure lookup. The queue stays empty until the characters' locations have loaded, so it does not shrink under the pilot.
