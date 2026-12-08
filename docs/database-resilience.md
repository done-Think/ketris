# Pool de conexões e contingência do rate limiter

DTK-252, achado F-46: limitar conexões e preservar leituras da política geral da API
durante falhas do contador, mantendo autenticação, inquiry e escritas fechadas.
Esta seleção trata somente a F-46. A validação local não autoriza publicação nem
alterações em staging ou produção.

## F-46: orçamento de conexões e contingência

O pool principal tem `max: 3`, aquisição/conexão de até 10 segundos e descarte ocioso
em 10 segundos. Statements têm limite de 10 segundos. Transações interativas têm
`maxWait: 10000` e `timeout: 10000`; a listagem de contratos explicita esses limites.
O prazo de aquisição anterior, de dois segundos, rejeitava leituras durante rajadas
antes de o pool conseguir atendê-las. Ampliar a espera não aumenta a capacidade do banco;
a latência e o orçamento de conexões precisam ser medidos para o tráfego previsto.

O contador usa um cliente separado, com uma conexão, conexão/aquisição de até um segundo
e statement de até 150 ms. Isso impede um bloqueio na tabela de contadores de ocupar o pool de dados.
Os dois clientes ficam em `globalThis` também em produção, para reutilização entre
carregamentos de módulos no mesmo contexto Node.js. O orçamento configurado é de três
conexões de dados por contexto e uma do contador. Processos, workers ou funções com
contextos separados têm seus próprios pools; não há um limite global de quatro conexões
por máquina ou por implantação. Ferramentas e scripts têm orçamentos separados.

Somente `GET`/`HEAD` na política geral `api` podem usar contingência. O contador
compartilhado continua sendo usado em condições normais. As leituras aguardam numa
fila de até 128 chamadas e espera máxima de dez segundos, com uma operação por vez.
O prazo de um segundo começa quando a operação é enviada ao contador, sem incluir
a espera na fila. Se a fila estiver cheia ou a espera esgotar, a resposta é 503,
sem consumir a contingência nem abrir o circuito. Uma falha ou timeout da operação
abre o circuito por cinco segundos. Se a operação continuar pendente, nenhuma nova
consulta é enviada até ela terminar. A contingência admite até 30 leituras em uma janela de dez segundos,
para a instância inteira; trocar de IP não renova esse orçamento. Esgotar esse orçamento
retorna 429. Respostas em contingência usam `X-RateLimit-Mode: local-fallback` e `no-store`.

Auth, recuperação de senha, inquiry e escritas continuam falhando com 503 quando o
contador compartilhado está indisponível. A contingência não substitui autenticação,
isolamento por tenant nem a validação da versão do contrato HTTP. Ela também não
torna uma consulta de negócio disponível quando o próprio banco está fora do ar.

O fallback em memória é local, não um limite global entre instâncias. A soma dos pools
de todos os contextos de execução deve caber no orçamento real do banco, preservando
conexões administrativas. Medir a topologia do hosting e o `max_connections` efetivo;
não assumir o valor de 87 conexões como capacidade medida.

### Fluid e proxy externo

`attachDatabasePool` foi avaliado. Ele cuida do encerramento de conexões ociosas no
Fluid Compute, mas não limita o total entre instâncias. A integração exigiria expor
o `pg.Pool` ao lifecycle da Vercel e adicionar `@vercel/functions`, ausente das
dependências diretas. Esta entrega mantém o adapter existente e não adiciona essa
dependência. A ativação de Fluid e o dimensionamento de instâncias precisam de
verificação no ambiente de hospedagem.

RDS Proxy ou PgBouncer continuam opções para limitar o total de conexões no servidor.
RDS Proxy exige conectividade privada compatível com a aplicação; a topologia de
staging documentada em `infra/terraform/README.md` não fornece isso. Nenhum recurso
AWS foi provisionado ou alterado nesta entrega.

Referências: [pool Prisma 7](https://www.prisma.io/docs/orm/v7/prisma-client/setup-and-configuration/databases-connections/connection-pool)
e [pooling na Vercel](https://vercel.com/kb/guide/connection-pooling-with-functions).

O `fillfactor` dos contadores passa a 80. Autovacuum usa limiar de 50 linhas e fator
de 0,02; autoanalyze, 50 linhas e fator de 0,05. A mudança não reescreve a tabela nem
recupera espaço antigo imediatamente. Não executar `VACUUM FULL` automaticamente.
Monitorar `pg_stat_user_tables`, atualizações HOT e duração da limpeza após publicação.

## Ensaio reproduzível

Com o PostgreSQL local disponível, executar na raiz:

```sh
npm run db:test:resilience
```

O runner só aceita host local. Cria um database com nome aleatório `ketris_db_review_*`,
aplica toda a cadeia de migrations, roda os testes e remove somente esse database.
Não usa o database de desenvolvimento como fixture. Para outro servidor local,
definir `DATABASE_REVIEW_SERVER_URL` apontando para o database administrativo `postgres`.

O fixture de carga contém dez mil imóveis publicados e 50 mil cobranças, além dos
usuários e relacionamentos necessários. O teste HTTP do harness envia 100 requisições concorrentes pelo proxy e pelo handler real de
estatísticas, acompanha `pg_stat_activity` e exige 100 respostas 200.
Outro teste bloqueia a tabela de contadores e verifica leitura real e fail-closed sensível.

Depois da integração, `scripts/database-resilience-production.mjs` executa `next build`
e `next start` contra o mesmo banco descartável. Faz três rodadas SSR, uma de API e
uma mista, cada uma com 100 chamadas concorrentes e cota alta. Exige 100 respostas 200,
conteúdo vindo do banco e ausência de fallback, timeouts de aquisição e excesso de
conexões nos logs. A monitoração a cada cinco milissegundos confere dados, contador e
total combinado. O p95 é registrado, sem um SLO de latência definido por este ensaio.
Em cenários separados, verifica 429 por cota real e contingência por bloqueio da tabela,
mantendo login, inquiry e escrita fechados com 503. O relatório fica em
`.local/database-resilience-production.json`, fora do Git.

O ensaio usa um processo Next.js local: não comprova cold starts, topologia de rede,
várias instâncias Fluid nem capacidade do RDS. O orçamento observado nesse processo
não substitui medição no hosting. A task principal ainda exige validação no ambiente
representativo e aprovação antes de qualquer aplicação externa.

### Limitação sob disputa de CPU

Em uma execução anterior da worktree completa, relatada na revisão, o ensaio rodou junto com typecheck e testes
unitários. A rajada em processo falhou com `timeout exceeded when trying to connect`,
mesmo com aquisição de até dez segundos. Executado sozinho, o ensaio passou.
Essa execução não foi reproduzida nesta revisão documental.

O resultado mostra sensibilidade à disputa de recursos, mas não determina sozinho
que o pool deva aumentar. CPU, duração das consultas, tempo de retenção das conexões
e orçamento total do banco precisam ser medidos em conjunto. O prazo maior de aquisição
não garante capacidade para atender a mesma carga quando os recursos disponíveis mudam.

Executar o ensaio de referência sem concorrência com build, typecheck ou testes
unitários. Registrar separadamente cenários com disputa de recursos, sem descartar
suas falhas. Antes de fechar a F-46 no ambiente representativo, acompanhar tempo
de espera por conexão, timeouts de aquisição, latência p95, CPU e conexões usadas.
Definir o SLO e dimensionar os pools com o número de processos, workers e funções previsto.

### Comparação local com instrumentação

Para comparar a execução isolada com uma execução concorrente controlada:

```sh
npm run db:test:resilience -- --compare-contention
```

O build e as rodadas de referência terminam antes de iniciar os processos concorrentes.
A comparação repete a rodada mista de 100 chamadas com typecheck e testes unitários de
contratos e segurança. O typecheck usa `tsc --noEmit --incremental false`, sem executar
`next typegen` nem reescrever os artefatos usados pelo servidor. Os testes usam até dois
workers; cada processo Node concorrente tem heap limitado a 1536 MiB. Essa configuração
não reproduz necessariamente a quantidade de workers usada na execução relatada.

A sonda `scripts/database-resilience-probe.mjs` é carregada somente no processo Next
do ensaio, por `--import`. Ela exige IPC, a marca de isolamento e a URL de um banco
local descartável. Nenhuma alteração no adapter ou nos limites do produto é necessária.
Ela preserva as formas Promise e callback do `pg` e registra números, sem SQL,
parâmetros, credenciais ou conteúdo de usuários.

O relatório `.local/database-resilience-contention.json` inclui aquisição do pool,
retenção de conexão, tempo observado das consultas no driver, falhas e tamanho da fila.
A aquisição inclui o estabelecimento de conexões novas. O tempo no driver inclui rede
e atraso do event loop; não equivale ao tempo puro de execução no PostgreSQL.
Também são amostrados conexões ativas, esperas por lock e idade de consultas em execução.

CPU e memória disponível da máquina são amostradas pelo runner. No Windows,
`scripts/database-resilience-resources.ps1` coleta atividade de páginas e disco.
As métricas do processo Next incluem CPU, RSS e atraso do event loop. A instrumentação
acrescenta algum custo e fica ativa nos dois cenários comparados.

O relatório registra os processos concorrentes ativos no início e no fim da rodada,
se terminaram ou foram encerrados pelo ensaio, e eventuais falhas de coleta. Se a memória
disponível cair abaixo de 512 MiB, os processos concorrentes são interrompidos e isso
fica registrado. Não interpretar esse cenário como execução concorrente completa.
Os dados são preservados mesmo se a comparação falhar. Falhas ou sucesso nessa carga
local controlada não comprovam o comportamento de staging ou produção.

## Validação da seleção isolada

Esta sele??o foi validada sobre a `dev` no commit `40a2016f`, incluindo somente
as mudan?as da DTK-252/F-46. A c?pia de revis?o n?o cont?m os ?ndices e as
otimiza??es da F-48 nem os CHECKs e as guardas de seed da F-69.

Passaram 76 testes unit?rios direcionados, sete testes de integra??o, TypeScript,
ESLint e o build de produ??o. A cadeia de migrations usada cont?m somente a nova
migration dos contadores, al?m das migrations j? existentes na `dev`.

As cinco rodadas abaixo enviaram 100 chamadas simult?neas cada uma. Todas tiveram
100 respostas 200, conte?do v?lido vindo do banco e aus?ncia de fallback e 5xx.

| Rodada    | Respostas 200 | Pico de dados | Pico do contador | Pico combinado | p95     |
| --------- | ------------- | ------------- | ---------------- | -------------- | ------- |
| SSR 1     | 100           | 3             | 0                | 3              | 5942 ms |
| SSR 2     | 100           | 3             | 0                | 3              | 3137 ms |
| SSR 3     | 100           | 3             | 0                | 3              | 4260 ms |
| API       | 100           | 3             | 1                | 4              | 2531 ms |
| SSR + API | 100           | 3             | 1                | 4              | 3467 ms |

Com cota geral igual a dois, o cen?rio separado teve duas respostas 200 e 98
respostas 429, sem conting?ncia. Com a tabela de contadores bloqueada, a leitura
retornou 200 com fallback; login, inquiry e escrita retornaram 503. O servidor de
teste foi encerrado e o banco descart?vel foi removido.

A medi??o ? local e n?o define um SLO nem comprova capacidade no hosting.
O teste com disputa de CPU relatado anteriormente continua sendo uma limita??o
a investigar no ambiente representativo; n?o foi repetido nesta sele??o.
