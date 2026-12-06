#!make

# Variables (PORT : ligne de commande, sinon .env, sinon 8080)
ENV_PORT := $(shell sed -n 's/^PORT=//p' .env 2>/dev/null)
PORT     ?= $(or $(ENV_PORT),8080)
URL      := http://localhost:$(PORT)
QUOTES   := server/quotes.json

export PORT

# Containers
CONTAINER_BINGO = bingo

# Executables (local)
DOCKER      = docker
DOCKER_COMP = $(shell $(DOCKER) compose version >/dev/null 2>&1 && echo "$(DOCKER) compose" || echo "docker-compose")

# Misc
.DEFAULT_GOAL := help
.PHONY: help build up down restart logs ps sh open quotes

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

## —— 📝 Quotes ————————————————————————————————————————————————————————————————
quotes: $(QUOTES) ## Create server/quotes.json from server/quotes.example.json if missing

$(QUOTES):
	@cp server/quotes.example.json $@
	@echo "→ $@ created from server/quotes.example.json: fill it with your quotes"

## —— 🌐 Browser ———————————————————————————————————————————————————————————————
open: ## Open the bingo in the browser
	@explorer.exe "$(URL)" 2>/dev/null || xdg-open "$(URL)" 2>/dev/null || echo "→ $(URL)"
