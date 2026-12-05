# Ketris

A infraestrutura digital do mercado imobiliário — plataforma SaaS multi-tenant que conecta proprietários, corretores, imobiliárias, construtoras e locatários.

Ver `docs/` na raiz deste repositório para o inventário completo do produto, requisitos, design system e stack.

## Stack

**Frontend (`apps/web`):** Next.js 14+ (App Router) · TypeScript · Material UI v6 · Zustand · TanStack Query · React Hook Form + Zod · Axios · NextAuth.js · MapLibre GL · Day.js · react-imask · MUI X DataGrid/Charts · react-dropzone · Notistack · Sentry · Vitest + Testing Library · Cypress.

**Backend (BFF):** Route Handlers do próprio Next.js (`apps/web/src/app/api`), sem serviço separado — ver
ADR-0001 (`docs/adr/0001-bff-banco-orm.md`) e `docs/stack.md`.

**Banco de dados:** PostgreSQL + Prisma (`apps/web/prisma/schema.prisma` é a fonte de verdade do modelo de
dados).

## Estrutura

```
apps/
  web/     → aplicação Next.js (App Router), organizada por módulos em src/modules/ (client) e
             src/server/ (BFF: services de domínio + client Prisma)
docs/      → documentação do produto (planejamento, requisitos, design system, stack, figma, ADRs)
docker-compose.yml → Postgres local
```

**Imagens/vídeos usados dentro da UI** (logos, ícones de tela, ilustrações) ficam versionados junto do
código, não em `public/`:

- Usada por um único módulo → `apps/web/src/modules/<dominio>/assets/`
- Usada por mais de um módulo (ou por `shared/components/`) → `apps/web/src/shared/assets/`
- Importe como módulo (`import logo from '@shared/assets/logo.png'`) e passe pro componente — nunca uma
  string de URL fixa tipo `"/logo.png"`

`public/` fica reservado para o que precisa de uma URL fixa conhecida por fora do bundle (favicon,
apple-icon, manifest) ou que o Next não suporta importar como módulo hoje (vídeo — `.webm`/`.mp4` não têm
loader de asset configurado, então continuam em `public/`).

## Desenvolvimento

Use Node.js 24 (`.nvmrc`/`.node-version` apontam para `24.18.0`).

Copie `apps/web/.env.example` para `apps/web/.env` (**não** `.env.local` — o CLI do Prisma só lê `.env`,
não `.env.local`) e ajuste se necessário.

Configure também `CONTRACTS_DATA_ENCRYPTION_KEY`: chave de 32 bytes em base64, própria para
este banco e compartilhada entre aplicação e seed. Se o banco já contém dados criptografados,
preserve a chave existente. As [operações de contratos](docs/contracts-operations.md)
explicam geração, armazenamento e recuperação da chave.

```bash
nvm use
npm install
docker compose up -d          # sobe o Postgres local (postgres:16-alpine, porta 55532 no host)
npm run db:deploy             # aplica as migrations versionadas; preserva o banco existente
npm run db:generate           # atualiza o Prisma Client
npm run db:seed               # cria só o platform admin (PLATFORM_ADMIN_* do .env)
npm run dev
```

Web: http://localhost:3000

Usamos a porta 55532 no host (em vez da 5432 padrão) porque é comum ter outros projetos locais com
Postgres/PgBouncer já ocupando 5432/5433. Se mesmo assim colidir,
troque o mapeamento em `docker-compose.yml` e ajuste `DATABASE_URL` no `.env` de acordo.

Para parar o banco: `docker compose down` (mantém os dados) ou `docker compose down -v` (apaga tudo).

## Scripts úteis

```bash
npm run lint        # ESLint
npm run typecheck   # next typegen + tsc --noEmit; já define --max-old-space-size=6144 (usa ~3 GB), sem configurar NODE_OPTIONS
npm run test        # Vitest
npm run e2e         # Cypress
npm run format      # Prettier

npm run db:deploy   # aplica migrations versionadas em banco existente
npm run db:migrate  # cria/aplica migrations durante desenvolvimento de schema
npm run db:seed     # cria o platform admin do Ketris (sem dados de demonstração)
npm run db:studio   # abre o Prisma Studio (inspeção visual do banco)
npm run api:generate # atualiza OpenAPI e os tipos HTTP do front
npm run api:check    # falha quando o contrato gerado está desatualizado
```

### Makefile (atalhos locais)

```bash
make all            # Postgres + migrations + seed (api) e Next.js (web) em http://localhost:3000
make api            # só o backend: Postgres, migrations, Prisma Client e seed
make web            # só o Next.js (interface + Route Handlers da API)
make db-reset       # APAGA o banco local e recria (pede confirmação; CONFIRM=s pula)
make codes-watch    # mostra códigos de e-mail pendentes em .local/email-codes.txt (SES não envia em localhost)
make api-docs       # = npm run api:generate
make api-smoke      # chama todas as rotas documentadas e valida status e schemas
make help           # lista tudo
```

`make codes`/`codes-watch` recuperam códigos de cadastro, troca de e-mail e recuperação de senha
a partir do hash gravado no banco, e só aceitam `DATABASE_URL` local.

### Swagger / OpenAPI

A documentação interativa fica em `http://localhost:3000/api/docs` e o documento em
`/api/docs/openapi.json` (cópia versionada em `apps/web/openapi.json`). Cada módulo descreve suas
rotas em `src/server/<módulo>/openapi.ts`; `src/server/openapi/standardize.ts` aplica as
convenções comuns (operationId, segurança explícita, 401 nas rotas autenticadas, `ErrorResponse`
em todo erro JSON, cabeçalho `X-Ketris-Api-Version` e 409 `CLIENT_UPDATE_REQUIRED`).

`src/server/openapi/tests/route-coverage.test.ts` falha quando um `route.ts` exporta um método
sem documentação. As exceções intencionais (NextAuth, Swagger, jobs internos e criação de admins,
FR-005 da spec 003) ficam listadas no teste com o motivo.

Para testar todas as rotas contra o servidor local:

```bash
API_SMOKE_TENANT_EMAIL=... API_SMOKE_TENANT_PASSWORD=... \
API_SMOKE_PLATFORM_EMAIL=... API_SMOKE_PLATFORM_PASSWORD=... make api-smoke
```

Leituras usam IDs reais; escritas são sondas sem efeito (ID inexistente e corpo vazio). O script
recusa URLs que não sejam locais.

O seed exige `PLATFORM_ADMIN_EMAIL` válido, sem endereço padrão. Em produção
(`NODE_ENV` ou `VERCEL_ENV`), exige também a autorização pontual `KETRIS_ALLOW_PRODUCTION_SEED=1`.
As guardas executam antes de qualquer consulta ou escrita. Ver [integridade do banco](docs/database-integrity.md).

O seed cria apenas o platform admin do Ketris e o tenant de sistema dos locatários, com `PLATFORM_ADMIN_NAME`, `PLATFORM_ADMIN_EMAIL`
e `PLATFORM_ADMIN_PASSWORD` do `.env` (a senha é obrigatória; o seed para com erro se faltar). Se já
existir um platform admin, nada é alterado. O platform admin não tem etapa de confirmação de
e-mail: a conta nasce ativa e já pode entrar. Imobiliárias, corretores e imóveis são criados pelo
próprio produto ou pelas fixtures dos testes.

Sem credenciais AWS em desenvolvimento, imagens de imóveis e perfis públicos usam o storage
local em `apps/web/.local/uploads`, fora do Git. Avatares, documentos e comprovantes que usam S3
exigem configuração desse serviço. S3/SES também aceitam
credenciais temporárias, profile local e role em produção pela cadeia padrão do SDK. O envio real
de e-mails exige SES configurado. As [políticas de segurança](docs/security-policies.md), o
[ensaio de migrations](apps/web/prisma/english-rename/README.md) e a
[publicação coordenada](docs/staging-release.md) detalham as validações de ambiente.

Com `GEOCODING_SEARCH_URL` configurada, o servidor busca coordenadas pelo endereço completo ao
cadastrar ou editar um imóvel sem posição manual. Imóveis antigos sem coordenadas também são
localizados ao abrir o detalhe público; essa leitura usa cache e não altera o cadastro. Para
persistir a posição de um imóvel antigo, salve sua edição. Sem resultado compatível com rua,
cidade e UF, a página informa que o mapa está indisponível. A posição retornada pode ser
aproximada quando o número não está mapeado; coordenadas manuais completas têm preferência.

O endpoint deve ser compatível com o `/search` do Nominatim. Seu serviço público exige uma
decisão explícita de uso e o cumprimento da [política do Nominatim](https://operations.osmfoundation.org/policies/nominatim/):
até 1 consulta por segundo para a aplicação inteira, cache, identificação e atribuição OSM,
sem autocomplete. O adaptador usa um contador compartilhado no PostgreSQL, cache de resultados,
deduplicação de consultas simultâneas e timeout. O endpoint público fica desativado por padrão;
para testes locais, defina-o em `.env.local`. Para maior volume, use provedor contratado ou
instância própria compatível e ajuste a configuração do servidor.

No cadastro e na edição, informe o CEP e saia do campo para consultar o [ViaCEP](https://viacep.com.br/).
A consulta preenche rua, bairro, cidade e UF, preservando número, complemento e alterações feitas
durante a busca. CEP inexistente ou serviço indisponível mantém o preenchimento manual disponível.
Essa consulta não fornece coordenadas nem confirma a posição exata do imóvel.

## Validação local (Husky + commitlint)

> **E2E fora do CI até o MVP (DTK-407).** O job `auth-e2e` foi retirado do CI e o
> `validate:local` não roda mais o Cypress por padrão. As specs continuam em `apps/web/cypress`:
> rode com `npm run e2e` ou com `KETRIS_VALIDATE_E2E=1 npm run validate:local`. A volta, com o CI
> paralelizado, está na DTK-406.

O fluxo tem três camadas: o **commit** valida a mensagem em segundos, o **pre-push** roda uma
validação rápida (1 a 2 minutos) e o **CI do GitHub** continua sendo a fonte de verdade, com a suíte
completa como portão do PR. Os hooks são instalados pelo `npm install` (script
`prepare`).

**No commit** (`.husky/pre-commit` e `.husky/commit-msg`):

- `lint-staged` formata e corrige os arquivos alterados.
- O `commit-msg` acrescenta `Refs: DTK-NNN` sozinho quando a branch é `dtk-NNN-...` ou
  `tipo/dtk-NNN-...`, e o `commitlint` valida a mensagem.

Padrão: `tipo(escopo): assunto` — assunto em inglês, no imperativo, em minúsculas, sem ponto final,
até 100 caracteres. O **escopo é obrigatório** e vem de uma lista fechada em
[commitlint.config.js](commitlint.config.js) (por exemplo `auth`, `marketplace`, `face-check`, `ci`).
Tipos aceitos: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`,
`revert`.

```text
fix(face-check): reject expired invitations

O link vencido ainda abria a análise.

Refs: DTK-182
```

**No push** (`.husky/pre-push` → `scripts/pre-push-validate.mjs`), validação **rápida**: nomes em
inglês e convenções, testes dos scripts, `api:check`, typecheck, lint e testes unitários. Se algo
falhar, o push é cancelado. Requisitos: `docker compose up -d` (os testes usam um banco descartável
no Postgres local, nunca o seu banco de desenvolvimento), o commit enviado ser o `HEAD` e não haver
alterações rastreadas sem commit. Ao passar, o hook grava uma atestação `fast` (um _git note_
`refs/notes/lv/<sha>`) e a envia junto com o push.

**Antes de abrir o PR (opcional): `npm run validate:local`** roda a suíte **completa** no commit
atual: o que o pre-push roda, mais integração, Face Check, o motor Python (quando o diff toca
`services/face_check_engine`). Com `KETRIS_VALIDATE_E2E=1`, também roda o **E2E (build + Cypress)**
quando o diff toca o app (`apps/web`, exceto `.md`, ou `package*.json`); nesse caso precisa das portas
3000, 3101 e 3102 livres e de memória sobrando (o build usa até 4 GB). Ao passar, grava uma atestação
`full` e a envia.

**Como o CI usa isso:** o CI continua rodando a suíte completa (`quality`) em todo PR; esse é
o portão obrigatório. A única exceção é uma atestação `full` do mesmo conteúdo (_tree_) do PR ou da
`dev`: nesse caso o CI pula `quality`. A atestação `fast` do pre-push **não** dispensa o
CI, e só aparece no resumo da execução. No merge para a `dev`, o CI reaproveita a evidência do PR,
como antes. Mudanças em `.github/`, `.husky/` ou nos scripts de validação sempre rodam a suíte
completa.

**Pular a validação (excepcional) e auditoria:**

```bash
SKIP_PREPUSH="hotfix de produção, incidente 123" git push        # motivo: 8 a 200 caracteres
SKIP_PREPUSH="hotfix de produção" git commit -m "fix(auth): ..." # opcional: grava Tests-Skipped-By no commit
```

- Com `SKIP_PREPUSH`, o push sobe sem rodar os testes e fica registrado quem pulou, o motivo e a
  data no _git note_ do commit (`git log --show-notes='lv/*'`). Feito no commit, o trailer
  `Tests-Skipped-By: Nome <email> — motivo` também fica na mensagem.
- Force push em `dev` e `main` é **bloqueado** sem `SKIP_PREPUSH`; com ele, o note registra
  `forced`.
- `git push --no-verify`, `HUSKY=0` ou outro cliente Git não deixam registro local, mas o CI
  detecta a falta de atestação, roda a suíte completa e emite um aviso de auditoria com o autor do
  push no resumo da execução.

**Push que cai depois dos testes:** se a conexão SSH cair durante o hook (`Connection closed by
remote host`, `Broken pipe`), basta rodar o `git push` de novo: a atestação local do commit é
reaproveitada e os testes não repetem. Para evitar a queda, adicione ao `~/.ssh/config`:

```text
Host github.com
  ServerAliveInterval 30
  ServerAliveCountMax 20
```

**Limites:** o hook roda na máquina do desenvolvedor, então ele não é uma barreira inviolável. Para
garantir, proteja `dev` e `main` no GitHub (PR obrigatório, checks obrigatórios e sem force push). A
validação local não cobre o `staging-release-db.test.mjs`; mudanças que dependem dele ficam a
cargo do CI. O ensaio de renome para inglês foi arquivado em `scripts/archive/` (DTK-264).
