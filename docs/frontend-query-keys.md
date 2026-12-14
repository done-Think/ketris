# Chaves de query e invalidação no frontend

Referência para quem mexe em hooks do React Query em `apps/web/src`.

## Regras

- Cada módulo é dono das chaves dos seus dados e as monta numa fábrica (`<modulo>QueryKeys` em
  `config/` ou no hook). Toda fábrica começa pela raiz do domínio em
  `shared/config/query-domains.ts` (`queryDomainKeys`).
- Módulos do frontend não importam uns aos outros. Para invalidar dados de outro módulo, use
  `queryDomainKeys.<dominio>` ou `tenantDomainKey('<dominio>', tenantId)`, nunca uma string.
- `tenantDomainKey` só existe para domínios cujo dono coloca o tenant logo depois da raiz. O teste
  `shared/tests/config/query-domains.test.ts` falha se um dono mudar esse formato.
- `shared/tests/config/no-literal-query-invalidation.test.ts` falha se algum
  `invalidate/remove/refetch/cancel/resetQueries` usar chave literal.

## Escopo da sessão nas chaves

- Dados de tenant usam `useQueryScope()` (`shared/hooks/use-query-scope.ts`): a tupla estável
  `[tenantId, userId, role]` entra na chave como segmentos separados (`...scope`), nunca como
  string concatenada. O console da plataforma, que não tem tenant, usa `[userId, platformRole]`.
- Quem usa `placeholderData` passa `meta: { scope }` e `placeholderData: keepPreviousInScope(scope)`.
  A guarda compara o escopo guardado no `meta`, não a posição dos segmentos na chave: depois de
  trocar de conta ou imobiliária, a tela nunca mostra dados da sessão anterior.

## Mapa de invalidação entre módulos

| Quem invalida (mutation)                               | Dados invalidados                                                                                                                               |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Contratos: qualquer mudança (`useInvalidateContracts`) | contratos do tenant, `properties`, oportunidades do CRM do tenant, imóveis do CRM, financeiro do tenant, toda a `agenda`, manutenção do tenant  |
| CRM: criar/editar/arquivar oportunidade                | oportunidades do tenant, contatos do CRM do tenant, `contracts`                                                                                 |
| CRM: registrar atividade da oportunidade               | oportunidades do tenant, contatos do CRM do tenant, `team`, `dashboard`                                                                         |
| CRM: criar/editar/arquivar contato                     | contatos do CRM, `contracts`                                                                                                                    |
| Imóveis: criar/editar/publicar/excluir                 | `properties`, `agenda`, `team`, `contracts`, imóveis do marketplace, imóveis e imóvel publicado do CRM, `dashboard`, `financial`, `maintenance` |
| Financeiro: mudanças em cobranças                      | financeiro do tenant, `dashboard` do tenant                                                                                                     |
| Equipe: aprovar/recusar vínculo                        | pedidos de vínculo do tenant, `team`, `auth` do tenant                                                                                          |
| Manutenção: regularizar vínculos                       | `maintenance-options`, `maintenance`                                                                                                            |
| Instagram: conectar/desconectar/publicar               | `instagram-connection`, `instagram-publications`                                                                                                |
| Importação de planilha (`useImportCommit`)             | contatos: `crm`, `contracts`; imóveis: os mesmos da criação manual; contratos: os de `useInvalidateContracts` + `team`, `dashboard`             |

Ao criar uma mutation que afeta outro módulo, acrescente a linha aqui.
