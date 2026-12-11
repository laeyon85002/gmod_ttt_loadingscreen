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

# git grep: 0 = match, 1 = no match, >= 2 = error (which must not pass silently).
check() {
  local message=$1 pattern=$2 code
  git grep -nE "$pattern" "${exclude[@]}"
  code=$?
  if [ "$code" -eq 0 ]; then
    echo "::error::$message"
    fail=1
  elif [ "$code" -ge 2 ]; then
    echo "::error::git grep failed (exit $code)"
    fail=1
  fi
}

# STEAM_API_KEY = "<32 hex>" (Steam Web API keys are 32 hex characters), with = or :
check "STEAM_API_KEY value found" "STEAM_API_KEY[[:space:]]*[=:][[:space:]]*[\"']?[0-9A-Fa-f]{32}"

# 32-character hex blocks on their own (API keys, tokens)
check "32-character hex block found" '(^|[^0-9A-Fa-f])[0-9A-Fa-f]{32}([^0-9A-Fa-f]|$)'

exit $fail
