#!/usr/bin/env bash

set -Eeuo pipefail

PROJECT_ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
CLUSTER_USER="${USER:-$(id -un)}"
CLUSTER_CACHE_ROOT="/goinfre/${CLUSTER_USER}/cache/ft_transcendence"
NPM_CACHE_DIR="/goinfre/${CLUSTER_USER}/cache/npm"

require_command() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "Error: '$1' is required but was not found." >&2
    exit 1
  fi
}

install_workspace() {
  local workspace_name="$1"
  local source_dir="${PROJECT_ROOT}/${workspace_name}"
  local target_dir="${CLUSTER_CACHE_ROOT}/${workspace_name}"
  local modules_link="${source_dir}/node_modules"

  if [[ ! -f "${source_dir}/package.json" || ! -f "${source_dir}/package-lock.json" ]]; then
    echo "Error: ${workspace_name} is missing package.json or package-lock.json." >&2
    exit 1
  fi

  mkdir -p "${target_dir}"
  cp "${source_dir}/package.json" "${source_dir}/package-lock.json" "${target_dir}/"

  if [[ -e "${modules_link}" && ! -L "${modules_link}" ]]; then
    echo "Error: ${modules_link} exists and is not a symbolic link." >&2
    echo "Move it out of the way before running this script." >&2
    exit 1
  fi

  ln -sfn "${target_dir}/node_modules" "${modules_link}"

  echo
  echo "Installing ${workspace_name} dependencies in ${target_dir}..."
  (
    cd "${target_dir}"
    npm_config_cache="${NPM_CACHE_DIR}" npm ci
  )
}

require_command npm
require_command docker

if [[ ! -d "/goinfre/${CLUSTER_USER}" ]]; then
  echo "Error: /goinfre/${CLUSTER_USER} is not available on this machine." >&2
  exit 1
fi

mkdir -p "${NPM_CACHE_DIR}"

install_workspace backend
install_workspace frontend

echo
echo "Generating and checking the backend..."
(
  cd "${PROJECT_ROOT}/backend"
  ./node_modules/.bin/prisma generate --no-hints
  ./node_modules/.bin/prisma validate
  npm run typecheck
  npm run build
)

echo
echo "Checking the frontend..."
(
  cd "${PROJECT_ROOT}/frontend"
  npm run lint
  npm run build
)

if [[ ! -f "${PROJECT_ROOT}/backend/.env" ]]; then
  echo "Error: backend/.env is required before the database can be prepared." >&2
  exit 1
fi

echo
echo "Starting PostgreSQL..."
(
  cd "${PROJECT_ROOT}"
  docker compose up -d postgres

  for attempt in {1..30}; do
    if docker compose exec -T postgres pg_isready -U teamroom -d teamroom >/dev/null 2>&1; then
      break
    fi

    if [[ "${attempt}" -eq 30 ]]; then
      echo "Error: PostgreSQL did not become ready in time." >&2
      exit 1
    fi

    sleep 1
  done
)

echo
echo "Applying migrations and seeding the database..."
(
  cd "${PROJECT_ROOT}/backend"
  ./node_modules/.bin/prisma migrate deploy
  npm run seed
  npm test
)

echo
echo "Cluster setup complete."
echo "Start the backend with:  cd backend && npm run dev"
echo "Start the frontend with: cd frontend && npm run dev"
