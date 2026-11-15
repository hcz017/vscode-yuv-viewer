#!/usr/bin/env bash
# Build a installable .vsix in the project root.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

if [[ -d "${HOME}/.local/node/bin" ]]; then
  export PATH="${HOME}/.local/node/bin:${PATH}"
fi

if ! command -v npm >/dev/null 2>&1; then
  echo "error: npm not found. Install Node.js or add it to PATH." >&2
  exit 1
fi

npm install
npm run package

vsix="$(find "$root" -maxdepth 1 -name '*.vsix' -print | sort | tail -n 1)"
if [[ -z "${vsix}" ]]; then
  echo "error: .vsix was not produced." >&2
  exit 1
fi

echo "Extension package: ${vsix}"
