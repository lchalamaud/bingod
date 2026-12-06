#!make

# Variables
PORT ?= 9000
URL  := http://localhost:$(PORT)

export PORT

# Containers
CONTAINER_BINGO = bingo

# Executables (local)
DOCKER      = docker
DOCKER_COMP = $(shell $(DOCKER) compose version >/dev/null 2>&1 && echo "$(DOCKER) compose" || echo "docker-compose")
PYTHON      = python3

# Misc
.DEFAULT_GOAL := help
.PHONY: help up down restart logs ps sh open serve

## —— 🎱 Bingo des citations ———————————————————————————————————————————————————
help: ## Outputs this help screen
	@grep -E '(^[a-zA-Z0-9\./_-]+:.*?##.*$$)|(^##)' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}{printf "\033[32m%-30s\033[0m %s\n", $$1, $$2}' | sed -e 's/\[32m##/[33m/'

## —— 🐳 Docker ————————————————————————————————————————————————————————————————
up: ## Start the bingo (nginx, detached) — another port: make up PORT=8080
	@$(DOCKER_COMP) up -d --remove-orphans
	@echo "→ $(URL)"

down: ## Stop and remove the bingo container
	@$(DOCKER_COMP) down --remove-orphans

restart: down up ## Restart the bingo (needed after a change to docker-compose.yml)

logs: ## Follow the nginx logs
	@$(DOCKER_COMP) logs -f --tail=100

ps: ## Show the container status
	@$(DOCKER_COMP) ps

sh: ## Connect to the nginx container shell
	@$(DOCKER) exec -it $(CONTAINER_BINGO) sh

## —— 🐍 Without Docker ————————————————————————————————————————————————————————
serve: ## Serve public/ with python http.server (Ctrl+C to stop)
	@echo "→ $(URL)  (Ctrl+C to stop)"
	@$(PYTHON) -m http.server $(PORT) --directory public

## —— 🌐 Browser ———————————————————————————————————————————————————————————————
open: ## Open the bingo in the browser
	@explorer.exe "$(URL)" 2>/dev/null || xdg-open "$(URL)" 2>/dev/null || echo "→ $(URL)"
