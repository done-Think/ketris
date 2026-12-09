# Convenção de testes

Como organizar os testes do `apps/web`. Vale para todo teste novo e para os arquivos que forem alterados; os testes antigos fora da convenção são ajustados aos poucos.

## Onde fica cada teste

O teste fica numa pasta `tests/` ao lado do código que ele cobre, repetindo a camada:

| Código                                    | Teste                                                              |
| ----------------------------------------- | ------------------------------------------------------------------ |
| `modules/<módulo>/components/X.tsx`       | `modules/<módulo>/tests/components/X.test.tsx`                     |
| `modules/<módulo>/hooks/use-x.ts`         | `modules/<módulo>/tests/hooks/use-x.test.tsx`                      |
| `server/<módulo>/application/use-cases/x` | `server/<módulo>/tests/application/use-cases/x.test.ts`            |
| `server/<módulo>/schemas/x.schema.ts`     | `server/<módulo>/tests/schemas/x.schema.test.ts`                   |
| `server/<módulo>/infrastructure/x`        | `server/<módulo>/tests/infrastructure/x.test.ts`                   |
| `app/api/<área>/.../route.ts`             | `app/api/<área>/tests/.../route.test.ts` ou `.integration.test.ts` |

- **Unitário ou integração** é decidido pelo nome, não pela pasta: `*.integration.test.ts` roda contra o banco real (`npm run test:integration`), e o resto roda no `npm run test:run`. Nas rotas, os dois tipos convivem na mesma pasta `tests/`.
- Dados de apoio de um módulo ficam em `tests/fixtures/`.
- O `npm run check:conventions` (também no CI) recusa arquivo `*.test.ts` ou `*.test.tsx` fora de uma pasta `tests/`.

## Idioma e nomes

- `describe` e `it` em inglês, descrevendo o comportamento: `it('rejects a due date before today')`.
- Os textos da tela continuam em português nas asserções, porque são as mensagens reais do `pt`. Prefira procurar pelo papel e pelo nome acessível (`getByRole('button', { name: 'Salvar' })`) em vez de comparar frases inteiras.

## Tamanho

- Arquivos novos com menos de 400 linhas. Quando um arquivo passar disso, divida por comportamento (por exemplo, `ChargesPage.create.test.tsx` e `ChargesPage.filters.test.tsx`).

## Helpers compartilhados (`src/test`)

| Helper                               | Para quê                                                                      |
| ------------------------------------ | ----------------------------------------------------------------------------- |
| `renderWithProviders(ui, client?)`   | Renderiza com React Query e o tema do MUI; devolve também o `client`          |
| `TestProviders`                      | Os mesmos providers como `wrapper` do `renderHook`                            |
| `createTestQueryClient()`            | `QueryClient` sem novas tentativas em queries e mutations                     |
| `queueAfterTask` / `flushAfterTasks` | Executa na hora o que a rota agenda com `after()` do Next                     |
| `setupUser()`                        | `userEvent` sem atraso entre teclas e eventos: o padrão para digitar e clicar |

## Tempo e espera

- Testes que dependem da data fixam o relógio com `vi.useFakeTimers({ toFake: ['Date'] })` e `vi.setSystemTime(...)`, e voltam com `vi.useRealTimers()` no `afterEach`.
- Para digitar e clicar nos testes de componente, use `setupUser()`. Um teste que dependa do atraso real entre os eventos (por exemplo, da ordem entre `onBlur` e `onClick`) usa `userEvent.setup()` e diz o motivo no nome do teste.
- No Cypress, nada de `cy.wait(<milissegundos>)`. Espere por algo visível (`cy.contains(...).should(...)`), por uma requisição com alias (`cy.wait('@alias')`) ou controle o relógio com `cy.clock()` e `cy.tick()`. A única exceção é provar que nada acontece num intervalo (por exemplo, que uma contagem não recomeça sozinha): aí a espera fixa fica, seguida da verificação do que não pode ter acontecido.
- Os specs do Cypress ficam em `apps/web/cypress/e2e/<módulo>/` e, até o MVP, rodam localmente com `npm run e2e` (fora do CI, ver DTK-407).
