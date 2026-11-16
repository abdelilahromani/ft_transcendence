COMPOSE := docker compose
APP_URL := http://localhost:8080
HEALTH_URL := $(APP_URL)/health
SERVICE ?=

.DEFAULT_GOAL := up

.PHONY: all check up start stop down restart build rebuild logs ps health test test-e2e clean reset help

all: up

check:
	@command -v docker >/dev/null 2>&1 || { echo "Error: docker is required." >&2; exit 1; }
	@$(COMPOSE) version >/dev/null 2>&1 || { echo "Error: docker compose is required." >&2; exit 1; }
	@command -v curl >/dev/null 2>&1 || { echo "Error: curl is required for the health check." >&2; exit 1; }
	@command -v ss >/dev/null 2>&1 || { echo "Error: the 'ss' command is required for port checks." >&2; exit 1; }
	@test -f backend/.env || { echo "Error: backend/.env is required." >&2; exit 1; }
	@$(COMPOSE) config --quiet
	@running_services="$$($(COMPOSE) ps --status running --services 2>/dev/null)"; \
	for service_port in "postgres 5432" "backend 3000" "nginx 8080"; do \
		set -- $$service_port; \
		service=$$1; \
		port=$$2; \
		if ss -H -ltn "sport = :$$port" 2>/dev/null | grep -q . \
			&& ! printf '%s\n' "$$running_services" | grep -qx "$$service"; then \
			echo "Error: port $$port is already used outside this Docker Compose stack." >&2; \
			echo "Stop the process using port $$port, then run make again." >&2; \
			exit 1; \
		fi; \
	done

up: check
	@echo "Building and starting TeamRoom..."
	@$(COMPOSE) up -d --build --remove-orphans
	@echo "Waiting for the backend health check..."
	@attempt=0; \
	until curl --silent --show-error --fail "$(HEALTH_URL)" >/dev/null 2>&1; do \
		attempt=$$((attempt + 1)); \
		if [ $$attempt -ge 60 ]; then \
			echo "Error: TeamRoom did not become ready within 60 seconds." >&2; \
			$(COMPOSE) ps; \
			exit 1; \
		fi; \
		sleep 1; \
	done
	@echo "TeamRoom is ready at $(APP_URL)"

start: check
	@$(COMPOSE) up -d --remove-orphans
	@echo "TeamRoom containers started. Run 'make health' to check readiness."

stop:
	@$(COMPOSE) stop

down:
	@$(COMPOSE) down --remove-orphans

restart:
	@$(MAKE) --no-print-directory down
	@$(MAKE) --no-print-directory up

build: check
	@$(COMPOSE) build $(SERVICE)

rebuild: check
	@$(COMPOSE) build --no-cache $(SERVICE)
	@$(COMPOSE) up -d --remove-orphans $(SERVICE)

logs:
	@$(COMPOSE) logs -f $(SERVICE)

ps:
	@$(COMPOSE) ps

health:
	@curl --silent --show-error --fail "$(HEALTH_URL)"
	@echo

test:
	@$(COMPOSE) exec -T backend npm test

test-e2e:
	@$(COMPOSE) exec -T \
		-e NGINX_E2E=1 \
		-e NGINX_BASE_URL=http://nginx \
		backend ./node_modules/.bin/tsx --test tests/nginx-stack.test.ts

clean: down

reset:
	@echo "Removing containers, PostgreSQL data, and uploaded avatars..."
	@$(COMPOSE) down --volumes --remove-orphans

help:
	@echo "TeamRoom commands:"
	@echo "  make                         Build and start the complete application"
	@echo "  make up                      Same as 'make'"
	@echo "  make start                   Start existing images without rebuilding"
	@echo "  make stop                    Stop containers without removing them"
	@echo "  make down                    Stop and remove containers; keep all data"
	@echo "  make restart                 Rebuild and restart the complete application"
	@echo "  make build                   Build all images"
	@echo "  make build SERVICE=backend   Build one service"
	@echo "  make rebuild                 Rebuild all images without Docker cache"
	@echo "  make rebuild SERVICE=nginx   Rebuild one service without Docker cache"
	@echo "  make logs                    Follow all container logs"
	@echo "  make logs SERVICE=backend    Follow one service's logs"
	@echo "  make ps                      Show container status"
	@echo "  make health                  Check Nginx-to-backend health"
	@echo "  make test                    Run the backend test suite"
	@echo "  make test-e2e                Run the real Docker/Nginx integration test"
	@echo "  make clean                   Stop containers and keep persistent data"
	@echo "  make reset                   Delete containers, database, and avatars"
	@echo "  make help                    Show this help"
