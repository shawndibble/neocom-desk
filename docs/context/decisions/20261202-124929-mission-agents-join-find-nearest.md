# Scope decisions — Mission agents join Find nearest (issue #6879)

_Recorded 2026-12-02 · issue #6879._

- **Mission agents leave the Star Map hold.** Decision 20261201-150551 put mission
  agents in Find nearest on hold because they need standings and faction rules.
  Standing access now exists (**Agent access**), so Find nearest gains an Agent kind:
  pick a division (Security, Distribution, Mining) and a level, and it lists the
  nearest basic agents under the Jump Basis, one row per agent, naming agent,
  corporation and station. Storyline, faction warfare, research and epic-arc agents
  stay out: they are not in the agent file.
- **Access is shown, never filtered.** Each row carries the NPC corporation modal's
  access mark for the active Character. Faction rules are not written down, so a
  hidden agent could be one the pilot can use; the list keeps every agent until
  they are. No mark while skills are unknown, signed out or standings unavailable;
  the list still shows.
- **Level 5 is offered for Security only.** The agent file has level 5 agents only
  in Security, so a Mining or Distribution level 5 search would always say none
  are reachable when none exist.
