# Processing rules

**Status: draft.** Taken from v1's specification and code; the architect verifies each rule against v1
code and tests in phase 1 and resolves the items marked *Open*.

Every rule has a stable ID. Code names the ID where the rule is implemented, and a change in behavior
updates this file in the same PR. In the v1 column, `Stage N` is a stage of classifier/engine.py, `Rule N`
is a classification rule (classifier/rules.py and the Classification Logic section of v1's CLAUDE.md),
`T-N` is an item of hist/BACKLOG_STATUS.md, and `spec` is another part of v1's CLAUDE.md. Numbers are
v1's starting values; they live in one config module.

## Conventions

- Instants are stored in UTC. Local dates and weeks use the user's time zone (default America/New_York).
- Dashcam times are corrected to Timeline's (SRC-06), never the reverse (D-19).
- A dashcam run is a stretch of car movement as SEG-11 defines it; "moving" means that definition everywhere
  except the offset votes of SRC-06 (c).
- Distances are meters inside the app and miles in reports (1 mile = 1609.344 m).
- Every inference records a confidence from 0 to 1 and its evidence: the rule IDs that fired and the
  inputs they used.
- User answers live in the vault, keyed to source facts (an order, a time range, a place), never to
  computed IDs. They always win over computed values.

## SRC — Reading sources

Formats: docs/spec/SOURCES.md.

| ID | Rule | v1 |
| --- | --- | --- |
| SRC-01 | Timeline: read `semanticSegments`; a segment's kind is the key it carries (`visit`, `activity`, `timelinePath`). Reject unknown formats with a clear message. | parser/google_timeline.py |
| SRC-02 | Coordinates `"LAT°, LNG°"` parse to numbers with range checks; an invalid value skips the item with a warning. | parser |
| SRC-03 | DoorDash: only `Order Delivered` rows. Each row gives a pickup event (pickup time, store name as-is) and a delivery event (delivery time), linked as one order. Rows missing either time are skipped with a warning. | parser/doordash.py |
| SRC-04 | Identical events (same type, time and store) collapse into one. | Stage 1 |
| SRC-05 | Every event and point keeps its origin (file plus row or index) for the audit trail. | `dd_events.csv_row` |
| SRC-06 | Dashcam (SOURCES.md): (a) A file whose first line is not `$V02` is rejected with a clear message. Only `A` lines with 13 fields, an integer `epoch`, in-range coordinates and a parsable video file name are read; other lines are counted and skipped. (b) Glitch filter: for each fix, `epoch` minus the video clip's start time (both read as clock values); a fix more than 10 min away from the median of this value over the surrounding hour of fixes is dropped and counted. (c) Coarse offset: a fix is moving when its speed from the previous fix, at most 5 s earlier, is over 10 m/s. Every 20th moving fix is matched to the Timeline raw points in the same 0.001° cell (about 100 m) whose time is within 12 h of the fix's `epoch`; each match votes for (Timeline time − `epoch`) rounded to the nearest 15 min. Votes are counted per UTC day (by `epoch`). The camera clock was reset where the top bin of a day with at least 20 votes is more than one bin (15 min) away from that of the previous such day; a move to an adjacent bin is drift. At a reset the file splits into clock periods at the longest pause in fixes between those days, and each period is estimated on its own. A period's top bin wins when it has at least 100 votes and at least 5 times the best bin not adjacent to it. (d) Drift: within a period, each day with at least 20 votes within ±15 min of the previous day's fine offset (the winning bin, for the first day) gets a fine offset, the median of those unrounded differences; between such days the offset is interpolated linearly in time, and before the first or after the last it stays constant. Fix time = `epoch` + the offset at that moment. (e) Review when a period has no winning bin (including no Timeline overlap) or more than 1% of a file's `A` fixes were dropped: the user confirms or types the period's offset, the app proposing the nearest confirmed one. The answer is stored in the vault, keyed to the period's first fix (`epoch`, `lat`, `lng`, as in (f)); the camera's newest file keeps growing, so neither its hash nor its range is stable, and after a power loss the clock can restart at the same `epoch` values. A later import inherits the answer only for the period that contains that fix. Until a period's offset is settled its fixes are not used. (f) The same fix in overlapping files (same `epoch`, `lat` and `lng`; the camera's newest file keeps growing between copies) is kept once (SRC-04, SRC-07). | new (D-09, D-19) |
| SRC-07 | Importing overlapping files of the same source never double-counts. *Open:* how an overlap is resolved (for example, the newer file replaces the overlapping time range). | incremental import |
| SRC-08 | Dashcam retention: the camera keeps only its two newest files. The import screen reminds the user to copy the dashcam files when the newest dashcam fix is more than 30 days older than today (the UI passes today's date in; core reads no clock), and lists the days with Timeline drive trips that no dashcam file covers between the first and the newest dashcam fix (information, not review). | new (D-09) |

## SEG — Stops and trips

| ID | Rule | v1 |
| --- | --- | --- |
| SEG-01 | The timeline is an alternating sequence stop → trip → stop. Every instant between the first and the last data point belongs to exactly one stop or one trip: no gaps, no overlaps, no trip without both stops. It is built correctly once and tested as an invariant. | replaces Stages 5.3, 5.685, 5.69, 5.695, 6.35 |
| SEG-02 | Google visits are stop candidates and activities are trip candidates. A trip's waypoints are the `timelinePath` points inside its time range. | Stages 2, 4, 5 |
| SEG-03 | Two consecutive stops at different places with no activity between them are joined by a gap trip whose route is unknown (DIST-06). | spec, GPS gaps |
| SEG-04 | Consecutive stops at the same place merge into one when only noise or missing data separates them (for example, the phone was off at home), but never across a dashcam run (SEG-11). | Stages 5.3, 5.64 (T6.96), 6.35 (T6.20) |
| SEG-05 | Short non-drive movement (under 5 min and 500 m) belongs to the stop: walking from the parking lot, walking between neighboring restaurants. A walk that starts and ends at the same known place with no order activity nearby (an evening walk from home) is absorbed too. | Stages 5.5, 5.6, 5.61 |
| SEG-06 | Lost movement: consecutive raw points 10 min or more and 1.0 mile or more apart mean the driver moved. A drive trip with an unknown route is created and sent to review. | Stage 5.2 |
| SEG-07 | A long trip that contains a stationary period becomes trip → stop → trip. *Open:* dwell thresholds; verify v1's values. | Stages 6.4, 6.45 |
| SEG-08 | A round trip that Google fused into one activity is split at the far point when a dwell is found there. | Stage 6.1 |
| SEG-09 | Movement type: `IN_PASSENGER_VEHICLE` → drive; `WALKING`, `ON_FOOT` → walk; `CYCLING` → cycle; anything else → other; `taxi` only by the user or by VEH-03 and VEH-04 (no vehicle in use). A trip that contains a dashcam run (SEG-11) is a drive whatever Google's mode. Only drive trips get a category and count toward miles and the drive total (OUT-01). | spec, movement types |
| SEG-10 | A stop's type follows from evidence in this order: user answer, home (LOC-01), attached pickups (venue stop), attached deliveries (customer stop), a labeled place (LOC-02, LOC-04, LOC-05), otherwise unknown. A stop can be both a venue stop and a customer stop. | Stages 4, 5.67 |
| SEG-11 | Dashcam runs (D-19). A run is a stretch where the dashcam shows the car moving: speed over 2 m/s between consecutive fixes at most 5 s apart, lasting at least 2 min, covering at least 500 m of track (DIST-07 b), and ending where no moving fix follows for 3 min, or for 1 min when that pause overlaps a Timeline stop or an order event (a real stop, such as a pickup, stays a stop). Runs come from clock periods whose offset is settled (SRC-06 e). They take precedence over Timeline in building the timeline (SEG-01), once, not as a repair pass: (a) a run overlapping a Timeline trip makes that trip a drive (SEG-09) and extends it to the run's first and last moving fixes when the run reaches further, never across another Timeline stop or into another trip; a Timeline stop that a run passes through with no 1-min pause and no order event is not a stop (the car kept moving), and the trips on both sides merge into one drive; (b) a run inside a Timeline stop or a time with no Timeline data (phone left behind or off) becomes a drive trip of its own, bounded by its first and last moving fixes; SEG-03 and SEG-06 create no second trip for time a run covers. Stops next to or between runs whose Timeline place is more than 200 m from the car take their position from the dashcam fixes (the car's location), not from the Timeline place (the phone's). Otherwise trip boundaries come from Timeline. Confidence 0.95; no review for the trip's existence. | new (D-19) |
| SEG-12 | Drive without the dashcam: inside dashcam time (the corrected time of clock periods whose offset is settled, from their first to their last fix), a Timeline drive trip containing no dashcam run goes to review, asking whether it was the user's car with the camera off (drive, Google's distance by DIST-01–04), a taxi, or another vehicle (other, excluded). A trip that straddles the edge of dashcam time counts as inside. Such trips on the same local day with no dashcam run between them are asked as one block. Outside dashcam time Timeline is used as before; SRC-08 lists the days that have no dashcam file. Once any vehicle exists, SEG-12 asks only about trips that a VEH-02 period covers (it reads the periods, not the VEH-03 result); VEH-04 handles the rest. | new (D-19) |

## EVT — Attaching order events

| ID | Rule | v1 |
| --- | --- | --- |
| EVT-01 | An event attaches to the stop whose time range contains it. A stop holds any number of pickups and deliveries from any number of venues; there are no combined "A + B" names. | replaces Stage 5.5 naming |
| EVT-02 | An event inside a trip (Google missed the stop) splits the trip at the event time. The new stop's position is interpolated between the bracketing waypoints and the distance is divided by DIST-05. Review when the interpolation spans a waypoint gap of more than 5 min. A trip covered by the dashcam takes the position from the track instead (DIST-05), with no interpolation review. | spec, splitting; Stage 5.63 |
| EVT-03 | An event just outside a stop (within a small tolerance of its arrival or departure) attaches to that stop rather than splitting the neighboring trip. *Open:* the tolerance. | Stage 5.62 |
| EVT-04 | Orders are never merged across trips. Pickup and delivery pair by their CSV row; orders in hand are tracked first in, first out. | spec, active pickups |
| EVT-05 | A pickup confirmed after arrival at the restaurant belongs to that stop. | Stage 5.68 |
| EVT-06 | Two consecutive events of the same type less than 3 min apart at different stops go to review (possible data error). | spec, review list |

## SES — Dash sessions

| ID | Rule | v1 |
| --- | --- | --- |
| SES-01 | A session runs from a pickup to the last delivery before a gap of more than 180 min until the next pickup. | spec, sessions |
| SES-02 | A visit home between orders ends the session, however short, unless an order was in hand on arrival or an order event happened during the visit. | T6.84 |
| SES-03 | Commute trips lie outside sessions and take their context from the adjacent session within 180 min. | spec, sessions |
| SES-04 | Amazon Flex blocks come from user marks (FLX-01), not from order events. A Flex block ends the current dash session; the next pickup after it starts a new one. | new |

## CLS — Categories of drive trips

| Category | Deductible | Meaning |
| --- | --- | --- |
| `to_pickup` | yes | Driving to a pickup |
| `delivery` | yes | Driving with an order in hand |
| `between_orders` | yes | After a delivery, before the next pickup, session active |
| `commute_to_dash` | no | Home to the first pickup of a session |
| `commute_from_dash` | no | Last delivery of a session to home |
| `personal` | no | No order context, or a mid-session trip home |
| `cancelled_order` | review | Driving to a venue with no order event |
| `unknown` | review | Cannot decide |
| `flex` | yes | Inside an Amazon Flex block (FLX-03) |
| `commute_to_flex` | no | Home to the first stop of a Flex block |
| `commute_from_flex` | no | Last stop of a Flex block to home |
| `between_gigs` | yes | Straight from the last DoorDash delivery to a Flex block, or from a Flex block to the first DoorDash pickup |

Rules apply in this order and the first match wins. The order differs from v1's numbering for clarity;
the architect confirms equivalence on golden data.

| ID | Rule | v1 |
| --- | --- | --- |
| CLS-01 | `commute_to_dash`: starts at home and ends at the first pickup of a session (no earlier pickup in that session). | Rule 4 |
| CLS-02 | `to_pickup`: ends at a stop with a pickup. | Rule 1 |
| CLS-03 | `delivery`: an order is in hand during the trip and the trip does not end at home. | Rules 2, 2b |
| CLS-04 | `between_orders`: starts at a delivery stop with no order in hand, does not end at home, and the next event in the session is a pickup within 180 min. | Rules 3, 3b |
| CLS-05 | `commute_from_dash`: ends at home after the last delivery of a session. | Rule 5 |
| CLS-06 | `personal` + review: ends at home while the session continues (mid-session detour). Exception: a delivery happens at home with an order in hand (delivering to a neighbor or tenant): `delivery` + review. *Open:* v1 classified restaurant → home with an order in hand as `delivery` without review, because Rule 2 runs before Rule 6; this draft sends it to review. | Rule 6, delivery to home address |
| CLS-07 | `cancelled_order` + review: no order in hand, ends at a stop of under 20 min near a known venue, and an order event exists within 3 h. No review when order events occur within 15 min before the start and within 15 min after the end and the destination is not home. | Rule 7 |
| CLS-08 | `personal`, no review: no order event within 3 h before or after the trip. | Rule 8 |
| CLS-09 | `unknown` + review: everything else, for example an order event within 3 h but no session context. | Rules 9, 10 |
| CLS-10 | Follow-up pass: an `unknown` or home-detour `personal` trip immediately followed by `commute_to_dash` becomes `personal` without review; a `cancelled_order` trip there keeps its category but loses review. Any of them immediately preceded by `commute_from_dash` loses review. | Stage 5.65 |
| CLS-11 | Walk, cycle, other and taxi trips get no category and count toward neither deductible miles nor the drive total (OUT-01). Taxi distance is shown for reference only. | spec |
| CLS-12 | Trips inside or adjacent to an Amazon Flex block get Flex categories by FLX-03, before the DoorDash rules above; a user answer still wins (CLS-13). A trip inside a block next to a DoorDash pickup or delivery goes to review (dashing during a Flex block is unexpected). | new (D-09, D-23) |
| CLS-13 | A user answer replaces the computed category, and recomputation never changes it. | `user_override` |

## VEN — Venues

| ID | Rule | v1 |
| --- | --- | --- |
| VEN-01 | The venue registry is learned from confirmed pickups. A pickup whose time falls strictly inside a real Google visit (not home) makes the visit's position an observation for that store. Center: mean of the observations; radius: distance to the farthest one; the radius never shrinks. An observation that would grow the circle past 5 km is not folded in. | Stage 2.5, T6.85, T6.78 |
| VEN-02 | Only positions from real visits are observations. Positions interpolated from order times never move a venue. | spec, honest GPS |
| VEN-03 | Outliers are dropped by a leave-one-out test: farther than max(2000 m, 2 × the radius of the other observations). Interpolated venue stops of a store with 3 or more observations move to its learned center. | Stage 5.7 |
| VEN-04 | A pickup stop farther than max(radius, 200 m) + 150 m from its store's circle, once the store has 3 or more observations, goes to review ("a different branch?"). The observation still counts. | spec, store mismatch |
| VEN-05 | The store identifier is the full DoorDash `STORE_NAME`; the text in parentheses is never parsed into a key. | spec |
| VEN-06 | Candidate venues for a stop: registry venues within a radius plus map venues within a radius (OpenStreetMap, or Google Places with the user's key), ranked by distance and visit history. They are shown as a list with confidence, never collapsed into one guess. Replaces plazas (D-01). | replaces Stages 6.2, 6.3 |
| VEN-07 | The user can place a venue by hand; a manual position wins over learned ones. | T6.83 |

## CAN — Cancelled orders and unexplained stops

| ID | Rule | v1 |
| --- | --- | --- |
| CAN-01 | A stop during a session with no order event and at least one candidate venue (VEN-06): "possible cancelled order" with the candidate list, review. | spec, cancelled orders |
| CAN-02 | Such a stop with no candidate venue: "unmatched stop during dash", review. | spec |
| CAN-03 | No cancelled-order inference near a place the user labeled as work or home. | spec |
| CAN-04 | Detour: a drive trip longer than 2.0 × the straight line between its stops and by more than 1000 m. A trip with an attached order only records the ratio. Otherwise, look for candidate venues near the point of maximum deviation: one found with no order event in the trip's window means a possible cancelled order (review); one found despite an order event is a data anomaly (review); none found and ratio above 2.5 means "large detour" (review); none found and ratio 2.0–2.5 is recorded only. | spec, detours; T6.4 |
| CAN-05 | A venue stop longer than 2 h with no pickup is not treated as a venue stop: type unknown, review ("possible work or personal"). | spec, long stops |

## DIST — Distances

| ID | Rule | v1 |
| --- | --- | --- |
| DIST-01 | A drive trip's distance is the dashcam track where the dashcam recorded the trip (DIST-07). Otherwise it is Google's `distanceMeters` (matched to roads) unless DIST-02 or DIST-03 applies. | spec |
| DIST-02 | If `distanceMeters` is under 10% of the waypoint path length (the round-trip displacement bug), use the waypoint path length. | `GOOGLE_DISTANCE_WP_RATIO_MIN` |
| DIST-03 | A distance shorter than the straight line between the trip's stops is impossible: use the waypoint path padded with both stops, which can never be shorter than that line. | T6.88 |
| DIST-04 | A substituted distance (DIST-02, DIST-03) goes to review unless it is well supported (it never applies when DIST-07 supplies the distance): at least 0.5 points per minute, at least 3 points, and a resulting ratio of at most 0.9 × 2.0. The note explaining the substitution is always kept. | T6.23, T6.99 |
| DIST-05 | Splitting a trip (EVT-02, SEG-07) divides the trusted total by path fraction along the waypoints, and by time fraction only when the waypoints are too sparse. A trip covered by the dashcam is instead measured on the track separately for each part's time range (DIST-07), and the new stop's position is the dashcam fix nearest the event time instead of the EVT-02 interpolation. | T3.1 |
| DIST-06 | A gap trip (SEG-03) or lost movement (SEG-06) uses a road route between its endpoints from the routing service where its policy allows (cached), otherwise the straight line. Always review. Where a dashcam run covers that time, SEG-11 builds the trip instead and DIST-07 measures it, with no review. | spec, GPS gaps |
| DIST-07 | Dashcam distance (D-19). On real data the track adds up to about 0.97 of the odometer, Timeline about 0.85. Distances between fixes are haversine (great-circle). (a) Coverage: a trip is covered when no two consecutive fixes inside it are more than 60 s apart, and the first and last fixes are within 3 min of the trip's start and end. (b) Track length over a time range: the sum of the steps between consecutive fixes inside it, counting only steps with a speed between 1 and 60 m/s (drops parked jitter and jumps). (c) Covered trip (contains a dashcam run and passes (a)): the straight line from the start stop to the first fix, plus the track length, plus the straight line from the last fix to the end stop, and at least the straight line between the two stops. Confidence 0.95, no review, whatever Google's distance; Google's distance after DIST-02–03 is kept in the evidence for reference only. (d) Partly covered trip (contains a dashcam run but fails (a)): track length over the covered parts plus, for each gap (more than 60 s between fixes, or more than 3 min at the trip's start or end), the Timeline waypoint path inside it joined to the fixes and stops on both sides (the straight line when there are no waypoints), at least the straight line between the stops. Review when the gaps add up to more than 5 min ("dashcam missing for part of this trip"). (e) A trip with no dashcam run: SEG-12 inside dashcam time, otherwise Google's distance by DIST-01–04. (f) Fixes from a clock period whose offset is not settled (SRC-06 e) do not count. | new (D-09, D-19); odometer check in the fixtures repository |
| DIST-08 | A drive trip averaging under 2 mph is reported as a likely GPS artifact (diagnostic only). | `MIN_DRIVE_SPEED_MPH` |
| DIST-09 | Road route on request (D-22). Offered on a drive trip not fully covered by the dashcam (DIST-07 c keeps the track distance, D-19); for a partly covered trip (DIST-07 d) it routes only the gaps. The user presses a button in the trip's view; the app sends the routing service the trip's start stop, end stop and recorded waypoints, downsampled to the service's limit (one request per press, cached in the vault; no bulk routing). The view shows the current and routed distances and the difference. On an error nothing changes and the error is shown. If the user accepts, the routed distance becomes the trip's distance with evidence DIST-09 and the user's answer, and the trip's distance review items (DIST-04, DIST-06, DIST-07 d) are resolved; SEG-12 and category questions stay. The answer is keyed to the trip's start and end times and stops, not to a trip ID; if a recomputed trip no longer matches them (a split by DIST-05, a new import), the answer is not applied and the trip goes to review with the old routed distance as evidence. It can be undone. Draft: details in the design note for issue #19. | new (issue #19) |

## LOC — Known places

| ID | Rule | v1 |
| --- | --- | --- |
| LOC-01 | Home comes from Google `HOME` visits, radius 150 m. Fallback: clustering of night visits (23:00–07:00). | Stage 3 |
| LOC-02 | Regular places: non-home places with 3 or more visits of 2 h or more, found by clustering. The user can label them (work and so on). | Stages 6, 2.75 |
| LOC-03 | Place labels live in the vault, keyed by position and radius; they survive recomputation and apply to future imports. | Stage 2.75, T6.54 |
| LOC-04 | Gas stations are learned only from the user's tags (radius at least 120 m, plus 150 m tolerance). A stop inside a learned circle gets a suggestion, never an automatic type. | T6.28, T6.29, Stage 6.5 |
| LOC-05 | The Amazon Flex station is a place the user labels. | new (D-09) |
| LOC-06 | No registry of customer locations. *Open:* how the log describes delivery destinations (for example "DoorDash customer" plus the city). | spec, customer locations |

## FLX — Amazon Flex

| ID | Rule | v1 |
| --- | --- | --- |
| FLX-01 | The user marks Flex blocks in bulk: several trips or a whole time range at once. A mark becomes a block from the first stop to the last stop inside it; the trips into and out of the block are classified by FLX-03 even when the marked range covers them. Marks live in the vault. | new (D-09) |
| FLX-02 | The app suggests blocks from a visit to the Flex station followed by a run of short stops; the user confirms. | new (D-09) |
| FLX-03 | Flex categories mirror the DoorDash commute rules (D-23). A block runs from its first stop (usually the Flex station, LOC-05) to its last stop. Trips between those stops are `flex`. The trip into the first stop is `commute_to_flex` when it starts at home, and `between_gigs` when it starts at a stop with a DoorDash delivery. The trip out of the last stop is `commute_from_flex` when it ends at home, and `between_gigs` when it ends at a stop with a DoorDash pickup. When the trip into the block starts anywhere else, or the trip out of it ends anywhere else (including any stop between the dash and the block), that trip goes to review with that question, without a default. | new (issue #21) |

## VEH — Vehicles and odometer

Design: docs/design/0001-vehicles-odometer.md. Vehicles, periods, readings and the answers below live
in the vault. A vehicle's measured miles are the distances (DIST rules) of the drive trips assigned to
it (VEH-03). VEH-02 to VEH-04 run right after event attachment (EVT), before SES and CLS; VEH-07 to
VEH-09 run with the reports. "Latest" means latest entered (a sequence number the vault assigns).

| ID | Rule | v1 |
| --- | --- | --- |
| VEH-01 | The user enters vehicles: name, `owned` or `rented`, date placed in service (optional), and the Part V answers for lines 34 to 36 (yes, no or unset; never inferred). Each physical car is its own vehicle, so a second rental is a new one. While no vehicle exists, the VEH rules do nothing: drive trips have no vehicle and the report shows a prompt instead of Part V rows. | `vehicles`; T8.1 |
| VEH-02 | A vehicle has one or more in-use periods: first and last local date, both included (an open last date means still in use). A period covers a trip when the trip's start time falls inside it. Periods may overlap, within one vehicle or across vehicles. When the user saves a period that overlaps a period of a different vehicle, the app asks which vehicle is the default for the overlapping dates and stores an overlap default: a local date range plus a vehicle; the latest wins where defaults overlap. | `vehicle_ranges`; T8.1 |
| VEH-03 | Vehicle of a drive trip (SEG-09), first match wins: (a) a user answer, a time range plus a vehicle or "no car", whose range contains the trip's start (one tap per trip, or a range in bulk), confidence 1; where answers overlap the latest wins; "no car" makes the trip `taxi`; (b) exactly one vehicle has a period covering the trip: that vehicle, confidence 0.95; (c) periods of two or more vehicles cover it and the latest overlap default (VEH-02) containing the trip's local start date names one of them: that vehicle, confidence 0.8; (d) two or more cover it otherwise: review "Which vehicle?" without a default, the trip counting under "Unassigned" until answered; (e) none covers it: VEH-04. Saving an answer that names a vehicle whose periods miss a local date the answer applies to adds that date to the vehicle's periods (extending an adjacent period, else a new one-day period), so VEH-08 counts the trip. An answer whose vehicle was deleted is ignored and raises a review item. An answer whose range contains no drive trip's start after recomputation goes to review with the old answer as evidence (as DIST-09). Evidence names the period, default or answer used. | `resolve_leg_vehicle`; `legs.vehicle_id` |
| VEH-04 | No vehicle in use: a drive trip with no VEH-03 answer and no covering period. The declared span runs from the earliest period start to the latest period end over all vehicles (an open end reaches the last data). (a) Inside the span the trip becomes `taxi` (CLS-11, OUT-07), confidence 0.9, evidence VEH-04 and the local date. Exceptions, review without a default: the trip contains a dashcam run (D-19: the car moved), or the local day of the trip's start has a DoorDash order event or a Flex block (gig driving needs a car). The question offers a vehicle, no car (`taxi`), or other, as VEH-03 answers; trips of one local day are asked as one block, as in SEG-12. (b) Outside the span nothing becomes `taxi`: one bulk review item for the dates before the span and one for the dates after it, "No vehicle entered for these dates: add a vehicle, or mark as no car", without a default. Trips waiting for an answer stay drives under "Unassigned". | new |
| VEH-05 | Odometer readings: vehicle, time (entered in local time, stored in UTC), miles as shown on the odometer (at least 0, at most one decimal), source (`photo`, `service_record` or `manual`) and an optional note. A reading may lie outside the vehicle's in-use periods (for example, taken at purchase). | `odometer_readings`; T8.2 |
| VEH-06 | Monotonic check, run on every write (entry, edit, vault import): ordered by time, one vehicle's readings never decrease; equal values are fine. A write that breaks this, or puts two readings of one vehicle at the same instant, is refused with a message naming the conflicting reading. A vault import is all or nothing. | new (v1 had no check) |
| VEH-07 | Odometer value of a vehicle at an instant: (a) a reading at that instant; (b) between two consecutive readings, the earlier value plus the odometer miles between them times the share of the interval's measured miles that come from trips starting before the instant (by share of time when the interval has no measured miles); (c) before the first or after the last reading, that reading minus or plus the vehicle's measured miles in between: an estimate, flagged in the report when not zero; (d) no readings: the measured miles alone, flagged. Evidence names the readings and the case. | new |
| VEH-08 | Total miles of a vehicle in a tax year: its stretch runs from the start of its first in-use period to the end of its last one, clipped to the year (local dates, OUT-08); total = odometer value at the end minus at the start (VEH-07). Miles between periods count: the odometer does not ask who drove. | T8.2 total miles |
| VEH-09 | Reconciliation interval: two consecutive readings of one vehicle. It lists the odometer miles, the vehicle's measured miles (its drive trips starting at or after the first reading and before the second), the dashcam share (the part of the measured miles from trips whose distance comes from DIST-07 c or d), and ratio = measured / odometer. Review when the larger of the two miles is at least 100 and the ratio is below 0.75 or above 1.03 (starting values; Timeline alone gives about 0.85, the dashcam about 0.97). The answer "explained" (for example, someone else drove) is keyed to the vehicle and both reading times and changes no primary figure; in OUT-09 the interval then uses factor 1 (D-24). | `get_odometer_reconciliation`, `excluded` |

## REV — Review queue

| ID | Rule | v1 |
| --- | --- | --- |
| REV-01 | Anything with confidence below 0.65 goes to review. | `REVIEW_CONFIDENCE_THRESHOLD` |
| REV-02 | Also to review: a drive of more than 90 min with no order event nearby, an unknown stop type that changes a category, and every review case named in the rules above. | spec, review list |
| REV-03 | *Open:* v1's specification flags detours with a ratio above 1.6 and no venue found, while v1's code (classifier/detour.py) uses 2.5. CAN-04 follows the code. | spec vs code |
| REV-04 | Confident isolated personal trips (CLS-08) never go to review. | spec |
| REV-05 | Each review item asks one question in plain words, shows the evidence and offers one-tap answers. Answers are stored in the vault. | new |
| REV-06 | Items visible on screen can be approved in bulk. | spec, review queue |

## OUT — Reports

| ID | Rule | v1 |
| --- | --- | --- |
| OUT-01 | Drive total: the measured distance of all drive trips in the period, whatever the category. Taxi, walk, cycle and other trips are excluded. Per vehicle it counts that vehicle's trips (VEH-03); unassigned trips form their own line, never dropped. | spec; `get_summary_by_vehicle` |
| OUT-02 | Deductible miles: `to_pickup` + `delivery` + `between_orders`, plus `flex` and `between_gigs` (FLX-03). These are measured miles (D-22): each trip's distance from DIST rules or a distance the user accepted (DIST-09). They are the primary figure, used in every total, the deduction and the IRS log. | spec |
| OUT-03 | Business-use share: deductible miles divided by the drive total (OUT-01); this is the share in the IRS log (OUT-05) and in Part V (OUT-10). Where odometer readings exist (D-24), the denominator is the odometer total: the vehicles' VEH-08 totals plus the measured miles of unassigned trips outside every vehicle's stretch, flagged (unassigned trips inside a stretch are already in it). The measured drive total is the denominator only for a period with no odometer readings, as a last resort, and the share is then flagged as GPS-based. The measured drive total is still shown for reference. | spec; T8.2 |
| OUT-04 | The rate depends on the trip's date, from a dated table: 2025, $0.70 per mile; 2026-01-01 to 2026-06-30, $0.725 (Notice 2026-10); 2026-07-01 to 2026-12-31, $0.76 (Announcement 2026-11, 2026-29 I.R.B. 49). A single rate per year, as in v1, is wrong for 2026. | `IRS_MILEAGE_RATE_2025` |
| OUT-05 | IRS mileage log (CSV and PDF): date, destination, business purpose and miles for every business trip, plus totals by week and category, the drive total and the business-use share, all from the primary figure (OUT-02). The summary also shows the odometer-adjusted figure (OUT-09) with its per-interval breakdown, labeled as an alternative, never mixed into the primary totals. | spec, export; Pub. 463 ch. 5 |
| OUT-06 | Every number in a report can be traced to its trips and to the rules that produced them. | new |
| OUT-07 | Taxi trips are listed separately as a count, not as miles. Trips made taxi by VEH-04 say so (no vehicle in use on that date). | spec |
| OUT-08 | Days and weeks are bucketed by local date in the user's time zone. | weekly summary |
| OUT-09 | Odometer-adjusted business miles (D-22, D-24), shown next to the primary figure and never replacing it; it covers all trips, dashcam-measured ones included. An interval runs between two consecutive odometer readings of one vehicle (VEH-09); a trip belongs to the interval of its own vehicle (VEH-03) that contains its start time. Each interval's factor is its odometer miles divided by the vehicle's drive total in it (OUT-01). An interval with no drive miles has no factor and no business miles to scale. Each business trip's adjusted miles are its OUT-02 miles times its interval's factor, priced at that trip's date rate (OUT-04); the adjusted figure is the sum. Trips outside any interval, or with no vehicle, keep their measured miles (factor 1). An interval answered "explained" (VEH-09) or spanning a gap between the vehicle's in-use periods uses factor 1, flagged in the breakdown, because its extra odometer miles are known not to be the driver's measured trips (D-24). An interval still in VEH-09 review keeps its computed factor, and the adjusted figure is marked provisional until the review is answered. Each interval lists its odometer miles, drive total, business miles and factor (OUT-06). | new (issues #10, #5) |
| OUT-10 | Form 4562 Part V (lines 30 to 36; Schedule C Part IV asks the same): one row per vehicle and tax year. Date placed in service (VEH-01; Schedule C line 43 uses it). Business (line 30): the vehicle's OUT-02 miles. Commuting (line 31): its `commute_to_dash`, `commute_from_dash`, `commute_to_flex` and `commute_from_flex` miles. Total (line 33): VEH-08. Other personal (line 32): total − business − commuting; a negative value is flagged, never clamped. Lines 34 to 36: the vehicle's answers (VEH-01). The row shows the estimated part of the total (VEH-07 c, d) and the number of the vehicle's trips still in review. Next to it, labeled as the alternative, the same row with business and commuting miles each scaled by their interval factors (OUT-09; D-24), so other personal there is the total minus both scaled figures. Unassigned trips (VEH-03 d, VEH-04) appear as their own line. | `get_summary_by_vehicle`; new |
