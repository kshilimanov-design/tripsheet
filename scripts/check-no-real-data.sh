#!/usr/bin/env bash
# Guard for a PUBLIC repository: fail if raw personal data or databases are tracked by git.
# Real exports (Google Timeline, DoorDash, dashcam) and anything derived from them must never
# be committed here, not even "anonymized" ones. See CLAUDE.md, hard rule 1.
set -euo pipefail

status=0

# 1. File types that only ever hold raw exports, tracks, video or databases.
forbidden=$(git ls-files | grep -Ei '\.(db|sqlite3?|gpx|kml|nmea|mp4|mov)$|(^|/)(Timeline|location-history|Records)[^/]*\.json$' || true)

# 2. CSV files are allowed only as small synthetic fixtures.
csv=$(git ls-files | grep -Ei '\.csv$' | grep -Ev '^tests/fixtures/synthetic/' || true)

# 3. Large files are suspicious in this repository (the lockfile is the only exception).
large=$(git ls-files -z | xargs -0 -r du -k 2>/dev/null | awk '$1 > 2048 && $2 != "package-lock.json" {print $2}' || true)

if [ -n "$forbidden" ]; then
  echo "::error::Raw data, track or database files are tracked:"
  echo "$forbidden"
  status=1
fi
if [ -n "$csv" ]; then
  echo "::error::CSV files outside tests/fixtures/synthetic/:"
  echo "$csv"
  status=1
fi
if [ -n "$large" ]; then
  echo "::error::Files larger than 2 MB:"
  echo "$large"
  status=1
fi

if [ "$status" -eq 0 ]; then
  echo "No raw data found."
fi
exit "$status"
