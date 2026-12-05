# Índices trigram e compostos para buscas e listagens

DTK-253, achado F-48. A branch trata consultas e índices sem depender das alterações
de pool e rate limit da F-46. CHECKs e guardas do seed pertencem à F-69.

## F-48: consultas e índices

Índices B-tree cobrem `(tenantId, createdAt DESC, id)` de Contract, Charge,
Opportunity, Contact, Lead e Property. Outros cobrem as ordenações efetivas por
`updatedAt DESC, id` e o intervalo da agenda por `tenantId, start, id`.
O índice `contracts_property_id_idx`, criado pela migration
`20261203204413_contracts_property_id_idx`, cobre `contracts.propertyId` nas consultas
que relacionam contratos e imóveis, incluindo a busca de cobranças pelo título do imóvel.

GIN com `pg_trgm` cobre as colunas pesquisadas de cobranças, contratos, partes,
imóveis, endereços, responsáveis e catálogo de oportunidades. `users` também tem
índice de expressão `lower(btrim(email))`; a resolução de participantes da agenda
usa essa expressão, preservando a seleção por tenant e rejeição de ambiguidades.
Login/cadastro já usam `normalizeEmail` e igualdade; não foram reescritos.

A busca SQL de contratos combina candidatos por código, título e nome da parte
com `UNION`, para permitir os respectivos índices. Os indicadores são calculados
com uma agregação, preservando o escopo autorizado e os períodos de 30/90 dias.
A API mantém a paginação por OFFSET e as opções de ordenação existentes.

A listagem também corrige diferenças entre o SQL anterior e `contractReadWhere`:
o corretor vê os contratos cuja oportunidade de origem está sob sua responsabilidade,
mesmo quando não é responsável pelo imóvel. O acesso como parte `LANDLORD` não fica
subordinado ao filtro de responsável do tenant. O `totalCount` considera a busca e
o período, como os itens paginados. Os indicadores continuam calculados sobre todo
o escopo autorizado, sem os filtros da listagem. Essas correções de comportamento
devem constar na descrição do PR da F-48, além das melhorias de desempenho.

Na busca de cobranças, os candidatos também são combinados por `UNION`. Totais e
indicadores são obtidos em uma agregação; a busca dos registros finais reaplica a
restrição de acesso. Isso evita repetir sete contagens com filtros relacionais.

GIN não substitui todos os scans. Termos muito curtos, buscas pouco seletivas e
ordenações por expressões podem levar o planner a escolher outro plano. O ensaio
não força `enable_seqscan=off`. As buscas normalizadas por tradução/acentos do CRM
não são equivalentes a um índice GIN de texto simples; ampliar sua cobertura exige
medir as expressões efetivas, sem prometer aceleração de todas as telas.

## Migrations e operação

Esta entrega contém 26 migrations: a extensão `pg_trgm` e 25 índices.
`20261203202430_enable_pg_trgm` instala a extensão antes dos índices GIN.
Cada `CREATE INDEX CONCURRENTLY` ocupa sua própria migration, com um único comando.
Índices representáveis constam de `schema.prisma`; o índice de expressão de e-mail
fica no SQL. Não alterar migrations já compartilhadas ou aplicadas.

As declarações de compatibilidade ficam em `infra/deploy/staging.json`. A instalação
da extensão exige permissão no destino. Uma criação concorrente interrompida pode
deixar índice inválido: conferir `pg_index.indisvalid` e o histórico Prisma antes
de qualquer recuperação, com autorização própria. Não usar `IF NOT EXISTS` para
ocultar índice inválido. O rollback da aplicação pode manter esses índices e a extensão.

## Ensaio local

`npm run db:test:search-indexes` cria um banco local descartável, aplica a cadeia de
migrations disponível, executa os testes e remove somente esse banco. Não usa o banco
de desenvolvimento como fixture. `DATABASE_REVIEW_SERVER_URL` permite escolher outro
PostgreSQL local, apontando para o database administrativo `postgres`.

O cenário contém 50 mil cobranças, dez mil imóveis, oportunidades, usuários, leads e
contatos, nove mil contratos e partes. O ensaio compara resultados e planos das
consultas reais antes e depois dos índices, com `EXPLAIN (ANALYZE, BUFFERS)`, sem
forçar `enable_seqscan=off`. Verifica ordenação, e-mail normalizado e os escopos de
tenant, corretor, proprietário e locatário. As rotas de contratos, cobranças e agenda
também têm testes de integração. O fixture é exclusivo do banco descartável.

Testes, runner e documentação da F-48 têm nomes próprios; não substituem os da F-46.
A validação desta seleção isolada deve excluir os rascunhos da F-69 presentes na
worktree. Medições locais não comprovam latência nem capacidade de staging/produção.
Não executar migrations ou deploys nesses ambientes sem autorização.

### Validação da seleção DTK-253

Em 2026-12-04, a seleção isolada da F-48 passou no typecheck, no ESLint dos arquivos
TypeScript alterados, no Prettier dos arquivos suportados, em 439 testes unitários,
195 testes de scripts e 67 testes de integração com PostgreSQL local descartável.
A cadeia de migrations foi aplicada somente nesse banco temporário.

O ensaio mediu 25 consultas: a soma dos tempos de execução dos planos passou de
196 ms antes dos índices para 85 ms depois. Os planos usaram, entre outros,
`charges_code_trgm_idx`, `charges_description_trgm_idx`, `contracts_code_trgm_idx`,
`contract_parties_name_trgm_idx`, `properties_title_trgm_idx` e
`contracts_property_id_idx`. Esses valores representam uma execução local; não
constituem uma garantia de desempenho em staging ou produção.
