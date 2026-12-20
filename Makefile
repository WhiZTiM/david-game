.DEFAULT_GOAL := help
.PHONY: help install dev build preview typecheck lint test e2e check fix clean

help: ## Show this list
	@awk -F ':.*## ' '/^[a-z0-9]+:.*## / { printf "  %-10s %s\n", $$1, $$2 }' $(MAKEFILE_LIST)

node_modules/.package-lock.json: package.json package-lock.json
	npm ci
	@touch $@

install: node_modules/.package-lock.json ## Install dependencies

dev: install ## Start the games and open the browser
	npm run dev -- --open

build: install ## Build into dist/
	npm run build

preview: build ## Serve the built games
	npm run preview

typecheck: install ## Check types
	npm run -s typecheck

lint: install ## Check lint and formatting
	npm run -s lint

test: install ## Run unit tests
	npm run -s test

e2e: install ## Run browser tests in Chrome
	npm run -s test:e2e

check: install ## Run every check, in parallel
	@$(MAKE) -j4 typecheck lint test e2e

fix: install ## Format and apply safe lint fixes
	npm run -s fix

clean: ## Delete build and test output
	rm -rf dist test-results playwright-report
