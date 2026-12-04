# Synthetic fixtures

Small, hand-made scenarios for unit tests: two pickups in one stop, a short drive between
stores in the same plaza, a stop with no order during a dash, and so on.

Rules:

- Everything here is invented. Coordinates, times and store names must not come from real exports.
- Keep each fixture tiny and focused on one rule; name the file after the rule ID it exercises,
  for example `EVT-01-two-pickups-one-stop.json`.
- Fixtures derived from real data (golden datasets) never go into this public repository.
  They live in the private fixtures repository; see docs/DECISIONS.md, D-11.
