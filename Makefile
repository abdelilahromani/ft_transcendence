COMPOSE := docker compose
APP_URL := https://localhost:8443

.DEFAULT_GOAL := up

.PHONY: up start stop down restart build rebuild logs

up:
	$(COMPOSE) up -d --build
	@echo "TeamRoom is available at $(APP_URL)"

start:
	$(COMPOSE) up -d
	@echo "TeamRoom is available at $(APP_URL)"

stop:
	$(COMPOSE) stop

down:
	$(COMPOSE) down

restart:
	$(COMPOSE) down
	$(COMPOSE) up -d --build
	@echo "TeamRoom is available at $(APP_URL)"

build:
	$(COMPOSE) build

rebuild:
	$(COMPOSE) build --no-cache
	$(COMPOSE) up -d
	@echo "TeamRoom is available at $(APP_URL)"

logs:
	$(COMPOSE) logs -f
