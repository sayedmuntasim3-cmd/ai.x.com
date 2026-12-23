#!/usr/bin/env bash
# A step that stumbles once (a package mirror, a download, a hung program) gets another try before it costs a whole film.
# usage: bash .github/scripts/again.sh TRIES MINUTES 'command line'
# Each try is stopped after MINUTES. The last try's exit code is the step's.
tries=$1 minutes=$2 line=$3 code=1
for n in $(seq 1 "$tries"); do
  timeout -k 30 "${minutes}m" bash -eo pipefail -c "$line" && exit 0
  code=$?
  echo "::warning::Try $n of $tries stopped (exit $code$([ $code = 124 ] && echo ", over $minutes minutes")): ${line:0:100}"
  [ "$n" = "$tries" ] || sleep "${AGAIN_WAIT:-$((n * 10))}"
done
exit "$code"
