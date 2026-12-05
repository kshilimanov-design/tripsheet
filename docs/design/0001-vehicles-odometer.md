# 0001 — Vehicles and odometer readings

Issue #5. Rules: VEH-01 to VEH-09, OUT-10 (new); SEG-09, SEG-12, OUT-01, OUT-03, OUT-07, OUT-09
(changed). Builds on D-19, D-22, D-23.

## 1. Context

The IRS wants miles per vehicle: business, commuting, other personal and total (Form 4562, Part V,
lines 30 to 33; Schedule C, Part IV asks the same). One driver can use several cars in a year,
including a rental, can have days with no car, and short overlaps when switching. Odometer readings
are the only ground truth for total miles: on real data Timeline adds up to about 0.85 of the
odometer and the dashcam track to about 0.97 (DIST-07).

What v1 did (`gtldd-parse`, Phase 13, tasks T8.1 and T8.2):

- **Vehicles and ranges.** `persistent.vehicles` (id, label) and `persistent.vehicle_ranges`
  (vehicle, `active_from`, `active_to`, either open), in the database that survives a reimport
  (db.py:321-360). One vehicle can have several ranges; ranges may overlap. Kirill corrected the first
  "no overlap" design twice: a rental next to a just-bought car, and a second car used only while the
  main one was in the shop (hist/BACKLOG_STATUS.md:3909-3957; hist/REFACTOR_BACKLOG.md:6123-6198).
- **Trip vehicle.** Derived from the trip start time, never stored, except a manual per-leg override
  `legs.vehicle_id` (db.py:89-99). Order: manual pick, else exactly one range, else "unassigned"
  (no range), else "ambiguous" (two or more), never guessed (`resolve_leg_vehicle`, db.py:1889-1919).
  The override lived on the leg, so a full wipe lost it (hist/REFACTOR_BACKLOG.md:6143-6151).
- **Per-vehicle summary.** Total and deductible miles per vehicle, plus separate "Unassigned" and
  "Ambiguous" buckets so miles never vanish (`get_summary_by_vehicle`, db.py:1922-1993). With no
  vehicles defined, nothing vehicle-related appears (tests/test_api.py:2978).
- **Odometer readings.** `persistent.odometer_readings` (vehicle, UTC time, face-value miles, note,
  `excluded`) (db.py:362-387). Entered per vehicle, or imported from a CSV keyed by vehicle label,
  all or nothing (db.py:2097-2144; tests/test_api.py:3162, 3209). No check that miles increase.
- **Reconciliation.** For consecutive readings of one vehicle: odometer delta against summed drive
  miles, sorted by gap (db.py:2147-2186). `excluded` (someone else drove the car) only hid an
  interval from "investigate"; its miles still counted toward the total, since Form 4562 does not ask
  who drove (db.py:368-378; tests/test_api.py:3113).
- **No automatic correction.** Kirill agreed: the odometer is the total-miles figure, GPS stays the
  business figure, which is the conservative direction (hist/REFACTOR_BACKLOG.md:6237-6266).
  D-22 later added the odometer-adjusted figure as a shown alternative.

v1 bugs not to repeat:

- Reconciliation summed **all** drive legs in the window, not that vehicle's (db.py:2167-2171).
- A bare date as `active_to` became UTC midnight, compared as a string with `<=`, so trips on the
  last day were outside the range, and dates were UTC, not local (app.py:1328-1349, db.py:1869-1886).

## 2. Goal and non-goals

Goal: every drive trip gets a vehicle, or becomes `taxi` when no vehicle is in use; per-vehicle
yearly totals come from odometer readings; every interval between readings is reconciled; the report
has one Part V row per vehicle.

Non-goals:

- Which vehicle carries the dashcam. SEG-12 asks as today (a rental day inside dashcam time gets one
  SEG-12 question per day).
- Odometer replacement or rollover. The monotonic check refuses the lower value.
- Actual-expense method, depreciation, lease costs.
- Import of v1's odometer CSV. Readings are few; the one-time v1 vault import (SOURCES.md) can map
  the tables later if Kirill wants.
- Tuning any threshold until GPS matches the odometer (v1 T8.3, hist/REFACTOR_BACKLOG.md:6276-6301).

## 3. Rules

New: VEH-01 to VEH-09 (RULES.md, section VEH), OUT-10 (Part V rows).
Changed: SEG-09 (taxi also from VEH-04), SEG-12 (not in no-vehicle time), OUT-01 (per vehicle),
OUT-03 (*Open*, see 8), OUT-07 (VEH-04 taxi labeled), OUT-09 (intervals are per vehicle; no longer
draft). The full statements are in RULES.md; this note explains the choices.

## 4. Data

Vault (user data, kept across recomputation):

| Record | Fields |
| --- | --- |
| Vehicle | vault id, name, `owned` or `rented`, date placed in service (optional), Part V answers for lines 34 to 36 (each yes, no or unset) |
| In-use period | vehicle, first day, last day (local dates, last day included; open = still in use), overlap default (a vehicle, optional) |
| Odometer reading | vehicle, time (UTC; entered in local time), miles (face value, at most one decimal), source (`photo`, `service_record`, `manual`), note |
| Trip vehicle answer | from, to (UTC), vehicle; applies to drive trips that start inside |
| Interval answer | vehicle, the two reading times, "explained", note |

Vehicle ids are vault ids of user-made records, not computed ids, so answers may refer to them.

Working DB (rebuilt): each drive trip's vehicle with confidence and evidence; intervals; the
odometer value at each year edge with how it was found; Part V rows.

Core gets these as plain arrays; the time zone comes in as a setting, as for OUT-08.

## 5. Algorithm

After classification (pipeline step 5), before reports.

1. **No vehicles defined**: skip everything below. Trips have no vehicle; the report shows "Add your
   vehicles" instead of Part V rows (v1's "hidden until used").
2. **Vehicle per drive trip** (VEH-03), by the trip's start time:
   user answer → the one vehicle whose period covers it → in an overlap, the overlap default →
   otherwise review "Which vehicle?" with no default.
3. **No period covers it** (VEH-04): the trip becomes `taxi`, unless a dashcam run is inside it or
   the user did gig work that local day; then review with no default.
4. **Intervals** (VEH-09): per vehicle, consecutive readings. Measured miles = that vehicle's drive
   trips starting in the interval. Ratio = measured / odometer. Outside the band → review.
5. **Odometer at an instant** (VEH-07): exact reading; or between two readings, interpolated by the
   measured miles driven before that instant (by time if there are none); or before the first / after
   the last reading, the nearest reading minus / plus measured miles (an estimate, flagged).
6. **Yearly total** (VEH-08): the vehicle's stretch is from the start of its first period to the end
   of its last one, clipped to the tax year. Total = odometer at the end − odometer at the start.
7. **Part V row** (OUT-10): business (OUT-02), commuting (four commute categories), total (step 6),
   other personal = total − business − commuting. A second row, labeled as the alternative, takes
   business scaled by interval factors (OUT-09); commuting too if Kirill picks Q2 B.

Why step 5 interpolates by measured miles: then the yearly total equals the sum of the vehicle's
trips times their interval factors (OUT-09), so the primary and the adjusted views add up to the
same total. One mechanism, not two.

Why the stretch includes gaps between periods: v1 confirmed that miles someone else drove still count
toward the vehicle's total (db.py:368-378). So each physical car is its own vehicle; a second rental
is a new vehicle.

Size: a few thousand trips and a few dozen readings a year. Sort trips and readings by time once;
everything is linear after that.

## 6. Edge cases

- Two periods overlap and the user never chose a default: those trips go to review, counted in an
  "Unassigned" bucket meanwhile (v1, tests/test_api.py:3034).
- Three periods overlap with two different defaults: no single default, so review.
- One vehicle with two periods (v1, tests/test_api.py:3080): both periods cover trips; the yearly
  stretch runs from the first to the last.
- Sequential vehicles split miles exactly at the period boundary (v1, tests/test_api.py:3002). The last
  day counts in full, in local time (fixes v1's bug).
- A dashcam run on a day with no vehicle: contradiction with D-19, review.
- DoorDash orders or a Flex block on a day with no vehicle: review, not a silent `taxi`.
- A reading lower than an earlier one of the same vehicle: refused with a message naming both. Equal
  is fine. Two readings at the same instant: refused.
- An interval whose drive trips add up to zero but the odometer moved 300 mi: ratio 0, review
  ("possible missed trips, or someone else drove"); the answer "explained" replaces v1's `excluded`.
- Measured miles above the odometer (ratio over the band): review; often a trip on the wrong vehicle.
- No readings at all for a vehicle: the total is the measured drive total, flagged as an estimate.
- A car bought on March 10 with the first reading on March 10 at 14:00: the estimated part is the
  measured miles before 14:00, usually zero; flagged only when above zero.
- Other personal comes out negative (measured business plus commuting above the odometer total): the
  row is flagged, never clamped; the reconciliation shows which interval is off.
- The trip vehicle answer still applies after a recomputation splits the trip: both parts start inside
  its range.

## 7. Test plan

Unit tests in src/core with synthetic fixtures (invented numbers only):

- `veh-two-sequential.json`: two cars, one switch day; each trip on the right car, the switch day
  counted in local time.
- `veh-overlap-default.json`: a rental overlapping an owned car with a default, plus one trip answer
  overriding it; and one overlap without a default going to review.
- `veh-no-vehicle-day.json`: a plain Timeline drive becomes `taxi`; a dashcam run and an order event on
  other no-vehicle days go to review.
- `veh-odometer-year.json`: readings before, inside and after the year; checks interpolation, the
  estimated edge flag, the interval ratios and review band, and the Part V row (primary and alternative).
- Monotonic check: lower reading refused, equal accepted, same instant refused.

Critical failure path: a decreasing reading never reaches the pipeline, and an unassigned trip never
disappears from the totals.

Golden impact: none on existing trip miles or categories. New per-vehicle totals and Part V rows
appear once the private fixtures carry vehicles and readings; their expected values come from Kirill's
odometer photos in the private repository. Expect VEH-04 to turn some trips into `taxi` on days the
fixtures mark as car-free.

## 8. Open questions

**Q1. Which drive total does the business-use share use (OUT-03)?**

With readings, there are two drive totals: the measured one (sum of trips, about 0.85 to 0.97 of the
truth) and the odometer one (Part V line 33). The Part V row always uses the odometer total, as the
issue asks. The question is the share shown in the mileage log summary (OUT-03, OUT-05).

- A. Keep the measured drive total. The log's share is then higher than the share implied by Part V
  (for example 80% against 70%).
- B. Use the odometer total where readings cover the year, and the measured total elsewhere (flagged).
  The log and Part V agree. The measured total is still shown. This is what v1 planned
  (hist/REFACTOR_BACKLOG.md:6260-6266).

Recommendation: B. It is the conservative direction and keeps one share per vehicle across the
documents. Until Kirill answers, OUT-03 is marked *Open* and the report shows both shares, labeled.

**Q2. Does the alternative Part V row scale commuting miles too (OUT-10)?**

D-22 scales business miles only. If commuting stays measured, the commute miles GPS missed land in
"other personal" on the alternative row as well.

- A. Scale business only, as D-22 says.
- B. Scale business and commuting by the same interval factors, so missed miles are split in
  proportion across all categories.

Recommendation: B, for the same reason as the alternative figure itself. Until Kirill answers, the
alternative row scales business only and marks commuting as unscaled.

Not a question, but worth telling Kirill: under D-22 the primary figure counts only measured business
miles, while the total comes from the odometer. So miles GPS missed (about 15% with Timeline alone)
land in "other personal" on the primary row. The alternative row shows how the split changes when the interval factors are applied (Q2).
