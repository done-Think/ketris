# ADR-0008: Jobs agendados com segredo próprio e autenticação única

## Status

Aceita.

## Contexto

Existem dois agendadores e dois prefixos de rota para jobs:

- GitHub Actions chama os workers do Face Check em `/api/internal/face_check/*`
  (`analysis`, `cleanup`, `invitations`) com `FACE_CHECK_RETENTION_SECRET`.
- A Vercel Cron chama `/api/cron/instagram` com `CRON_SECRET`.

Os workers do Face Check aceitavam `FACE_CHECK_RETENTION_SECRET ?? CRON_SECRET`. Sem a
primeira variável, o segredo do cron do Instagram liberava a purga e a análise biométrica,
e girar esse segredo derrubava os workers do Face Check.

## Decisão

1. Cada job lê o segredo da própria variável de ambiente, **sem fallback** para o de outro job.
2. A autenticação Bearer fica num único lugar, `server/shared/http/require-scheduler-auth.ts`:
   segredo com no mínimo 32 bytes, comparação em tempo constante (SHA-256 + `timingSafeEqual`),
   `503` com o código do job quando o segredo falta e `401` quando a credencial não confere.
3. A isenção do contrato de API (`X-Ketris-Api-Version`) para workers é uma **lista exata de
   rotas** em `shared/config/api-contract.ts`. Uma rota nova sob `/api/internal/` exige o
   contrato até ser incluída ali de propósito.

## Mapa dos jobs

| Job                              | Rota                                   | Agendador      | Segredo                       |
| -------------------------------- | -------------------------------------- | -------------- | ----------------------------- |
| Purga de evidências Face Check   | `/api/internal/face_check/cleanup`     | GitHub Actions | `FACE_CHECK_RETENTION_SECRET` |
| Convites de verificação          | `/api/internal/face_check/invitations` | GitHub Actions | `FACE_CHECK_RETENTION_SECRET` |
| Análise pendente Face Check      | `/api/internal/face_check/analysis`    | GitHub Actions | `FACE_CHECK_RETENTION_SECRET` |
| Renovação de tokens do Instagram | `/api/cron/instagram`                  | Vercel Cron    | `CRON_SECRET`                 |
| Cobrança diária da plataforma    | `/api/internal/platform/billing`       | GitHub Actions | `PLATFORM_BILLING_SECRET`     |

Os três workers do Face Check compartilham o mesmo segredo porque pertencem ao mesmo domínio e
rodam no mesmo workflow; ele não é reutilizado por nenhum job de outro módulo.

## Consequências

- Ambientes que dependiam do fallback para `CRON_SECRET` passam a responder `503` nos workers do
  Face Check até definirem `FACE_CHECK_RETENTION_SECRET` (o workflow já a envia).
- O cron do Instagram ainda usa a própria comparação e não impõe tamanho mínimo; migrá-lo para
  `requireSchedulerAuth` fica para quando as tarefas de Instagram forem retomadas (exige um
  `CRON_SECRET` com 32 bytes ou mais na Vercel).
