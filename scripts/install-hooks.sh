#!/usr/bin/env bash
# One-time setup per clone: use the repo's hooks folder.
set -e
cd "$(git rev-parse --show-toplevel)"
git config core.hooksPath scripts/hooks
chmod +x scripts/hooks/pre-commit scripts/scan-secrets.sh
echo "Pre-commit secret scan installed (core.hooksPath = scripts/hooks)."
