all:
	docker compose up -d

up:
	docker compose up -d

down:
	docker compose down

build:
	docker compose up -d --build

rebuild:
	docker compose up -d --build $(service)

logs:
	docker compose logs -f

clean:
	docker compose down -v