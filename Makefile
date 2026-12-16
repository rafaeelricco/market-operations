# Local development and verification for Market Operations.
.DEFAULT_GOAL := help
.NOTPARALLEL:

.PHONY: help install dev lint lint-eslint lint-complexity typecheck test test-watch check install-browser test-e2e build start clean

help:
	@printf '  %-18s %s\n' \
		help 'Show available commands' \
		install 'Install dependencies from the frozen lockfile' \
		dev 'Start Next.js with hot reload' \
		lint 'Run both lint checks' \
		lint-eslint 'Run framework and import checks' \
		lint-complexity 'Check cognitive complexity (maximum 10)' \
		typecheck 'Generate route types and check TypeScript' \
		test 'Run Vitest once' \
		test-watch 'Run Vitest in watch mode' \
		check 'Run lint, type checks, Vitest and the production build' \
		install-browser 'Install the Chromium headless shell for Playwright' \
		test-e2e 'Run Playwright on port 3100 (stop make dev first)' \
		build 'Build for production' \
		start 'Serve the production build (run make build first)' \
		clean 'Remove generated build and test output (stop servers first)'

install:
	@pnpm install --frozen-lockfile

dev lint typecheck test build start:
	@pnpm run $@

lint-eslint:
	@pnpm run lint:eslint

lint-complexity:
	@pnpm run lint:complexity

test-watch:
	@pnpm run test:watch

check:
	@pnpm run check
	@pnpm run build

install-browser:
	@pnpm exec playwright install chromium --only-shell

test-e2e:
	@pnpm run test:e2e

clean:
	@rm -rf .next out coverage playwright-report test-results tsconfig.tsbuildinfo next-env.d.ts
