#!/usr/bin/env bash
# One-time GitHub setup for itigancov/pith-site. Run by the maintainer, after the first push of `main`
# (the ruleset and Pages need the branch to exist), as a user who administers the repo:
#
#   scripts/setup-github.sh
#
# 1. repo settings: squash merges only, delete the branch after merge
# 2. GitHub Pages, build type "workflow" (deployed by .github/workflows/pages.yml)
# 3. a ruleset on the default branch: only squash-merged PRs, with the `build-and-gate` check green
#    (the job in .github/workflows/ci.yml); no deletion, no force push
# 4. a first deploy
#
# Re-running is safe: each step is skipped or updated when it already exists.
set -euo pipefail

REPO="${REPO:-itigancov/pith-site}"

echo "repo settings"
gh api -X PATCH "repos/$REPO" \
  -F allow_squash_merge=true -F allow_merge_commit=false -F allow_rebase_merge=false \
  -F delete_branch_on_merge=true --silent

echo "pages (workflow build)"
if gh api "repos/$REPO/pages" --silent 2>/dev/null; then
  gh api -X PUT "repos/$REPO/pages" -f build_type=workflow --silent
else
  gh api -X POST "repos/$REPO/pages" -f build_type=workflow --silent
fi

echo "ruleset on the default branch"
RULESET=$(cat <<'JSON'
{
  "name": "main",
  "target": "branch",
  "enforcement": "active",
  "conditions": { "ref_name": { "include": ["~DEFAULT_BRANCH"], "exclude": [] } },
  "rules": [
    { "type": "deletion" },
    { "type": "non_fast_forward" },
    { "type": "pull_request", "parameters": {
        "required_approving_review_count": 0,
        "dismiss_stale_reviews_on_push": false,
        "require_code_owner_review": false,
        "require_last_push_approval": false,
        "required_review_thread_resolution": false,
        "allowed_merge_methods": ["squash"] } },
    { "type": "required_status_checks", "parameters": {
        "strict_required_status_checks_policy": false,
        "required_status_checks": [ { "context": "build-and-gate" } ] } }
  ]
}
JSON
)
EXISTING=$(gh api "repos/$REPO/rulesets" --jq '.[] | select(.name=="main") | .id' || true)
if [ -n "$EXISTING" ]; then
  echo "$RULESET" | gh api -X PUT "repos/$REPO/rulesets/$EXISTING" --input - --silent
else
  echo "$RULESET" | gh api -X POST "repos/$REPO/rulesets" --input - --silent
fi

echo "first deploy"
gh workflow run pages.yml --repo "$REPO"

echo "done: https://itigancov.github.io/pith-site/ goes live when the 'pages' run finishes"
