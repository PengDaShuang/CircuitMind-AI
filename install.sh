#!/bin/sh
# 安装锁文件指定的开发依赖，并重新构建前端、后端。
set -eu
CDPATH='' cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  printf '%s\n' '请先安装 Node.js 22.14.0 或更高版本及 npm，再重新打开终端。' >&2
  exit 1
fi
node scripts/check-runtime.cjs
npm ci --include=dev --no-audit --no-fund
npm run build
if [ -z "${CIRCUITMIND_INSTALL_FROM_START:-}" ]; then
  printf '%s\n' '构建完成。运行 sh start.sh 或双击 start.command 启动。'
fi
