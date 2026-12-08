# Integridade, migrations e seed

Rascunho preservado da F-69. Este conteúdo permanece fora da seleção da DTK-253.
O ensaio próprio é `node scripts/test-database-integrity.mjs`, em banco descartável.

## F-69: migrations, CHECKs e seed

Novas migrations usam `YYYYMMDDHHMMSS_nome_descritivo_em_ingles`, com o instante
real de criação em UTC e prefixo único. Não antecipar datas. Não renomear, editar
nem reorganizar migrations já compartilhadas/aplicadas: seus checksums são históricos.
Os três diretórios antigos sem nome e os timestamps duplicados históricos são preservados.

Cada `CREATE INDEX CONCURRENTLY` tem sua própria migration, com um único comando.
Múltiplos comandos no mesmo script podem criar uma transação implícita e impedir
`CONCURRENTLY`. `pg_trgm` é criado antes dos índices; verificar previamente a permissão
de instalação da extensão no destino. Índices representáveis também constam do schema Prisma.
O índice de expressão de e-mail é mantido pelo SQL da migration.

A extensão fica isolada em `20261203202430_enable_pg_trgm`, antes dos índices GIN.
Os ajustes dos contadores ficam em `20261204161527_rate_limit_storage` e pertencem
à F-46; a instalação da extensão pertence à F-48. A separação foi feita antes do
compartilhamento, após conferir que as migrations novas não constavam no histórico
do banco local. A sequência atual contém 29 novos diretórios; o resultado de
03/12/2026 abaixo registra o ensaio anterior, com 28, e não valida esta reorganização.

A adição dos CHECKs verifica dados existentes e recusa dados inválidos. Novas escritas
passam a exigir dia 1–31, início anterior ao fim e valores positivos para contrato e cobrança.
Os CHECKs entram como `NOT VALID`; a migration seguinte valida os registros existentes,
sem manter o bloqueio de adição durante a varredura. Timeouts de lock e statement impedem
esperas indefinidas. Se a validação falhar, as restrições já adicionadas continuam protegendo
novas escritas. Corrigir os dados sob revisão e resolver a migration antes de prosseguir.

Antes de aprovar a aplicação no destino, executar somente o diagnóstico de leitura:

```sql
SELECT count(*) AS invalid_contracts FROM contracts
WHERE "dueDay" NOT BETWEEN 1 AND 31 OR "startDate" >= "endDate" OR amount <= 0;
SELECT count(*) AS invalid_charges FROM charges WHERE amount <= 0;
```

Uma criação concorrente interrompida pode deixar um índice inválido. Inspecionar
`pg_index.indisvalid` e o histórico Prisma antes de recuperar uma migration.
Não usar `IF NOT EXISTS` para ocultar índices inválidos. A remoção do índice inválido
e `migrate resolve --rolled-back` exigem revisão e autorização próprias.

O seed exige `PLATFORM_ADMIN_EMAIL` válido. `NODE_ENV=production` ou
`VERCEL_ENV=production` também exige `KETRIS_ALLOW_PRODUCTION_SEED=1`. As guardas
executam antes de consultar/escrever no banco. Na primeira criação, a senha é validada
antes de criar o tenant de sistema. Seeds demonstrativos ficam em fixtures de teste.
Não definir a flag de produção permanentemente nos ambientes de execução.

Metadados de unicidade são extraídos de `meta.target` ou do campo estruturado
`driverAdapterError.cause.constraint`, sem pesquisar o JSON inteiro.
