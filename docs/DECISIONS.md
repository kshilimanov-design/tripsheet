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
| D-19 | The dashcam track always takes priority over Google where it exists, for a trip's distance and for whether the car moved at all: Google can count walking with the phone and can miss driving when the phone was left behind, while the camera rarely invents miles. No review for disagreeing with Google. A Google drive trip with no dashcam movement, inside the time the dashcam files cover, goes to review (own car with the camera off, taxi, or other). Timeline, DoorDash and the phone have correct time; the camera clock is corrected to them, including drift and resets. Rules: SRC-06, SEG-11, SEG-12, DIST-07. | Accepted 2026-12-04 (issue #6), clarified by Kirill 2026-12-05 (issue #14) |
| D-20 | English only in the repository and on GitHub: files, commits, branches, issues, pull requests, comments and labels. Russian only in chat with Kirill. CI rejects Cyrillic in tracked files and in pull request titles and descriptions. | Accepted 2026-12-04 |
| D-21 | The app's interface is in English, like the repository and the IRS mileage log. | Accepted 2026-12-04 (issue #12) |
| D-22 | Two business-mile figures. The primary figure, used in every total, the deduction and the IRS log, is the miles the evidence measured: each trip's distance from the DIST rules. Next to it the report shows an odometer-adjusted figure for all trips, dashcam ones included: within each interval between odometer readings, business miles scaled by the interval's odometer miles over its measured drive miles. Kirill decides with his tax preparer which one to file. A trip not fully covered by the dashcam offers a button that asks a routing service for the trip's length on real roads through its recorded points; the user may accept that distance, which then counts in the primary figure as user-confirmed evidence (issue #19). Dashcam-covered trips keep the track distance (D-19). Rules: OUT-02, OUT-05, OUT-09, DIST-09. | Accepted 2026-12-05 (issue #10) |
| D-23 | Amazon Flex follows the same rules as DoorDash, so driving inside a Flex block is business. Driving from home to the Flex station is a commute, not deductible, and so is driving home after the block. A drive straight from the last DoorDash delivery to the Flex station, or straight from the end of a Flex block to the first DoorDash pickup, with no stop in between, is business. Flex blocks come only from the user's marks (D-09). Rules: FLX-03, CLS-12, OUT-02. | Accepted 2026-12-05 (issue #21) |
| D-24 | Odometer readings and per-vehicle totals. (1) The business-use share uses the odometer total wherever odometer readings exist, so the IRS log and Form 4562 Part V agree; the GPS-measured drive total is only a last resort for a period with no readings, flagged. (2) The odometer-adjusted alternative scales commuting miles by the same interval factors as business miles. (3) An odometer interval whose extra miles are known not to be the driver's (answered "explained", for example someone else drove, or spanning a gap between the vehicle's in-use periods) uses factor 1; an interval still in reconciliation review keeps its factor and the adjusted figure is marked provisional. Kirill knows nobody else drove his car, but the question stays useful. Rules: OUT-03, OUT-09, OUT-10, VEH-09. | Accepted 2026-12-05 (issue #5) |

## Why D-11

Shifting or rotating coordinates keeps the shape of every track, and shapes can be matched back to the
road network, which reveals home and work. So "anonymized" real tracks are still personal data. They
stay out of a public repository. Unit tests use small invented scenarios instead.

## Open questions for Kirill

Asked in issue #7; until answered, the affected cases go to the review queue with the question as the note.

- Q1 (CLS-06): a trip from the restaurant straight home with an order in hand. A: `delivery`, no review
  (v1); B: like any trip home, `personal` + review, or `delivery` + review when the delivery is at home
  (recommended); C: always `delivery` + review.
- Q2 (LOC-06, OUT-05): what the IRS log shows per trip. Destination "DoorDash customer" (A), plus the city
  from OpenStreetMap cached per ~1 km cell (B, recommended), or plus the ZIP (C); purpose in plain words;
  business trips only plus a separate full trip export (recommended) or every drive; trips still in review
  included and marked with a count (recommended), left out, or blocking the export.
- Q3 (SRC-07): two Timeline exports covering the same days. A: the newer import wins for the shared days,
  each keeps its own extra days (recommended); B: the older wins (v1); C: a union of identical segments
  only.
