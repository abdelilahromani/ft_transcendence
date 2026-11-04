#!/usr/bin/env bash

set -Eeuo pipefail
trap 'printf "Error: setup failed at line %s.\n" "$LINENO" >&2' ERR

PROJECT_ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
CLUSTER_USER="${USER:-$(id -un 2>/dev/null || true)}"
GOINFRE_DIR="${GOINFRE_DIR:-/goinfre/${CLUSTER_USER}}"
PREPARE_DATABASE=true
SEED_DATABASE=false

usage() {
  cat <<'HELP'
Usage: ./scripts/setup-cluster.sh [--skip-database] [--seed]

Install locked dependencies in goinfre, audit and build both applications,
then prepare PostgreSQL and run backend tests. No root or sudo required.

  --skip-database  Skip Docker, migrations, seed and backend tests.
  --seed           Reset the development database before tests.
  -h, --help       Show this help.
HELP
}

for option in "$@"; do
  case "$option" in
    --skip-database) PREPARE_DATABASE=false ;;
    --seed) SEED_DATABASE=true ;;
    -h|--help) usage; exit 0 ;;
    *) printf 'Error: unknown option %s.\n' "$option" >&2; usage >&2; exit 2 ;;
  esac
done

if "$SEED_DATABASE" && ! "$PREPARE_DATABASE"; then
  echo 'Error: --seed cannot be combined with --skip-database.' >&2
  exit 2
fi

require_command() {
  command -v "$1" >/dev/null 2>&1 || {
    printf "Error: '%s' is required but was not found.\n" "$1" >&2
    exit 1
  }
}

for command in node npm sha256sum; do
  require_command "$command"
done

node -e '
  const [major, minor] = process.versions.node.split(".").map(Number);
  const supported =
    (major === 20 && minor >= 19) ||
    (major === 22 && minor >= 13) ||
    major >= 24;
  if (!supported) {
    console.error("Error: use Node.js 22.13+ (22.x) or 24+.");
    process.exit(1);
  }
'

if [[ ! -d "$GOINFRE_DIR" || ! -w "$GOINFRE_DIR" || ! -O "$GOINFRE_DIR" ]]; then
  echo 'Error: GOINFRE_DIR must be your writable personal goinfre directory.' >&2
  exit 1
fi

for workspace in backend frontend; do
  [[ -f "$PROJECT_ROOT/$workspace/package.json" ]] || {
    printf 'Error: %s/package.json is missing.\n' "$workspace" >&2
    exit 1
  }
  [[ -f "$PROJECT_ROOT/$workspace/package-lock.json" ]] || {
    printf 'Error: %s/package-lock.json is missing.\n' "$workspace" >&2
    exit 1
  }
done

[[ -f "$PROJECT_ROOT/backend/.env" ]] || {
  echo 'Error: backend/.env is required. Copy backend/.env.example and set valid values.' >&2
  exit 1
}

GOINFRE_DIR="$(cd -- "$GOINFRE_DIR" && pwd -P)"
PROJECT_KEY="$(printf '%s' "$PROJECT_ROOT" | sha256sum | cut -c1-16)"
CACHE_ROOT="$GOINFRE_DIR/cache/ft_transcendence/$PROJECT_KEY"

mkdir -p "$GOINFRE_DIR/cache/npm" "$CACHE_ROOT"/{cache,tmp,backend,frontend}
export npm_config_cache="$GOINFRE_DIR/cache/npm"
export XDG_CACHE_HOME="$CACHE_ROOT/cache"
export TMPDIR="$CACHE_ROOT/tmp"

if "$PREPARE_DATABASE"; then
  require_command docker
  docker compose version >/dev/null 2>&1
  if ! docker info >/dev/null 2>/dev/null; then
    echo 'Error: Docker is installed, but its daemon is not accessible.' >&2
    exit 1
  fi
  docker_root="$(docker info --format '{{.DockerRootDir}}' 2>/dev/null)"
  [[ "$docker_root" == "$GOINFRE_DIR"/* ]] || {
    echo 'Error: Docker storage must be configured inside your personal goinfre.' >&2
    exit 1
  }
fi

link_directory() {
  local source="$1" target="$2"
  mkdir -p "$(dirname -- "$source")" "$target"

  if [[ -L "$source" ]]; then
    [[ "$(readlink -- "$source")" == "$target" ]] || {
      printf 'Error: %s points to a different location.\n' "$source" >&2
      exit 1
    }
  elif [[ -e "$source" ]]; then
    printf 'Error: move the existing %s directory before running setup.\n' "$source" >&2
    exit 1
  else
    ln -s -- "$target" "$source"
  fi
}

install_workspace() {
  local workspace="$1"
  local source_dir="$PROJECT_ROOT/$workspace"
  local target_dir="$CACHE_ROOT/$workspace"

  link_directory "$source_dir/node_modules" "$target_dir/node_modules"
  link_directory "$source_dir/dist" "$target_dir/dist"
  cp -- "$source_dir/package.json" "$source_dir/package-lock.json" "$target_dir/"

  printf '\nInstalling %s dependencies...\n' "$workspace"
  npm --prefix "$target_dir" ci --include=dev --no-audit --no-fund

  printf 'Auditing %s runtime dependencies...\n' "$workspace"
  npm --prefix "$target_dir" audit --omit=dev --audit-level=low
}

install_workspace backend
install_workspace frontend

printf '\nVerifying backend runtime dependencies...\n'
node - "$CACHE_ROOT/backend/node_modules" <<'NODE'
const modules = process.argv[2];
const packages = [
  "@prisma/adapter-pg",
  "@prisma/client",
  "argon2",
  "cookie",
  "cookie-parser",
  "cors",
  "dotenv",
  "engine.io",
  "express",
  "express-rate-limit",
  "jsonwebtoken",
  "pg",
  "socket.io",
  "zod",
];
const typePackages = [
  "@types/cookie-parser",
  "@types/cors",
  "@types/express",
  "@types/jsonwebtoken",
  "@types/node",
];

require("node:http");
for (const packageName of packages) {
  require.resolve(packageName, { paths: [modules] });
}
for (const packageName of typePackages) {
  require.resolve(`${packageName}/package.json`, { paths: [modules] });
}
NODE

link_directory \
  "$PROJECT_ROOT/backend/src/generated/prisma" \
  "$CACHE_ROOT/backend/generated-prisma"
link_directory \
  "$PROJECT_ROOT/frontend/test-results" \
  "$CACHE_ROOT/frontend/test-results"
link_directory \
  "$PROJECT_ROOT/frontend/playwright-report" \
  "$CACHE_ROOT/frontend/playwright-report"

printf '\nChecking backend...\n'
(
  cd "$PROJECT_ROOT/backend"
  ./node_modules/.bin/prisma generate --config prisma7.config.ts --no-hints
  ./node_modules/.bin/prisma validate --config prisma7.config.ts
  npm run typecheck
  ./node_modules/.bin/tsup src/server.ts \
    --format esm \
    --out-dir "$CACHE_ROOT/backend/dist" \
    --clean \
    --external dotenv
)

printf '\nChecking frontend...\n'
(
  cd "$PROJECT_ROOT/frontend"
  npm run lint
  npm run build
)

if "$PREPARE_DATABASE"; then
  printf '\nStarting PostgreSQL...\n'
  docker compose -f "$PROJECT_ROOT/docker-compose.yml" up -d postgres

  for attempt in {1..30}; do
    if docker compose -f "$PROJECT_ROOT/docker-compose.yml" \
      exec -T postgres pg_isready -U teamroom -d teamroom >/dev/null 2>&1; then
      break
    fi
    if [[ "$attempt" -eq 30 ]]; then
      echo 'Error: PostgreSQL did not become ready in time.' >&2
      exit 1
    fi
    sleep 1
  done

  printf '\nMigrating and testing backend...\n'
  (
    cd "$PROJECT_ROOT/backend"
    ./node_modules/.bin/prisma migrate deploy --config prisma7.config.ts
    if "$SEED_DATABASE"; then npm run seed; fi
    npm test
  )
fi

cat <<'DONE'

Cluster setup complete.
Start backend:  cd backend && npm run dev
Start frontend: cd frontend && npm run dev
DONE
