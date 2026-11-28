#!/usr/bin/env bash
set -euo pipefail

if [[ -z "${PLAYWRIGHT_BROWSERS_PATH:-}" ]]; then
  cluster_cache="/goinfre/${USER:-$(id -un)}/ms-playwright"
  if [[ -d "$(dirname "$cluster_cache")" ]]; then
    export PLAYWRIGHT_BROWSERS_PATH="$cluster_cache"
  fi
fi

if [[ -z "${E2E_EDGE_EXECUTABLE:-}" ]]; then
  cluster_edge="/goinfre/${USER:-$(id -un)}/ms-edge/extracted/opt/microsoft/msedge/msedge"
  if [[ -x "$cluster_edge" ]]; then
    export E2E_EDGE_EXECUTABLE="$cluster_edge"
  fi
fi

exec ./node_modules/.bin/playwright test "$@"
