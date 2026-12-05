# Decisions

Decisions agreed with Kirill. Agents do not reopen them silently: propose a change in an issue labeled
`needs-decision`. Source: the planning document of 2026-12-04, where Kirill marked each decision.

| ID | Decision | Status |
| --- | --- | --- |
| D-01 | Plazas are dropped. Candidate venues for a stop come from the venue registry and map lookups within a radius of the stop. | Accepted 2026-12-04 |
| D-02 | v2 lives in a new repository, `tripsheet`. v1 (`gtldd-parse`) stays as a read-only reference. | Accepted 2026-12-04 |
| D-03 | Stack: TypeScript in the browser (Vite, React, Vitest). No server. | Accepted 2026-12-04 |
| D-04 | The repository is public; the site is hosted on GitHub Pages; real data never enters the repository. | Accepted 2026-12-04 |
| D-05 | Rules get new topic IDs (`SEG-01`, `CLS-03`…). v1 stage and task numbers are kept in a mapping table (docs/spec/LEGACY_MAP.md). | Accepted 2026-12-04 |
| D-06 | In-app AI: start with the subscription bridge (copy a question pack into Claude, paste the JSON answer back) and the user's own Anthropic API key. Add WebMCP when Chrome ships it. | Accepted 2026-12-04 |
| D-07 | Pull requests auto-merge once CI and the Feature gate are green and the reviewer has approved. | Accepted 2026-12-04 |
| D-08 | Security audit weekly, plus a security review of PRs that touch rendering, storage, network, the AI assistant or dependencies. | Accepted 2026-12-04 |
| D-09 | Extra sources now, not later. Dashcam GPS (70mai A810S): importer as soon as Kirill provides sample files. Amazon Flex: no data source; the user marks a series of trips as Amazon Flex in bulk, and the app suggests the series from visits to the Flex station. | Accepted 2026-12-04, changed by Kirill |
| D-10 | Geocoding and venue lookup use OpenStreetMap services by default, within their usage policies. Google Places with the user's own key is optional. | Accepted 2026-12-04 |
| D-11 | Golden datasets derived from real data live in a separate private repository, `tripsheet-fixtures`. CI reads it with a read-only token. This public repository holds only synthetic fixtures. | Accepted 2026-12-04 (Kirill created the repository) |
| D-12 | Three data layers: immutable raw sources, a persistent vault (expensive data: user labels, geocoding cache, venue registry, answers, settings) and a disposable working database. Only the vault needs migrations. | Accepted 2026-12-04 |
| D-13 | Browser storage: official SQLite WASM build on OPFS with the `opfs-sahpool` VFS (works without COOP/COEP headers, which GitHub Pages cannot set). | Accepted 2026-12-04 |
| D-14 | Map: MapLibre GL with OpenFreeMap tiles (no key, no request limits). | Accepted 2026-12-04 |
| D-15 | Preserving user answers across development is not a goal until phase 5. Expensive data (labels, caches) goes to the vault from day one. | Accepted 2026-12-04 |
| D-16 | Name: Tripsheet, repository `tripsheet`. Trip sheets are one of the record types the IRS regulation accepts as adequate records (26 CFR 1.274-5T). The name describes the output, so it stays right as data sources change. | Accepted 2026-12-04 |
| D-17 | License: MIT. Anyone may use, change and redistribute the code; it comes without warranty. | Accepted 2026-12-04 |
| D-18 | The repository uses SHA-256 object IDs (GitHub public preview since 2026-12-03), chosen by Kirill. Hashes are 64 hex characters. If a tool fails on them, report it in an issue instead of working around it. | Accepted 2026-12-04 |
| D-19 | Dashcam data always takes priority for a drive trip's distance where the dashcam recorded the trip (about 0.97 of the odometer on real data, against about 0.85 for Timeline). Google's distance is still checked against it, and a clear discrepancy that GPS inaccuracy cannot explain goes to review. Timeline still gives stops, activities and trip boundaries. Rules: DIST-07, SRC-06. | Accepted 2026-12-04 (issue #6) |
| D-20 | English only in the repository and on GitHub: files, commits, branches, issues, pull requests, comments and labels. Russian only in chat with Kirill. CI rejects Cyrillic in tracked files and in pull request titles and descriptions. | Accepted 2026-12-04 |

## Why D-11

Shifting or rotating coordinates keeps the shape of every track, and shapes can be matched back to the
road network, which reveals home and work. So "anonymized" real tracks are still personal data. They
stay out of a public repository. Unit tests use small invented scenarios instead.

## Open questions for Kirill

- UI language: English (as v1 and as the IRS export) or Russian. A Russian UI would need an exception
  to D-20 and scripts/check-english.sh.
- Amazon Flex tax treatment: which Flex trips are deductible (for example the drive to the station),
  to mirror the DoorDash commute rules.
