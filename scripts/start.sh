#!/usr/bin/env bash
set -euo pipefail

source .env 2>/dev/null || true

PORT="${NITRO_PORT:-3000}"

echo "[IP Scanner] 啟動 Nitro server，port: $PORT"
exec node .output/server/index.mjs
