#!/usr/bin/env bash
# Secret scan that prints only WHERE something matched (file:line or commit:file), never the matched text.
#   scripts/scan-secrets.sh --staged   what is about to be committed (used by the pre-commit hook)
#   scripts/scan-secrets.sh --all      working tree plus every commit on every branch and tag (used by CI)
# Exit 1 on any hit. If gitleaks is installed it runs as well.
set -u
mode="${1:---staged}"
cd "$(git rev-parse --show-toplevel)"

PATTERNS=(
  '(^|[^A-Za-z0-9])S[A-Z2-7]{55}([^A-Za-z0-9]|$)'                                           # Stellar secret key
  'sk_(live|test)_[A-Za-z0-9]{10,}'                               # payment-style secret keys
  '-----BEGIN [A-Z ]*PRIVATE KEY-----'                            # PEM private keys
  '(api[_-]?key|secret|token|password)[A-Za-z_]*["'"'"']?[[:space:]]*[:=][[:space:]]*["'"'"'][A-Za-z0-9+/_=-]{20,}["'"'"']'  # key = "long literal"
)
# Files that must never be committed (the .example files are fine).
FORBIDDEN='(^|/)\.env($|\.[^/]*$)|\.pem$|\.key$|(^|/)\.stellar/|(^|/)\.soroban/|(^|/)\.vercel/'
ALLOWED='(^|/)\.env\.example$'

fail=0
report() { echo "  $1"; fail=1; }

echo "scan-secrets ($mode): matches are shown as locations only"

if [ "$mode" = "--staged" ]; then
  while IFS= read -r f; do
    [[ "$f" =~ $ALLOWED ]] && continue
    [[ "$f" =~ $FORBIDDEN ]] && report "forbidden file staged: $f"
  done < <(git diff --cached --name-only --diff-filter=ACMR)
  for p in "${PATTERNS[@]}"; do
    while IFS= read -r loc; do report "possible secret at $loc"; done < <(git grep --cached -I -n -o -E "$p" -- . ':!web/package-lock.json' ':!Cargo.lock' 2>/dev/null | awk -F: '{print $1":"$2}')
  done
  command -v gitleaks >/dev/null && { gitleaks protect --staged --redact -v >/dev/null 2>&1 || report "gitleaks flagged the staged changes"; }
else
  while IFS= read -r f; do
    [[ "$f" =~ $ALLOWED ]] && continue
    [[ "$f" =~ $FORBIDDEN ]] && report "forbidden file tracked: $f"
  done < <(git ls-files)
  while IFS= read -r f; do
    [[ "$f" =~ $ALLOWED ]] && continue
    [[ "$f" =~ $FORBIDDEN ]] && report "forbidden file in history: $f"
  done < <(git log --all --name-only --pretty=format: | sort -u)
  revs=$(git rev-list --all)
  for p in "${PATTERNS[@]}"; do
    while IFS= read -r loc; do report "possible secret in working tree at $loc"; done < <(git grep -I -n -o -E "$p" -- . ':!web/package-lock.json' ':!Cargo.lock' 2>/dev/null | awk -F: '{print $1":"$2}')
    # shellcheck disable=SC2086
    while IFS= read -r loc; do report "possible secret in history at ${loc:0:8}:${loc#*:}"; done < <(for r in $revs; do git grep -I -l -E "$p" "$r" -- . ':!web/package-lock.json' ':!Cargo.lock' 2>/dev/null; done | sort -u)
  done
  command -v gitleaks >/dev/null && { gitleaks detect --redact >/dev/null 2>&1 || report "gitleaks flagged the history"; }
fi

if [ "$fail" -ne 0 ]; then
  echo "FAIL: remove the secret, rotate it if it was ever pushed, and keep real values in .env.local only."
  exit 1
fi
echo "PASS: nothing found."
