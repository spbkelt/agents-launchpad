# ═══════════════════════════════════════════════════════════
# Agents Launchpad — Makefile
# ═══════════════════════════════════════════════════════════

SHELL := /bin/bash
.DEFAULT_GOAL := help
ENV_FILE := .env
OS := $(shell uname -s)

.PHONY: help setup dev prod up down logs logs-api logs-frontend \
        test test-api clean rebuild-frontend rebuild-api reload-api \
        build-agent-image db-shell api-shell \
        setup-anthropic setup-openai setup-google setup-keys \
        providers test-providers status gateways

help: ## Show this help
	@echo ""
	@echo "🦀 Agents Launchpad"
	@echo "════════════════════════════════════════"
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | sort | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-22s\033[0m %s\n", $$1, $$2}'
	@echo ""

# ═══════════════════════════════════════════════════════════
# Setup & Run
# ═══════════════════════════════════════════════════════════

setup: ## First-time setup (builds + starts everything)
	@if [ ! -f $(ENV_FILE) ]; then \
		cp .env.example $(ENV_FILE); \
		SECRET=$$(openssl rand -hex 32 2>/dev/null || python3 -c "import secrets;print(secrets.token_hex(32))"); \
		if [ "$(OS)" = "Darwin" ]; then \
			sed -i '' "s|SECRET_KEY=.*|SECRET_KEY=$$SECRET|" $(ENV_FILE); \
		else \
			sed -i "s|SECRET_KEY=.*|SECRET_KEY=$$SECRET|" $(ENV_FILE); \
		fi; \
		echo "✅ Created .env with generated SECRET_KEY"; \
	fi
	chmod +x deploy/scripts/setup-local.sh
	./deploy/scripts/setup-local.sh

dev: ## Start in dev mode
	@if [ ! -f $(ENV_FILE) ]; then cp .env.example $(ENV_FILE); echo "✅ Created .env from example"; fi
	docker compose up -d --build
	@echo ""
	@echo "🦀 Dev mode running:"
	@echo "   Dashboard:  http://agents-launchpad.local:3000"
	@echo "   API Docs:   http://agents-launchpad.local:8000/api/v1/docs"
	@echo ""
	@$(MAKE) --no-print-directory providers

prod: ## Start in production mode (no override)
	docker compose -f docker-compose.yml up -d --build

up: ## Start services (no rebuild)
	docker compose up -d

down: ## Stop all services (keeps volumes)
	docker compose down

# ═══════════════════════════════════════════════════════════
# LLM Provider Setup
# ═══════════════════════════════════════════════════════════

setup-anthropic: ## Configure Anthropic API key (Claude)
	@echo ""; \
	echo "🔑 Anthropic (Claude) Setup"; \
	echo "   Get your key: https://console.anthropic.com/settings/keys"; \
	echo ""; \
	read -p "   Paste your Anthropic API key (sk-ant-...): " key; \
	if [ -n "$$key" ]; then \
		if grep -q "^ANTHROPIC_API_KEY=" $(ENV_FILE) 2>/dev/null; then \
			if [ "$(OS)" = "Darwin" ]; then \
				sed -i '' "s|^ANTHROPIC_API_KEY=.*|ANTHROPIC_API_KEY=$$key|" $(ENV_FILE); \
			else \
				sed -i "s|^ANTHROPIC_API_KEY=.*|ANTHROPIC_API_KEY=$$key|" $(ENV_FILE); \
			fi; \
		else \
			echo "ANTHROPIC_API_KEY=$$key" >> $(ENV_FILE); \
		fi; \
		echo "   ✅ Anthropic API key saved to .env"; \
		echo "   Run: make reload-api  (to apply)"; \
	else \
		echo "   ⏭️  Skipped"; \
	fi

setup-openai: ## Configure OpenAI API key (GPT)
	@echo ""; \
	echo "🔑 OpenAI (GPT) Setup"; \
	echo "   Get your key: https://platform.openai.com/api-keys"; \
	echo ""; \
	read -p "   Paste your OpenAI API key (sk-...): " key; \
	if [ -n "$$key" ]; then \
		if grep -q "^OPENAI_API_KEY=" $(ENV_FILE) 2>/dev/null; then \
			if [ "$(OS)" = "Darwin" ]; then \
				sed -i '' "s|^OPENAI_API_KEY=.*|OPENAI_API_KEY=$$key|" $(ENV_FILE); \
			else \
				sed -i "s|^OPENAI_API_KEY=.*|OPENAI_API_KEY=$$key|" $(ENV_FILE); \
			fi; \
		else \
			echo "OPENAI_API_KEY=$$key" >> $(ENV_FILE); \
		fi; \
		echo "   ✅ OpenAI API key saved to .env"; \
		echo "   Run: make reload-api  (to apply)"; \
	else \
		echo "   ⏭️  Skipped"; \
	fi

setup-google: ## Configure Google API key (Gemini)
	@echo ""; \
	echo "🔑 Google (Gemini) Setup"; \
	echo "   Get your key: https://aistudio.google.com/apikey"; \
	echo ""; \
	read -p "   Paste your Google API key (AI...): " key; \
	if [ -n "$$key" ]; then \
		if grep -q "^GOOGLE_API_KEY=" $(ENV_FILE) 2>/dev/null; then \
			if [ "$(OS)" = "Darwin" ]; then \
				sed -i '' "s|^GOOGLE_API_KEY=.*|GOOGLE_API_KEY=$$key|" $(ENV_FILE); \
			else \
				sed -i "s|^GOOGLE_API_KEY=.*|GOOGLE_API_KEY=$$key|" $(ENV_FILE); \
			fi; \
		else \
			echo "GOOGLE_API_KEY=$$key" >> $(ENV_FILE); \
		fi; \
		echo "   ✅ Google API key saved to .env"; \
		echo "   Run: make reload-api  (to apply)"; \
	else \
		echo "   ⏭️  Skipped"; \
	fi

setup-keys: ## Configure all LLM provider keys interactively
	@echo ""
	@echo "🔑 LLM Provider Setup (press Enter to skip any)"
	@$(MAKE) --no-print-directory setup-anthropic
	@$(MAKE) --no-print-directory setup-openai
	@$(MAKE) --no-print-directory setup-google
	@echo ""
	@$(MAKE) --no-print-directory providers

providers: ## Show which LLM providers are configured
	@echo "📡 LLM Provider Status"; \
	echo "   ────────────────────────────────────"; \
	if grep -q "ANTHROPIC_API_KEY=sk-" $(ENV_FILE) 2>/dev/null; then \
		echo "   ✅ Anthropic (Claude)   — Sonnet \$$3/\$$15, Haiku \$$1/\$$5 per 1M tokens"; \
	else \
		echo "   ❌ Anthropic (Claude)   — not configured  →  make setup-anthropic"; \
	fi; \
	if grep -q "OPENAI_API_KEY=sk-" $(ENV_FILE) 2>/dev/null; then \
		echo "   ✅ OpenAI (GPT)         — GPT-5 \$$1.25/\$$10, Mini \$$0.15/\$$0.60"; \
	else \
		echo "   ❌ OpenAI (GPT)         — not configured  →  make setup-openai"; \
	fi; \
	if grep -q "GOOGLE_API_KEY=AI" $(ENV_FILE) 2>/dev/null; then \
		echo "   ✅ Google (Gemini)      — Pro \$$1.25/\$$10, Flash \$$0.15/\$$0.60"; \
	else \
		echo "   ❌ Google (Gemini)      — not configured  →  make setup-google"; \
	fi; \
	echo ""

test-providers: ## Verify API keys work (tiny test call per provider)
	@echo ""; \
	echo "🧪 Testing LLM Provider Keys..."; \
	if grep -q "ANTHROPIC_API_KEY=sk-" $(ENV_FILE) 2>/dev/null; then \
		KEY=$$(grep "^ANTHROPIC_API_KEY=" $(ENV_FILE) | head -1 | cut -d= -f2); \
		RESP=$$(curl -s -o /dev/null -w "%{http_code}" \
			-H "x-api-key: $$KEY" \
			-H "anthropic-version: 2023-06-01" \
			-H "content-type: application/json" \
			-d '{"model":"claude-haiku-4-5-20251001","max_tokens":1,"messages":[{"role":"user","content":"hi"}]}' \
			https://api.anthropic.com/v1/messages); \
		if [ "$$RESP" = "200" ]; then \
			echo "   ✅ Anthropic — key valid"; \
		else \
			echo "   ❌ Anthropic — invalid (HTTP $$RESP)"; \
		fi; \
	else \
		echo "   ⏭️  Anthropic — not configured"; \
	fi; \
	if grep -q "OPENAI_API_KEY=sk-" $(ENV_FILE) 2>/dev/null; then \
		KEY=$$(grep "^OPENAI_API_KEY=" $(ENV_FILE) | head -1 | cut -d= -f2); \
		RESP=$$(curl -s -o /dev/null -w "%{http_code}" \
			-H "Authorization: Bearer $$KEY" \
			https://api.openai.com/v1/models); \
		if [ "$$RESP" = "200" ]; then \
			echo "   ✅ OpenAI — key valid"; \
		else \
			echo "   ❌ OpenAI — invalid (HTTP $$RESP)"; \
		fi; \
	else \
		echo "   ⏭️  OpenAI — not configured"; \
	fi; \
	if grep -q "GOOGLE_API_KEY=AI" $(ENV_FILE) 2>/dev/null; then \
		KEY=$$(grep "^GOOGLE_API_KEY=" $(ENV_FILE) | head -1 | cut -d= -f2); \
		RESP=$$(curl -s -o /dev/null -w "%{http_code}" \
			"https://generativelanguage.googleapis.com/v1beta/models?key=$$KEY"); \
		if [ "$$RESP" = "200" ]; then \
			echo "   ✅ Google — key valid"; \
		else \
			echo "   ❌ Google — invalid (HTTP $$RESP)"; \
		fi; \
	else \
		echo "   ⏭️  Google — not configured"; \
	fi; \
	echo ""

# ═══════════════════════════════════════════════════════════
# Status & Monitoring
# ═══════════════════════════════════════════════════════════

status: ## Show platform status (services + providers + gateways)
	@echo ""
	@echo "🦀 Agents Launchpad Status"
	@echo "════════════════════════════════════════"
	@echo ""
	@echo "📦 Services"
	@docker compose ps --format "   {{.Name}}	{{.State}}	{{.Ports}}" 2>/dev/null || echo "   (not running)"
	@echo ""
	@$(MAKE) --no-print-directory providers
	@echo "🌐 Gateways"
	@docker ps --filter "label=openclaw.managed=true" --format "   {{.Names}}	{{.Status}}	{{.Ports}}" 2>/dev/null || echo "   (none)"
	@echo ""

gateways: ## List running Gateway containers
	@docker ps --filter "label=openclaw.managed=true" --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"

# ═══════════════════════════════════════════════════════════
# Logs
# ═══════════════════════════════════════════════════════════

logs: ## Tail all logs
	docker compose logs -f

logs-api: ## Tail API logs
	docker compose logs -f api

logs-frontend: ## Tail frontend logs
	docker compose logs -f frontend

# ═══════════════════════════════════════════════════════════
# Testing
# ═══════════════════════════════════════════════════════════

test: test-api ## Run tests

test-api: ## Run API tests (pytest)
	cd api && python -m pytest tests/ -v --tb=short

# ═══════════════════════════════════════════════════════════
# Build & Maintenance
# ═══════════════════════════════════════════════════════════

clean: ## Remove containers + ALL volumes (full reset)
	docker compose down -v --remove-orphans
	docker rm -f $$(docker ps -q --filter "label=openclaw.managed=true") 2>/dev/null || true
	docker volume rm agents-launchpad-frontend-node-modules 2>/dev/null || true
	@echo "✅ Clean complete"

build-agent-image: ## Build the OpenClaw Gateway image
	@echo "🦀 Building agents-gateway:local..."
	docker build -t agents-gateway:local -f deploy/agent-image/Dockerfile .
	@echo "✅ agents-gateway:local ready"

rebuild-frontend: ## Rebuild frontend after code changes
	docker compose build frontend
	docker compose up -d frontend
	@echo "✅ Frontend rebuilt and restarted"

rebuild-api: ## Rebuild API after code changes
	docker compose build api
	docker compose up -d api
	@echo "✅ API rebuilt and restarted"

reload-api: ## Restart API to pick up .env changes (no rebuild)
	docker compose up -d --force-recreate api
	@echo "✅ API restarted with current .env"

# ═══════════════════════════════════════════════════════════
# Shell Access
# ═══════════════════════════════════════════════════════════

db-shell: ## Open SQLite shell
	docker exec -it agents-launchpad-api python3 -c "import sqlite3; c=sqlite3.connect('/data/openclaw.db'); print('Connected.'); \
	import code; code.interact(local={'db':c, 'q': lambda sql: c.execute(sql).fetchall()})"

api-shell: ## Open API container shell
	docker exec -it agents-launchpad-api bash
