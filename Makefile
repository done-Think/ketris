# Ketris — ambiente local
#
# A API (BFF) roda dentro do Next.js (Route Handlers em apps/web/src/app/api, ver ADR-0001).
# Por isso "api" aqui prepara tudo de que o backend depende (Postgres, migrations, Prisma Client,
# seed) e "web" sobe o servidor Next.js, que serve a interface e a API em http://localhost:3000.
#
#   make all          sobe banco + API + web (atalho para o dia a dia)
#   make api          Postgres + migrations + Prisma Client + seed
#   make web          servidor Next.js (interface + API) em modo dev
#   make face-check   motor Python de face_check (opcional, porta 8765)
#   make db-reset     APAGA o banco local e recria do zero (migrations + seed); CONFIRM=s pula a pergunta
#   make codes        mostra códigos de e-mail pendentes (SES não envia em localhost)
#   make codes-watch  idem, atualizando a cada 3 s em .local/email-codes.txt
#   make api-docs     regenera o OpenAPI (apps/web/openapi.json) e os tipos do front
#   make api-smoke    chama todas as rotas documentadas contra o servidor local (ver scripts/api-smoke.mjs)

SHELL := /bin/bash
.DEFAULT_GOAL := help

COMPOSE   ?= docker compose
DB_SVC    := db
DB_CTR    := ketris-db
WEB_PORT  ?= 3000

.PHONY: help all api web db db-wait db-migrate db-seed db-reset db-stop db-down db-logs \
        face-check face-check-stop install env-check codes codes-watch api-docs api-check api-smoke stop

help: ## Lista os comandos
	@grep -hE '^[a-zA-Z0-9_-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN{FS=":.*?## "}{printf "  \033[36m%-16s\033[0m %s\n",$$1,$$2}'

all: api web ## Sobe banco, API (migrations/seed) e web

install: ## npm install (só se node_modules não existir)
	@test -d node_modules || npm install

env-check: ## Confere se apps/web/.env existe
	@test -f apps/web/.env || { echo "Crie apps/web/.env a partir de apps/web/.env.example"; exit 1; }

# ---------- API / backend ----------
api: install env-check db db-migrate db-seed ## Prepara o backend: Postgres + migrations + Prisma Client + seed
	@echo "API pronta. Ela é servida pelo Next.js: rode 'make web' (ou 'make all')."

db: ## Sobe o Postgres local (porta 55532) e espera ficar pronto
	@$(COMPOSE) up -d $(DB_SVC)
	@$(MAKE) --no-print-directory db-wait

db-wait:
	@printf "Aguardando Postgres"; for i in $$(seq 1 60); do \
	  docker exec $(DB_CTR) pg_isready -U ketris -d ketris >/dev/null 2>&1 && { echo " ok"; exit 0; }; \
	  printf "."; sleep 1; done; echo " timeout"; exit 1

db-migrate: ## Aplica migrations versionadas e gera o Prisma Client
	npm run db:deploy
	npm run db:generate

db-seed: ## Cria platform admin e tenant de sistema (idempotente)
	npm run db:seed

db-reset: install env-check db ## APAGA todos os dados do banco local e recria (migrations + seed)
	@ok="$(CONFIRM)"; [[ -n "$$ok" ]] || read -p "Isto apaga TODOS os dados do banco local. Continuar? [s/N] " ok; [[ "$$ok" == [sS] ]] || { echo "Cancelado."; exit 1; }
	cd apps/web && npx prisma migrate reset --force
	npm run db:generate
	npm run db:seed

db-stop: ## Para o Postgres (mantém os dados)
	$(COMPOSE) stop $(DB_SVC)

db-down: ## Remove o container do Postgres (mantém o volume)
	$(COMPOSE) down

db-logs: ## Logs do Postgres
	$(COMPOSE) logs -f $(DB_SVC)

# ---------- Web ----------
web: install env-check ## Sobe o Next.js (interface + API) em http://localhost:3000
	PORT=$(WEB_PORT) npm run dev

# ---------- Serviços opcionais ----------
face-check: ## Sobe o motor de face_check (requer services/face_check_engine/.env com FACE_CHECK_ENGINE_TOKEN)
	@test -f services/face_check_engine/.env || { echo "Crie services/face_check_engine/.env (ver services/face_check_engine/README.md)"; exit 1; }
	$(COMPOSE) --profile face_check up -d --build face_check_engine

face-check-stop: ## Para o motor de face_check
	$(COMPOSE) --profile face_check stop face_check_engine

stop: ## Para os containers (banco e face_check)
	$(COMPOSE) --profile face_check stop

# ---------- Utilidades de teste local ----------
codes: ## Mostra códigos de verificação/recuperação pendentes (somente banco local)
	@node scripts/dev-email-codes.mjs

codes-watch: ## Observa códigos pendentes e grava em .local/email-codes.txt (Ctrl+C para sair)
	@node scripts/dev-email-codes.mjs --watch

# ---------- Contrato da API (Swagger em http://localhost:3000/api/docs) ----------
api-docs: ## Regenera apps/web/openapi.json e os tipos gerados do front
	npm run api:generate

api-check: ## Falha se o OpenAPI/tipos gerados estiverem desatualizados
	npm run api:check

api-smoke: ## Chama todas as rotas documentadas no servidor local e valida status e schemas
	@test -n "$$API_SMOKE_TENANT_EMAIL" || { echo "Defina API_SMOKE_TENANT_EMAIL/PASSWORD (e opcionalmente API_SMOKE_PLATFORM_EMAIL/PASSWORD)."; exit 1; }
	node scripts/api-smoke.mjs
