#!/usr/bin/env bash
# Fails when a tracked text file, or the pull request title and description passed in PR_TEXT,
# contains Cyrillic. The repository and everything on GitHub stay in English (CLAUDE.md rule 9).
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

status=0

# <<>> opens file names literally, so names with leading spaces or pipes cannot skip the check.
if ! git grep -z -I --name-only -e '' | xargs -0 -r perl -CSD -e '
  while (<<>>) {
    if (/\p{Cyrillic}/) { print "$ARGV:$.: Cyrillic text\n"; $bad = 1 }
    close ARGV if eof;
  }
  exit($bad ? 1 : 0)'; then
  status=1
fi

if [ -n "${PR_TEXT:-}" ] && printf '%s' "$PR_TEXT" | perl -CSD -0777 -ne 'exit(/\p{Cyrillic}/ ? 0 : 1)'; then
  echo "Pull request title or description: Cyrillic text"
  status=1
fi

if [ "$status" -ne 0 ]; then
  echo "Write it in English. Russian belongs only in chat replies to Kirill (CLAUDE.md rule 9)."
fi
exit "$status"
