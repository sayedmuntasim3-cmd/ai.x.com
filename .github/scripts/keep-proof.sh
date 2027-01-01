#!/usr/bin/env bash
# Keep a proof's out/ folder on the branch claude/library-proof-out under <dir>, beside earlier proofs (several jobs may push at once).
# usage: keep-proof.sh <dir> <commit message>
set -u
D="$1"; MSG="$2"
ls out >/dev/null 2>&1 || { echo "nothing to keep"; exit 0; }
W=$(mktemp -d)
for try in 1 2 3 4 5 6; do
  rm -rf "$W/b"; mkdir -p "$W/b"; cd "$W/b" || exit 0
  git init -q; git config user.name "github-actions[bot]"; git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
  git remote add origin "$(git -C "$GITHUB_WORKSPACE" remote get-url origin)"
  git -C "$GITHUB_WORKSPACE" config --get-all http.https://github.com/.extraheader | while read -r h; do git config --add http.https://github.com/.extraheader "$h"; done
  if git fetch -q --depth 1 origin claude/library-proof-out; then git checkout -q -B out FETCH_HEAD; else git checkout -q --orphan out; fi
  mkdir -p "$D"; cp -r "$GITHUB_WORKSPACE"/out/* "$D"/ 2>/dev/null || true
  rm -rf "$D"/*.tmp
  git add "$D"; git commit -qm "$MSG" || { echo "nothing new"; exit 0; }
  git push -q origin out:claude/library-proof-out && { echo "kept in $D"; exit 0; }
  cd "$GITHUB_WORKSPACE"; sleep $((RANDOM % 20 + 5))
done
echo "::warning::not kept"
