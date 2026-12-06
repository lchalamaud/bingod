#!make

# Variables (PORT : ligne de commande, sinon .env, sinon 8080)
ENV_PORT := $(shell sed -n 's/^PORT=//p' .env 2>/dev/null)
PORT     ?= $(or $(ENV_PORT),8080)
URL      := http://localhost:$(PORT)
QUOTES   := server/quotes.json

# Production (derrière Traefik) : valeurs lues dans .env.production.local
PROD_ENV_FILE := .env.production.local
PROD_ENV_DIST := .env.production.dist

export PORT

# Containers
CONTAINER_BINGO      = bingo
CONTAINER_BINGO_PROD = bingo-prod

# Executables (local)
DOCKER           = docker
DOCKER_COMP      = $(shell $(DOCKER) compose version >/dev/null 2>&1 && echo "$(DOCKER) compose" || echo "docker-compose")
DOCKER_COMP_PROD = $(DOCKER_COMP) -f compose.prod.yml --env-file $(PROD_ENV_FILE)

# Misc
.DEFAULT_GOAL := help
.PHONY: help build up down restart logs ps sh open quotes prod-env prod-check prod-build prod-up prod-down prod-restart prod-logs prod-ps prod-sh

## —— 🎱 Bingo des citations ———————————————————————————————————————————————————
help: ## Outputs this help screen
	@grep -E '(^[a-zA-Z0-9\./_-]+:.*?##.*$$)|(^##)' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}{printf "\033[32m%-30s\033[0m %s\n", $$1, $$2}' | sed -e 's/\[32m##/[33m/'

## —— 🐳 Docker ————————————————————————————————————————————————————————————————
build: ## Build the bingo image (front build + Node server)
	@$(DOCKER_COMP) build

up: $(QUOTES) ## Build if needed and start the bingo (detached) — another port: make up PORT=9000
	@$(DOCKER_COMP) up -d --build --remove-orphans
	@echo "→ $(URL)"

down: ## Stop and remove the bingo container (resets the game)
	@$(DOCKER_COMP) down --remove-orphans

restart: down up ## Restart the bingo (after editing quotes.json, .env or docker-compose.yml)

logs: ## Follow the server logs
	@$(DOCKER_COMP) logs -f --tail=100

ps: ## Show the container status
	@$(DOCKER_COMP) ps

sh: ## Connect to the bingo container shell
	@$(DOCKER) exec -it $(CONTAINER_BINGO) sh

## —— 🚀 Production (Traefik) ——————————————————————————————————————————————————
prod-env: ## Create .env.production.local from .env.production.dist if missing (never overwrites)
	@if [ -f $(PROD_ENV_FILE) ]; then echo "→ $(PROD_ENV_FILE) already exists: left untouched"; else cp $(PROD_ENV_DIST) $(PROD_ENV_FILE) && echo "→ $(PROD_ENV_FILE) created: fill in HOST_NAME"; fi

prod-check: ## Check .env.production.local (file present, HOST_NAME set, valid compose)
	@[ -f $(PROD_ENV_FILE) ] || { echo "→ $(PROD_ENV_FILE) is missing: make prod-env"; exit 1; }
	@$(DOCKER_COMP_PROD) config --quiet && echo "→ $(PROD_ENV_FILE): OK"

prod-build: prod-check ## Build the production image (bingod:prod)
	@$(DOCKER_COMP_PROD) build --pull

prod-up: prod-check $(QUOTES) ## Build if needed and start the production container behind Traefik
	@$(DOCKER_COMP_PROD) up -d --build --remove-orphans
	@echo "→ https://$$(sed -n 's/^HOST_NAME=//p' $(PROD_ENV_FILE))"

prod-down: ## Stop and remove the production container (resets the game)
	@$(DOCKER_COMP_PROD) down --remove-orphans

prod-restart: prod-down prod-up ## Restart production (after editing quotes.json or .env.production.local)

prod-logs: ## Follow the production server logs
	@$(DOCKER_COMP_PROD) logs -f --tail=100

prod-ps: ## Show the production container status
	@$(DOCKER_COMP_PROD) ps

prod-sh: ## Connect to the production container shell
	@$(DOCKER) exec -it $(CONTAINER_BINGO_PROD) sh

## —— 📝 Quotes ————————————————————————————————————————————————————————————————
quotes: $(QUOTES) ## Create server/quotes.json from server/quotes.example.json if missing

$(QUOTES):
	@cp server/quotes.example.json $@
	@echo "→ $@ created from server/quotes.example.json: fill it with your quotes"

## —— 🌐 Browser ———————————————————————————————————————————————————————————————
open: ## Open the bingo in the browser
	@explorer.exe "$(URL)" 2>/dev/null || xdg-open "$(URL)" 2>/dev/null || echo "→ $(URL)"
