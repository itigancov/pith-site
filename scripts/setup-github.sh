#!/usr/bin/env bash
# One-time GitHub setup of the two repos behind the site: itigancov/pith-site (source) and itigancov/pith
# (the app; its Pages serves the site, docs/adr/0004). Run by the maintainer, after the first push of `main`
# (the ruleset needs the branch to exist), as a user who administers both repos:
#
#   PITH_DEPLOY_TOKEN=<token> scripts/setup-github.sh
#
# PITH_DEPLOY_TOKEN: a fine-grained PAT (owner itigancov, only itigancov/pith, Actions: read and write),
# made by hand in GitHub settings. Unset, its step is skipped. It is never printed.
#
# pith-site:
#   1. repo settings: squash merges only, delete the branch after merge
#   2. a ruleset on the default branch: only squash-merged PRs, with the `build-and-gate` check green
#      (the job in .github/workflows/ci.yml); no deletion, no force push
#   3. GitHub Pages off
#   4. the secret PITH_DEPLOY_TOKEN (.github/workflows/deploy.yml dispatches pith's deploy with it)
# pith:
#   5. GitHub Pages, build type "workflow"; the repo's homepage is the site
#   6. a deploy (pith's .github/workflows/site.yml)
#
# Re-running is safe: each step is skipped or updated when it already exists.
set -euo pipefail

REPO="${REPO:-itigancov/pith-site}"
APP_REPO="${APP_REPO:-itigancov/pith}"
# where the site lives is known to site.config.mjs only
SITE_URL="$(cd "$(dirname "$0")/.." && env -u SITE_BASE node --input-type=module \
  -e 'import { site, base } from "./site.config.mjs"; console.log(new URL(base, site).href)')"

# 0: GitHub has it; 1: it answers 404. Any other failure stops the script, so no step is skipped by mistake.
exists() {
  local err
  err="$(gh api "$1" --silent 2>&1)" && return 0
  [[ "$err" == *"HTTP 404"* ]] && return 1
  echo "$err" >&2
  exit 1
}

echo "repo settings"
gh api -X PATCH "repos/$REPO" \
  -F allow_squash_merge=true -F allow_merge_commit=false -F allow_rebase_merge=false \
  -F delete_branch_on_merge=true --silent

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

echo "pages off"
if exists "repos/$REPO/pages"; then
  gh api -X DELETE "repos/$REPO/pages" --silent
fi

if [ -n "${PITH_DEPLOY_TOKEN:-}" ]; then
  echo "secret PITH_DEPLOY_TOKEN"
  # on stdin: an argument would show in the process list
  printf '%s' "$PITH_DEPLOY_TOKEN" | gh secret set PITH_DEPLOY_TOKEN --repo "$REPO"
else
  echo "secret PITH_DEPLOY_TOKEN: skipped, the variable is unset"
fi

echo "$APP_REPO: pages (workflow build)"
if exists "repos/$APP_REPO/pages"; then
  gh api -X PUT "repos/$APP_REPO/pages" -f build_type=workflow --silent
else
  gh api -X POST "repos/$APP_REPO/pages" -f build_type=workflow --silent
fi

echo "$APP_REPO: homepage"
gh api -X PATCH "repos/$APP_REPO" -f homepage="$SITE_URL" --silent

echo "$APP_REPO: deploy"
if exists "repos/$APP_REPO/actions/workflows/site.yml"; then
  gh workflow run site.yml --repo "$APP_REPO"
  echo "done: $SITE_URL goes live when the 'site' run on $APP_REPO finishes"
else
  echo "warning: no site.yml on $APP_REPO's main yet. Once it is there: gh workflow run site.yml --repo $APP_REPO" >&2
fi
