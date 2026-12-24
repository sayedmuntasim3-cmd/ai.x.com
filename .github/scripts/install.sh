#!/usr/bin/env bash
# Installs system packages for a film's job. One package mirror that hangs cost Deepwater (run 51495794150, 24 Dec 2026) a render part after
# three tries of six minutes at the same mirror: from the second try the packages come from another one, a silent connection is dropped
# after 20 seconds, and a stopped try says what it was waiting for.
# usage: bash .github/scripts/install.sh PACKAGE...
missing=()
for p in "$@"; do dpkg-query -W -f='${Status}' "$p" 2>/dev/null | grep -q "install ok installed" || missing+=("$p"); done
[ ${#missing[@]} = 0 ] && exit 0
etc=${APT_ETC:-/etc/apt} log=$(mktemp) code=1
opts=(-o Acquire::http::Timeout=20 -o Acquire::https::Timeout=20 -o Acquire::Retries=2 -o DPkg::Lock::Timeout=90)
mirrors=("" "http://archive.ubuntu.com/ubuntu" "http://mirrors.edge.kernel.org/ubuntu")
for n in 0 1 2; do
  if [ -n "${mirrors[$n]}" ]; then
    # GitHub's machines read their mirrors from apt-mirrors.txt; older ones name them in the source files.
    for f in "$etc/apt-mirrors.txt" "$etc/sources.list" "$etc"/sources.list.d/ubuntu*; do
      [ -f "$f" ] || continue
      if [ "$f" = "$etc/apt-mirrors.txt" ]; then echo "${mirrors[$n]}/" | sudo tee "$f" > /dev/null
      else sudo sed -i -E "s#https?://[a-z0-9.-]+/ubuntu/?#${mirrors[$n]}/#g" "$f"; fi
    done
  fi
  # A try that was stopped half way can leave the package list half set up.
  [ "$n" = 0 ] || sudo timeout -k 10 120 dpkg --configure -a >> "$log" 2>&1
  if sudo timeout -k 30 "${INSTALL_SECONDS:-240}" apt-get "${opts[@]}" update >> "$log" 2>&1 \
    && sudo DEBIAN_FRONTEND=noninteractive timeout -k 30 "${INSTALL_SECONDS:-240}" apt-get "${opts[@]}" install -y "${missing[@]}" >> "$log" 2>&1; then exit 0; else code=$?; fi
  echo "::warning::Installing ${missing[*]}: try $((n + 1)) of 3 stopped (exit $code). Last words: $(tail -n 3 "$log" | tr '\n' ' ' | cut -c1-300)"
  [ "$n" = 2 ] || sleep "${AGAIN_WAIT:-10}"
done
exit "$code"
