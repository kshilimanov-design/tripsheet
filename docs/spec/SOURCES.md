# Input sources

The formats Tripsheet reads, with the quirks v1 learned the hard way. Verify every detail against the
first fresh export (phase 1) and update this file. Examples here are invented: never paste real values.

## Google Maps Timeline (Android, on-device export)

Kirill's phone is Android, so the source is the Timeline export from the Google Maps app on the phone.
The file is JSON with a top-level `semanticSegments` array; other top-level keys may be present, and v1
reads only this one. A file with an unknown structure (for example from another app version) is rejected
with a clear message instead of being half-parsed (SRC-01).

Each segment has `startTime` and `endTime` (ISO 8601 with a UTC offset) and exactly one of these keys:

| Key | Contents | Used for |
| --- | --- | --- |
| `visit` | Time at a place: `topCandidate.placeLocation.latLng`, `topCandidate.semanticType` (`HOME`, `UNKNOWN`, …), `topCandidate.placeId`, probabilities | Stop candidates, home detection |
| `activity` | Google's reading of a movement: `start.latLng`, `end.latLng`, `distanceMeters`, `topCandidate.type` (`IN_PASSENGER_VEHICLE`, `WALKING`, `CYCLING`, …), probabilities | Trip candidates, distances |
| `timelinePath` | Raw points about a minute apart in fixed two-hour windows: `[{ point, time }]` | Trip waypoints, lost-movement detection |

Coordinates are strings such as `"12.3456789°, -45.6789012°"` with the degree sign U+00B0 (SRC-02,
implemented in src/core/geo.ts).

Known quirks:

- `timelinePath` windows overlap `visit` and `activity` segments. They are a parallel backdrop, not a
  third kind of event.
- For a round trip (start close to end), `distanceMeters` can be the displacement, close to zero,
  instead of the path length; v1 saw it as low as 0.2% of the path (DIST-02).
- `distanceMeters` can also be shorter than the straight line between the trip's own endpoints, which is
  impossible (DIST-03).
- `placeLocation` can be the place's canonical coordinate rather than a fresh GPS fix, so repeated
  visits may report identical coordinates (v1 T6.85).
- Google misses some short stops entirely; order events then fall inside a trip (EVT-02).
- Google cannot tell the user's own car from a taxi; `taxi` is set by the user only.

## DoorDash earnings export (CSV)

Columns: `ORDER_CREATED_TIME`, `ACTUAL_PICKUP_TIME`, `ACTUAL_DELIVERY_TIME`, `STORE_NAME`,
`TOTAL_ITEM_COUNT`, `SUBTOTAL_IN_CENTS`, `ORDER_STATUS`. Check the column set of the fresh export.

- Timestamps are UTC with up to nine fractional digits, for example `2026-01-01 18:00:00.123456789`.
  Convert to the user's time zone only for display and for local dates.
- Only `Order Delivered` rows appear. Cancelled orders are missing from the export, which is why
  cancelled-order inference exists (CAN rules).
- Each row gives two events: a pickup at `ACTUAL_PICKUP_TIME` with the store, and a delivery at
  `ACTUAL_DELIVERY_TIME` without a store (SRC-03).
- `STORE_NAME` is used as-is as the store identifier, for example `Chain Name (01234)`, `Name (City)` or
  `Name`. The text in parentheses is often a city or a street shared by many unrelated restaurants, so it
  is never parsed into a key (VEN-05).
- Rows missing either time are skipped with a warning; identical events are collapsed (SRC-04).
- The pickup time is when the driver confirms the pickup in the app, so it can come well after arrival at
  the restaurant (EVT-05).

## Dashcam GPS (70mai A810S)

Kirill copies the route data from the camera to the phone over the camera's Wi-Fi. Format, time zone and
sampling rate are documented from the first sample (D-09). Target shape: timestamped fixes
`{ time, lat, lng, speed? }`. Expected use: a second, denser track for waypoints and distances when the
camera was recording (DIST-07).

## Amazon Flex

There is no export to read. Flex trips come from the user's marks: time ranges marked in bulk as Flex
blocks (FLX rules). The app can suggest blocks from visits to the place the user labeled as the Flex
station.

## Data carried over from v1 (one-time import into the vault)

- `mileage_persistent.db` (v1 T6.54): gas stations and persistent labels.
- `mileage.db`: labeled regular locations, store locations learned from pickups, the geocoding cache, and
  Kirill's manual corrections (rows with `user_override = 1`). The corrections also become golden answers
  in the private fixtures repository (D-11).

The mapping from v1 tables to vault records is a phase 1 task.
