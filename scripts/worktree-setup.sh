#!/usr/bin/env bash
set -euo pipefail

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"

if [[ $# -gt 1 ]]; then
  echo "Usage: $0 [repo-root]" >&2
  exit 1
fi

if [[ $# -gt 0 ]]; then
  repo_root="$1"
  repo_root="$(cd -- "$repo_root" && pwd)"
else
  repo_root="$(cd -- "$script_dir/.." && pwd)"
fi

cd "$repo_root"

if [[ ! -f package-lock.json ]]; then
  echo "Error: package-lock.json is required at repo root: $repo_root" >&2
  exit 1
fi

npm ci

if [[ -f .env.example && ! -f .env.local ]]; then
  cp .env.example .env.local
  echo "Created .env.local from .env.example. Review local env values manually before running the app."
fi

echo "Convex/dev servers are not started by this hook. Convex ownership rules still apply."
echo "Setup complete."
