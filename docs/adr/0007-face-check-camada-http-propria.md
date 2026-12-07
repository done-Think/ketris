# ADR-0007 — Camada HTTP própria do Face Check

Status: proposta; a checagem de papel e o catálogo de imóveis já saíram da camada HTTP (DTK-298).

Data: 07/12/2026.

## Contexto

A auditoria de 16/11/2026 (achado F-66) apontou que o Face Check não segue o padrão HTTP dos outros módulos:

- `server/face_check/http/controller.ts` despacha as operações com `consoleHandler(operation)` e `captureHandler(operation)`, em vez de um handler próprio por rota;
- a checagem de papel para alterar as configurações ficava no controller;
- o controller montava o catálogo de imóveis direto com o Prisma;
- o módulo tem pastas que os outros não têm (`http/`, `face-match/`, `notifications/`);
- no cliente, os services do Face Check são objetos simples, e não estendem `BaseService`.

O Face Check tem necessidades que os outros módulos não têm:

- dois escopos de acesso: a imobiliária logada (console) e o candidato, que entra só com o token do link;
- limite de requisições por token e por IP antes de ler o corpo multipart das fotos;
- análise das fotos depois da resposta (`afterResponseAnalysis`) e motor de comparação externo;
- mensagens de erro com motivo da captura, nos três idiomas, para orientar o candidato.

## Decisão

O Face Check mantém a camada `http/` com os dois despachantes. Cada rota em `app/api/face_check` continua sendo um arquivo próprio que escolhe a operação.

Essa camada segue as mesmas regras dos outros módulos:

- **Autorização fica no caso de uso ou no repositório, nunca no controller.** O controller só autentica (`requireFaceCheckActor` ou token do link), valida a entrada com Zod e traduz os erros. A regra "só o dono altera as configurações" está em `updateSettingsUseCase` (403 `FORBIDDEN`), além do `PrismaSettingsRepository`.
- **Infraestrutura é montada no container.** `faceCheckContainer` monta os casos de uso da verificação, `faceCheckCandidateContainer` monta o acesso do candidato e `faceCheckPropertyContainer` monta a lista de imóveis. O controller não instancia repositórios.
- **Operação nova** entra como caso de uso em `verification/application/use-cases` e como `case` no despachante, com o schema Zod no `openapi.ts`.

## Consequências

- Quem conhece os outros módulos encontra as regras de negócio no mesmo lugar (casos de uso), mesmo com a entrada HTTP diferente.
- Ficam como exceções conhecidas, a tratar em tasks próprias:
  - a operação `status` ainda consulta o id da sessão com o Prisma no controller, para disparar a análise depois da resposta;
  - os services do cliente continuam como objetos simples;
  - `app/api/team/*` e `app/api/register` compõem containers dentro da rota (fora do Face Check).
