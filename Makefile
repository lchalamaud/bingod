PORT    ?= 9000
URL     := http://localhost:$(PORT)
COMPOSE := $(shell docker compose version >/dev/null 2>&1 && echo "docker compose" || echo "docker-compose")

export PORT

.DEFAULT_GOAL := help
.PHONY: help up down restart logs ps open serve

help: ## Affiche cette aide
	@grep -E '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  \033[36mmake %-8s\033[0m %s\n", $$1, $$2}'

up: ## Lance le bingo (docker, en arrière-plan)
	$(COMPOSE) up -d
	@echo "→ $(URL)"

down: ## Arrête le bingo
	$(COMPOSE) down

restart: down up ## Redémarre le bingo

logs: ## Suit les logs nginx
	$(COMPOSE) logs -f

ps: ## État du conteneur
	$(COMPOSE) ps

open: ## Ouvre le bingo dans le navigateur
	@explorer.exe "$(URL)" 2>/dev/null || xdg-open "$(URL)" 2>/dev/null || echo "→ $(URL)"

serve: ## Lance sans docker (python http.server)
	@echo "→ $(URL)  (Ctrl+C pour arrêter)"
	python3 -m http.server $(PORT) --directory public
