# Scope decisions — Dec 2026 ticket review rulings: Calendar, palette, share links, second views, public routes

_Recorded 2026-12-03 · issues #6965, #6973, #6977, #6981, #6983, #6985, #6987, #7023, #7024, #7025._

The owner reviewed every ticket of the 2026-12-03 `/add-missing-features` run one at a time. These are the rulings that outlive the tickets.

- **The Calendar holds planning timers, not short cooldowns.** A remap comes once a year and matters only inside a Skill Plan, which already shows it; jump fatigue lasts hours and starts while the pilot is in the game; jump clone ready already has an alert and a widget. Rules out a Calendar clock or Coming Up row for jump clone ready, jump fatigue clear or remap available, and a remap-available alert (#6981, closed). Narrows "the Calendar merges every clock" in `20260907-123312` to clocks worth planning around.
- **The command palette does not list individual Skill Plans, Build Plans, Fittings, contracts, open orders or mail.** A pilot can hold hundreds of each, their names clash with ships and market items, and their own pages already search them. Settings fields by name are in (#6983, narrowed to that).
- **No share links for Build Plans or Skill Plans, and no image cards.** Build Plans: too few players build in groups outside Communities, which already share blueprints (#6965). Skill Plans: the game client and Communities already share them (#6977). Fit "Copy as image": a screenshot already does the job (#6973). The fitting, appraisal and D-scan share links stay, and Communities sharing in `20261012-174819` stands.
- **No "Yours" second views.** They repeat facts that live on their own pages, the item window is already busy, and the Star Map panel and Assets already answer "what do I have here". Rules out a "Yours" tab in Show info (#6985) and a "Yours here" section in Place Info for a station (#6987).
- **Contacts stay read-only.** Rules out a contacts-write scope and "copy this contact to my other Characters".
- **Two approved exceptions to "every real route requires a Character".** (a) A logged-out paste on the front page that routes to the existing public fitting and appraisal share pages, with the public appraisal gaining a hub pick and a percent rate (#7023). (b) A public read-only Star Map link with public layers only (#7024). No other logged-out tool is implied.
- **A daily static aggregate of the public killmail archive is not the kill-feed category rejected in #5643.** One scheduled read per day feeding a "destroyed per day" series on Price History is allowed (#7025). Live feeds, pollers, kill alerts and location reads stay rejected.
- **Assets keeps no hub picker of its own.** `20261121-093336` stands. Rules out a hub picker in the ore decision dialog.
