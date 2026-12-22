# Per-repo settings for the managed Makefile (see ../service-template/service.mk.example).
FRONTEND_SETUP = [ -d node_modules ] || bun install
FRONTEND_DEV   = bun run dev
FRONTEND_TEST  = bun test
FRONTEND_LINT  = bun run lint
FRONTEND_BUILD = bun run build
FRONTEND_CLEAN = rm -rf .next

BACKEND_DEV   = go run ./cmd/server
BACKEND_TEST  = go test -race ./...
BACKEND_LINT  = go vet ./...
BACKEND_BUILD = go build -o bin/server ./cmd/server
BACKEND_CLEAN = rm -rf bin

.PHONY: clean-data bundle-validate bundle-push

clean-data: ## Delete local uploaded media directory (backend/data)
	@rm -rf "$(BACKEND_DIR)/data"
	@echo "Removed $(BACKEND_DIR)/data"

bundle-validate: ## Validate a catalog bundle offline (BUNDLE=catalog/bundles/<slug>)
	@test -n "$(BUNDLE)" || { echo "Usage: make bundle-validate BUNDLE=catalog/bundles/<slug>" >&2; exit 1; }
	@bun catalog/scripts/push-bundle.ts "$(BUNDLE)" --validate

bundle-push: ## Push a catalog bundle to Admin API (BUNDLE=... API_URL=... POSTCARD_ADMIN_TOKEN=...)
	@test -n "$(BUNDLE)" || { echo "Usage: POSTCARD_ADMIN_TOKEN=... make bundle-push BUNDLE=catalog/bundles/<slug> [API_URL=http://localhost:8080]" >&2; exit 1; }
	@bun catalog/scripts/push-bundle.ts "$(BUNDLE)" --api-url "$(or $(API_URL),http://localhost:8080)"
