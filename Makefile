.PHONY: dev build embed test ext docker

# Prefer ./dev.ps1 or ./dev.sh — they handle dependency installation and
# process supervision. These targets remain for CI or manual use.

# Version comes from the nearest git tag; override with `make build VERSION=x.y.z`.
VERSION ?= $(shell git describe --tags --always --dirty 2>/dev/null || echo dev)
REPO ?= hausen1012/NextNav
LDFLAGS := -s -w -X nextnav/internal/buildinfo.Version=$(VERSION) -X nextnav/internal/buildinfo.Repo=$(REPO)

# Backend only; the frontend runs separately with `npm run dev` in web/.
dev:
	cd server && go run ./cmd/nextnav

# Full build: frontend bundle -> embed -> single binary.
build: embed
	cd server && go build -trimpath -ldflags="$(LDFLAGS)" -o ../bin/nextnav ./cmd/nextnav

embed:
	cd web && npm run build
	bash scripts/embed-web.sh

test:
	cd server && go test ./...
	cd web && npm run test
	cd extension && npm test

# Browser extension bundle; output in extension/.output.
ext:
	cd extension && npm ci --no-audit --no-fund && npm run build

docker:
	docker compose up --build
