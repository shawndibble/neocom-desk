# Deep links

User goal: an outside tool (a chat bot, a stream overlay, a Discord message) builds a link to one item from its EVE ids alone, by template, and anyone who clicks it sees that item, logged in or not. No Share Link is minted and nothing is stored: the URL carries everything.

Production base `https://neocomdesk.com`, develop `https://dev.neocomdesk.com`. Every link below opens for a **Visitor** (no Character added): the routes are outside `RequireCharacter`, or marked `visitor` in `ROUTE_REQUIREMENTS` (`src/app/routeScopes.ts`), or are the `?info=` layer, which `InfoModals` mounts over every route (`src/app/App.tsx`). Data comes from public ESI, zKillboard, Fuzzwork and the SDE, never a token.

## URL templates

| Item                                  | Template                                                          | Opens                                                                                     |
| ------------------------------------- | ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Killmail                              | `/?info=killmail-<killmailId>-<hash>`                             | Killmail dialog (ESI `GET /killmails/{id}/{hash}`)                                        |
| Killmail, id only                     | `/?info=killmail-<killmailId>`                                    | Same; the hash is looked up on zKillboard first                                           |
| Item (any type: ship, module, ore)    | `/?info=type-<typeId>`                                            | Item Detail: Info (description, skills, Made from, Used in, fitting, resistances), Market |
| Character / corporation / alliance    | `/?info=character-<id>`, `corporation-<id>`, `alliance-<id>`      | Show Info (public info, zKillboard figures, employment)                                   |
| Faction                               | `/?info=faction-<factionId>`                                      | Show Info                                                                                 |
| Skill                                 | `/?info=skill-<typeId>`                                           | Skill Detail                                                                              |
| System / region / station / structure | `/?info=place-<id>`                                               | Place info (system security, region)                                                      |
| Ship fit from ship DNA                | `/share/fitting?fit=<url-encoded DNA>`                            | Shared fitting view at all skills V, e.g. `fit=587%3A2873%3B1%3A484%3B3%3A%3A`            |
| Ship fit from EFT text                | `/share/fitting?fit=<url-encoded EFT block>`                      | Same                                                                                      |
| Ship fit of a killmail's victim       | `/share/fitting?fit=<url-encoded zKillboard or ESI killmail URL>` | Same                                                                                      |
| Ship fit from a Fitting Share Code    | `/share/fitting?f=<code>`                                         | Same (the canonical form `?fit=` redirects to)                                            |
| Market order book                     | `/market/browser?type=<typeId>&hub=<hub>`                         | Market Browser at a Trade Hub: `jita`, `amarr`, `dodixie`, `rens`, `hek`                  |
| Market order book, by region          | `/market/browser?type=<typeId>&region=<regionId>`                 | Market Browser over one region (`region=all` for every region)                            |
| Market price history                  | `/market/browser?type=<typeId>&hub=<hub>&browser.itemTab=history` | Price history tab                                                                         |
| Industry: build cost and profit       | `/industry?product=<productTypeId>`                               | Opens the viewer's Build Plan for that product, creating one if they have none            |

`?info=` works on any path, so `/market/browser?type=34&info=type-34` is valid too. On `/` it is carried through the redirect: a Visitor lands on the landing page with the dialog open, a signed-in pilot on Overview with it open (`Root`, `src/app/App.tsx`). Closing the dialog leaves the page under it.

`?fit=` takes anything the Fittings loader reads (`loadFittingFromText`): EFT, ship DNA, a zKillboard or ESI killmail URL, an EVE Workbench fit URL, an eveship.fit URL or a Neocom Desk fitting URL. It is turned into a Fitting Share Code and the address is replaced with `?f=<code>` (`FittingTextRedirect`, `src/routes/FittingShared.tsx`). Text that is no fit shows "This link isn't valid". A signed-in pilot goes on into the fitting editor, as with `?f=`.

`/industry?product=` writes a Build Plan into the viewer's own data (a Visitor's stays on their device). A second click reuses the plan. For a read-only look at what an item is made from, `/?info=type-<typeId>` shows Made from.

## News

The app has no news or patch-notes page. Link `https://www.eveonline.com/news` (and its articles) directly.

## Not covered

- Wars, contracts and a character's killboard have no deep link of their own; Show Info on the character, corporation or alliance is the nearest.
- A killmail link without its hash depends on zKillboard knowing the kill.

## Tests assert

- `src/app/App.test.tsx`: `/?info=` survives the redirect to `/login` (signed out) and to `/overview` (signed in).
- `src/routes/FittingShared.test.tsx`: `?fit=` opens the fit and replaces the address with its `?f=` code; text that is no fit is an invalid link; a failed read offers Try again; a pilot with a Character goes into the editor.
- `src/features/fittings/fittingShareCodeFromText.test.ts`: fit text becomes a Fitting Share Code; a code stays a code; non-fit or oversized text gives none.
- `src/lib/entityInfo.test.ts`: the `?info=` grammar.
