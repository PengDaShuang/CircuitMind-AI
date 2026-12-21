#!/bin/sh
set -eu
CDPATH='' cd "$(dirname "$0")"
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
exec /bin/sh ./start.sh --open-browser
