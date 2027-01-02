#!/usr/bin/env sh
set -e
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "需要 Node.js 24 或更高版本。请先安装：https://nodejs.org/"
  exit 1
fi
exec node scripts/launcher/launch.mjs "$@"
