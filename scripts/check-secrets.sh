#!/usr/bin/env bash
# Fails when tracked files contain something that looks like a secret.
# Used by .github/workflows/pages.yml; run locally the same way: bash scripts/check-secrets.sh
# Only real values count: documentation may mention the bare name STEAM_API_KEY.
set -u
fail=0
exclude=(-- . ':!package-lock.json' ':!**/package-lock.json' ':!*.jpg' ':!*.png' ':!scripts/check-secrets.sh')

if git ls-files | grep -E '(^|/)\.dev\.vars$'; then
  echo "::error::.dev.vars is tracked"
  fail=1
fi

# STEAM_API_KEY = "<32 hex>" (Steam Web API keys are 32 hex characters), with = or :
if git grep -nE "STEAM_API_KEY[[:space:]]*[=:][[:space:]]*[\"']?[0-9A-Fa-f]{32}" "${exclude[@]}"; then
  echo "::error::STEAM_API_KEY value found"
  fail=1
fi

# 32-character hex blocks on their own (API keys, tokens)
if git grep -nE '(^|[^0-9A-Fa-f])[0-9A-Fa-f]{32}([^0-9A-Fa-f]|$)' "${exclude[@]}"; then
  echo "::error::32-character hex block found"
  fail=1
fi

exit $fail
