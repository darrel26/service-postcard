# MANAGED FILE: generated from service-template (scripts/sync.sh). Per-repo settings live in service.mk.
#
# Contract targets every service-* repo exposes:
#   setup hooks harness dev backend frontend test lint build verify clean deploy-check
#   migrate-new migrate-up migrate-down migrate-status   (delegate to ../supabase-db)
SHELL := /usr/bin/env bash
.DEFAULT_GOAL := help

SERVICE      := $(notdir $(CURDIR))
BACKEND_DIR  := backend
FRONTEND_DIR := frontend
SUPABASE_DB  := ../supabase-db
TEMPLATE     := ../service-template
META_HARNESS := ../meta-harness

# Defaults, overridden in service.mk
BACKEND_PORT  ?= 8080
FRONTEND_PORT ?= 3000
include service.mk

HAS_BACKEND := $(wildcard $(BACKEND_DIR))

.PHONY: help setup hooks harness dev backend frontend test lint build verify clean deploy-check \
        migrate-new migrate-up migrate-down migrate-status

help: ## Show available commands
	@awk 'BEGIN {FS = ":.*## "} /^[a-zA-Z0-9_-]+:.*## / {printf "  \033[36m%-16s\033[0m %s\n", $$1, $$2}' $(MAKEFILE_LIST)

setup: hooks harness ## First-time setup: git hooks, agent harness, env files from .env.example, dependencies
	@for d in $(BACKEND_DIR) $(FRONTEND_DIR); do \
		[ -d "$$d" ] || continue; \
		if [ -f "$$d/.env.example" ] && [ ! -f "$$d/.env.local" ] && [ ! -f "$$d/.env" ]; then \
			cp "$$d/.env.example" "$$d/.env.local"; echo "Created $$d/.env.local from .env.example"; \
		fi; \
	done
	@$(if $(FRONTEND_SETUP),cd $(FRONTEND_DIR) && $(FRONTEND_SETUP),true)
	@$(if $(and $(HAS_BACKEND),$(BACKEND_SETUP)),cd $(BACKEND_DIR) && $(BACKEND_SETUP),true)

hooks: ## Use tracked .githooks/ for git hooks
	@git config core.hooksPath .githooks
	@chmod +x .githooks/pre-commit
	@echo "Git hooks enabled (.githooks)"

harness: ## Link centralized .agents/ harness from ../meta-harness
	@[ ! -x "$(META_HARNESS)/scripts/link.sh" ] || "$(META_HARNESS)/scripts/link.sh" .

backend: ## Run only the backend service
	@cd $(BACKEND_DIR) && set -a && { [ ! -f .env ] || . ./.env; [ ! -f .env.local ] || . ./.env.local; } && set +a && exec $(BACKEND_DEV)

frontend: setup ## Run only the frontend service
	@cd $(FRONTEND_DIR) && exec $(FRONTEND_DEV)

dev: setup ## Run backend (if present) and frontend together
	@set -euo pipefail; \
	BPID=""; \
	cleanup() { trap - INT TERM EXIT; [ -z "$$BPID" ] || { pkill -TERM -P "$$BPID" 2>/dev/null || true; kill -TERM "$$BPID" 2>/dev/null || true; }; }; \
	trap cleanup INT TERM EXIT; \
	if [ -d "$(BACKEND_DIR)" ]; then \
		$(MAKE) --no-print-directory backend & BPID=$$!; \
		for _ in $$(seq 1 100); do \
			kill -0 "$$BPID" 2>/dev/null || { echo "backend exited during startup" >&2; exit 1; }; \
			curl --noproxy '*' -fsS "http://localhost:$(BACKEND_PORT)/healthz" >/dev/null 2>&1 && break; \
			sleep 0.3; \
		done; \
		echo "backend ready on :$(BACKEND_PORT)"; \
	fi; \
	cd $(FRONTEND_DIR) && $(FRONTEND_DEV)

test: ## Run backend and frontend tests
	@$(if $(and $(HAS_BACKEND),$(BACKEND_TEST)),cd $(BACKEND_DIR) && $(BACKEND_TEST),true)
	@$(if $(FRONTEND_TEST),cd $(FRONTEND_DIR) && $(FRONTEND_TEST),true)

lint: ## Run linters / type checks
	@$(if $(and $(HAS_BACKEND),$(BACKEND_LINT)),cd $(BACKEND_DIR) && $(BACKEND_LINT),true)
	@$(if $(FRONTEND_LINT),cd $(FRONTEND_DIR) && $(FRONTEND_LINT),true)

build: ## Production builds
	@$(if $(and $(HAS_BACKEND),$(BACKEND_BUILD)),cd $(BACKEND_DIR) && $(BACKEND_BUILD),true)
	@$(if $(FRONTEND_BUILD),cd $(FRONTEND_DIR) && $(FRONTEND_BUILD),true)

verify: deploy-check lint test build ## Everything CI runs

clean: ## Remove build artifacts
	@$(if $(and $(HAS_BACKEND),$(BACKEND_CLEAN)),cd $(BACKEND_DIR) && $(BACKEND_CLEAN),true)
	@$(if $(FRONTEND_CLEAN),cd $(FRONTEND_DIR) && $(FRONTEND_CLEAN),true)

deploy-check: ## Fail if managed deploy files drifted from service-template
	@$(TEMPLATE)/scripts/sync.sh . --check

migrate-new: ## Create migration (NAME=snake_case) in ../supabase-db
	@$(MAKE) -C $(SUPABASE_DB) migrate-new PROJECT=$(SERVICE) NAME=$(NAME)
migrate-up: ## Apply migrations (VERSION=NNNN TARGET=local|remote)
	@$(MAKE) -C $(SUPABASE_DB) migrate-up PROJECT=$(SERVICE) VERSION=$(VERSION) TARGET=$(or $(TARGET),local)
migrate-down: ## Revert migrations (VERSION=NNNN TARGET=... CONFIRM=1)
	@$(MAKE) -C $(SUPABASE_DB) migrate-down PROJECT=$(SERVICE) VERSION=$(VERSION) TARGET=$(or $(TARGET),local) CONFIRM=$(CONFIRM)
migrate-status: ## Show applied vs pending migrations
	@$(MAKE) -C $(SUPABASE_DB) migrate-status PROJECT=$(SERVICE) TARGET=$(or $(TARGET),local)
