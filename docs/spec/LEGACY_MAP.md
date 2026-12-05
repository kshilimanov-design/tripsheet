# Legacy map: v1 → Tripsheet

Where each part of v1 (`kshilimanov-design/gtldd-parse`) went. "Dropped" means the Tripsheet design
makes the step unnecessary; the reason is given. Rule IDs refer to docs/spec/RULES.md.

## Import stages

v1's `run_import` in classifier/engine.py runs 30 numbered stages. Fourteen of them repair stops and legs
created by earlier stages; in Tripsheet the stop → trip → stop sequence is built correctly once (SEG-01).

| v1 stage | What it did | Tripsheet |
| --- | --- | --- |
| 1 | Load DoorDash events, drop duplicates | SRC-03, SRC-04 |
| 2 | Stream Google segments, bucket raw points | SRC-01, SEG-02 |
| 2.5 | Seed store locations from pickups inside visits | VEN-01 |
| 2.75 | Load place labels from earlier sessions | LOC-03 (vault) |
| 3 | Detect home | LOC-01 |
| 4 | Create stops from visits, cancelled-order candidates | SEG-02, SEG-10, CAN-01 to CAN-03 |
| 5 | Process activities: waypoints, splits at order events, distances, classification | SEG-02, EVT-02, DIST-01 to DIST-05, CLS |
| 5.2 | Lost movement from gaps in raw points | SEG-06 |
| 5.3 | Merge stops joined by a zero-displacement leg | SEG-04 |
| 5.5 | Merge restaurant stops joined by a short walk ("A + B" names) | SEG-05, EVT-01 |
| 5.6 | Remove short non-vehicle legs during a dash | SEG-05 |
| 5.61 | Remove same-place walks with no order activity nearby | SEG-05 |
| 5.62 | Move a stop/leg boundary onto an order event stranded just outside the stop | EVT-03 |
| 5.63 | Create a stop for an order event with no stop | EVT-02 |
| 5.64 | Merge adjacent same-place stops across a data gap (T6.96) | SEG-04 |
| 5.65 | Resolve legs bracketed by commute legs | CLS-10 |
| 5.67 | Type stops as customer from linked delivery legs | SEG-10 |
| 5.68 | Pickup confirmed after arrival → `to_pickup` | EVT-05, CLS-02 |
| 5.685 | Repair legs that collided onto the same pair of stops | Dropped: impossible under SEG-01 |
| 5.69 | Repair adjacent stops with no connecting leg | Dropped: impossible under SEG-01 |
| 5.695 | Reconcile small gaps between a stop and a leg (T6.30) | Dropped: impossible under SEG-01 |
| 5.7 | Remove outlier store observations, correct interpolated stops | VEN-03 |
| 6 | Detect regular places | LOC-02 |
| 6.1 | Split a fused round-trip leg | SEG-08 |
| 6.2 | Cluster stores into plazas | Dropped (D-01); candidate venue lists, VEN-06 |
| 6.3 | Put plaza membership on stops | Dropped (D-01) |
| 6.35 | Merge adjacent stops with overlapping times (T6.20) | Dropped: impossible under SEG-01 |
| 6.4 | Find a stationary dwell hidden inside a leg | SEG-07 |
| 6.45 | Re-resolve long ambiguous dwell stops once home is known | SEG-07 (*Open*) |
| 6.5 | Suggest gas stations | LOC-04 |

## Classification rules

| v1 | What it did | Tripsheet |
| --- | --- | --- |
| Rule 1 | `to_pickup` | CLS-02 |
| Rules 2, 2b | `delivery` from a restaurant, and customer → customer with an order in hand | CLS-03 |
| Rules 3, 3b | `between_orders` | CLS-04 |
| Rule 4 | `commute_to_dash` | CLS-01 |
| Rule 5 | `commute_from_dash` | CLS-05 |
| Rule 6 | Mid-dash trip home: `personal` + review | CLS-06 |
| Delivery to home address | `delivery` + review when a delivery happens at home | CLS-06 (exception) |
| Regular-place proximity block | Already removed from v1 as dead code | Dropped: CLS-08 covers it |
| Rule 7 and bracket auto-approve | `cancelled_order` | CLS-07 |
| Rule 8 | Isolated `personal` | CLS-08 |
| Rules 9, 10 | `unknown` | CLS-09 |

## Backlog items named in v1's CLAUDE.md

| v1 item | What it was | Tripsheet |
| --- | --- | --- |
| T3.1 | Split distance by path fraction | DIST-05 |
| T4.11, T4.11a | Unlock and reprocess one stop or leg; remember the last import paths | Dropped: the working DB is rebuilt from sources and vault answers (D-12) |
| T6.4 | Minimum extra distance for detours | CAN-04 |
| T6.20 | Merge overlapping adjacent stops | Dropped: SEG-01 |
| T6.23, T6.99 | When a substituted distance needs review | DIST-04 |
| T6.28, T6.29 | Gas station stop type and learning | LOC-04 |
| T6.30 | Small-gap reconciliation | Dropped: SEG-01 |
| T6.43, T6.48 | Open issues of "apply a label to nearby stops" | LOC-03: labels apply on every recomputation, no bulk endpoint |
| T6.53 | Post-processing split into phases | Dropped: no repair phases |
| T6.54 | Separate database for expensive data | Vault (D-12) |
| T6.78 | Store radius ceiling | VEN-01 |
| T6.83 | Manual store placement | VEN-07 |
| T6.84 | A home visit splits the session | SES-02 |
| T6.85 | Always fold in honest observations | VEN-01 |
| T6.88 | Distance shorter than the straight line | DIST-03 |
| T6.96 | Merge same-place stops across a data gap | SEG-04 |

The remaining items of hist/BACKLOG_STATUS.md (about 145) are mapped by the architect in phase 1:
each gets a rule ID, "dropped" with a reason, or "not applicable".

## Concepts

| v1 | Tripsheet |
| --- | --- |
| Plazas, plaza stops, combined "A + B" store names | Dropped (D-01): candidate venue lists (VEN-06) and stops with many events (EVT-01) |
| `user_override` columns on many tables | Answers in the vault keyed to source facts (CLS-13, REV-05) |
| `vehicles` table (T8.1) | Vehicles in the vault (VEH-01), plus ownership and Part V answers |
| `vehicle_ranges` table (T8.1) | In-use periods in local dates with an overlap default (VEH-02); trip vehicle by VEH-03, no-vehicle time by VEH-04 |
| `legs.vehicle_id` manual override (T8.1) | Vault answer keyed to a time range (VEH-03 a), so it survives recomputation |
| `odometer_readings` table (T8.2) | Readings in the vault (VEH-05) with a monotonic check (VEH-06); `excluded` becomes the "explained" answer of VEH-09 |
| Odometer reconciliation (T8.2) | VEH-09, per vehicle (v1 summed every vehicle's legs in the window) |
| Per-vehicle summary, "Unassigned" and "Ambiguous" buckets (T8.1) | OUT-10 rows and the "Unassigned" line (VEH-03 d, VEH-04) |
| Odometer CSV import and export (T8.2) | Dropped: the vault export round-trips readings |
| Repairing stops and legs after the fact | The SEG-01 invariant |
| Geocoding cache, store locations, place labels, persistent DB | Vault (D-12) |
| Flask API and import progress over SSE | Messages between the worker and the UI |
| Streaming JSON parsing (ijson) | Parsing in the worker; streaming only if phone memory requires it |
