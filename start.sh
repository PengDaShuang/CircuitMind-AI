#!/bin/sh
set -eu
CDPATH='' cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  printf '%s\n' '请安装 Node.js 22.14.0 或更高版本及 npm，再重新打开终端。' >&2
  exit 1
fi
node scripts/check-runtime.cjs
exec node scripts/launch.mjs "$@"
