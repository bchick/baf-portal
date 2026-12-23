#!/usr/bin/env bash
# Unpack the newest data release (tag data-v*) into site/public/data/.
# Writes found=true|false to $GITHUB_OUTPUT. Needs GH_TOKEN and GH_REPO.
set -euo pipefail
tag=$(gh release list --limit 200 --json tagName,createdAt \
      --jq 'map(select(.tagName | startswith("data-v"))) | sort_by(.createdAt) | last | .tagName // ""')
if [ -z "$tag" ]; then
  echo "::warning::No data release yet. Run the Data build workflow first."
  echo "found=false" >> "$GITHUB_OUTPUT"
  exit 0
fi
tmp=$(mktemp -d)
gh release download "$tag" --pattern 'baf-portal-data-*.zip' --dir "$tmp"
mkdir -p site/public/data
unzip -q "$tmp"/baf-portal-data-*.zip -d site/public/data
test -s site/public/data/latest.json
echo "Using $tag"
echo "found=true" >> "$GITHUB_OUTPUT"
