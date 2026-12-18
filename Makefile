SHELL := /usr/bin/env bash
.DEFAULT_GOAL := help

API_DIR := api
WEB_DIR := web
API_BIN := $(API_DIR)/bin/server

.PHONY: help setup hooks dev up run api web test lint build verify clean clean-data bundle-validate bundle-push

help: ## Show available commands
	@awk 'BEGIN {FS = ":.*## "} /^[a-zA-Z0-9_-]+:.*## / {printf "  \033[36m%-12s\033[0m %s\n", $$1, $$2}' $(MAKEFILE_LIST)

setup: hooks ## First-time local setup (git hooks + web/.env.local + web dependencies)
	@if [ ! -f "$(WEB_DIR)/.env.local" ]; then \
		cp "$(WEB_DIR)/.env.example" "$(WEB_DIR)/.env.local"; \
		echo "Created $(WEB_DIR)/.env.local from .env.example"; \
	fi
	@if [ ! -d "$(WEB_DIR)/node_modules" ]; then \
		echo "Installing frontend dependencies..."; \
		cd "$(WEB_DIR)" && bun install; \
	fi

hooks: ## Configure Git to use tracked .githooks/ (pre-commit test verification)
	@git config core.hooksPath .githooks
	@chmod +x .githooks/pre-commit
	@echo "Git hooks enabled (.githooks)"

dev: setup ## Launch both Go API (:8080) and Next.js frontend (:3000)
	@set -euo pipefail; \
	command -v go >/dev/null 2>&1 || { echo "Error: 'go' is required (Go 1.26+)." >&2; exit 1; }; \
	command -v bun >/dev/null 2>&1 || { echo "Error: 'bun' is required (Bun 1.3+)." >&2; exit 1; }; \
	echo "Building Go API..."; \
	(cd "$(API_DIR)" && go build -o bin/server ./cmd/server); \
	API_PID=""; \
	WEB_PID=""; \
	cleanup() { \
		trap - INT TERM EXIT; \
		echo ""; \
		echo "Stopping service-postcard..."; \
		for pid in "$$WEB_PID" "$$API_PID"; do \
			if [ -n "$$pid" ] && kill -0 "$$pid" 2>/dev/null; then \
				pkill -TERM -P "$$pid" 2>/dev/null || true; \
				kill -TERM "$$pid" 2>/dev/null || true; \
			fi; \
		done; \
		wait "$$API_PID" "$$WEB_PID" 2>/dev/null || true; \
	}; \
	trap cleanup INT TERM EXIT; \
	API_PORT="$$(if [ -f "$(API_DIR)/.env" ]; then (set -a; source "$(API_DIR)/.env"; echo "$${PORT:-8080}"); else echo "$${PORT:-8080}"; fi)"; \
	( \
		cd "$(API_DIR)"; \
		if [ -f .env ]; then set -a; source .env; set +a; fi; \
		exec ./bin/server \
	) & \
	API_PID=$$!; \
	ready=0; \
	for _ in $$(seq 1 50); do \
		if ! kill -0 "$$API_PID" 2>/dev/null; then \
			echo "Error: Go API exited during startup." >&2; \
			exit 1; \
		fi; \
		if curl --noproxy '*' -fsS "http://localhost:$${API_PORT}/healthz" >/dev/null 2>&1; then \
			ready=1; \
			break; \
		fi; \
		sleep 0.2; \
	done; \
	if [ "$$ready" -ne 1 ]; then \
		echo "Error: Go API did not become healthy on http://localhost:$${API_PORT}/healthz" >&2; \
		exit 1; \
	fi; \
	echo "Go API ready at http://localhost:$${API_PORT}"; \
	echo "Starting Next.js frontend at http://localhost:3000 ..."; \
	( \
		cd "$(WEB_DIR)"; \
		exec bun run dev \
	) & \
	WEB_PID=$$!; \
	wait -n "$$API_PID" "$$WEB_PID"

up: dev ## Alias for dev

run: dev ## Alias for dev

api: ## Run only the Go API (:8080), loading api/.env if present
	@set -euo pipefail; \
	cd "$(API_DIR)"; \
	go build -o bin/server ./cmd/server; \
	if [ -f .env ]; then set -a; source .env; set +a; fi; \
	exec ./bin/server

web: setup ## Run only the Next.js frontend (:3000)
	@cd "$(WEB_DIR)" && exec bun run dev

test: ## Run backend and frontend automated tests
	@cd "$(API_DIR)" && go test -race ./...
	@cd "$(WEB_DIR)" && bun test

lint: ## Run Go vet and Next.js ESLint
	@cd "$(API_DIR)" && go vet ./...
	@cd "$(WEB_DIR)" && bun run lint

build: ## Build production Go API binary and Next.js bundle
	@cd "$(API_DIR)" && go build -o bin/server ./cmd/server
	@cd "$(WEB_DIR)" && bun run build

verify: test lint build ## Run all tests, linters, and production builds

clean-data: ## Delete local uploaded media directory (api/data)
	@rm -rf "$(API_DIR)/data"
	@echo "Removed $(API_DIR)/data"

clean: ## Remove build artifacts (api/bin, web/.next)
	@rm -rf "$(API_DIR)/bin" "$(WEB_DIR)/.next"
	@echo "Removed build artifacts"

bundle-validate: ## Validate a catalog bundle offline (BUNDLE=catalog/bundles/<slug>)
	@test -n "$(BUNDLE)" || { echo "Usage: make bundle-validate BUNDLE=catalog/bundles/<slug>" >&2; exit 1; }
	@bun catalog/scripts/push-bundle.ts "$(BUNDLE)" --validate

bundle-push: ## Push a catalog bundle to Admin API (BUNDLE=... API_URL=... POSTCARD_ADMIN_TOKEN=...)
	@test -n "$(BUNDLE)" || { echo "Usage: POSTCARD_ADMIN_TOKEN=... make bundle-push BUNDLE=catalog/bundles/<slug> [API_URL=http://localhost:8080]" >&2; exit 1; }
	@bun catalog/scripts/push-bundle.ts "$(BUNDLE)" --api-url "$(or $(API_URL),http://localhost:8080)"
