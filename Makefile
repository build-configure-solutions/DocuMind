.PHONY: up down build dev logs db-shell ollama help

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "\033[36m%-20s\033[0m %s\n", $$1, $$2}'

build: ## Build all Docker images
	docker compose build

up: ## Start all services
	docker compose up -d

up-dev: ## Start with dev profile (includes LDAP)
	docker compose --profile dev up -d

up-local-llm: ## Start with local LLM (Ollama)
	docker compose --profile local-llm up -d

up-all: ## Start all services including Ollama and LDAP
	docker compose --profile dev --profile local-llm up -d

down: ## Stop all services
	docker compose --profile dev --profile local-llm down

logs: ## View all logs
	docker compose logs -f

logs-backend: ## View backend logs
	docker compose logs -f backend

logs-frontend: ## View frontend logs
	docker compose logs -f frontend

db-shell: ## Open PostgreSQL shell
	docker compose exec postgres psql -U documind -d documind

db-migrate: ## Run Prisma migrations
	docker compose exec backend npx prisma migrate deploy

db-seed: ## Seed the database
	docker compose exec backend npx prisma db seed

db-studio: ## Open Prisma Studio
	cd backend && npx prisma studio

ollama-pull: ## Pull llama3:8b model for Ollama
	docker compose exec ollama ollama pull llama3:8b

clean: ## Remove all volumes and data
	docker compose --profile dev --profile local-llm down -v
	rm -rf backend/uploads/*

dev-backend: ## Run backend in dev mode (local)
	cd backend && npm run dev

dev-frontend: ## Run frontend in dev mode (local)
	cd frontend && npm run dev
