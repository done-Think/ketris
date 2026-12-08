# Publicação coordenada da refatoração

Status em 29/10/2026: última publicação automática confirmada no commit
`4105c505a15786578dfe591a59d8b298176fee6b`, após o merge do PR #167.
A [execução 40974855116](https://github.com/done-Think/ketris/actions/runs/40974855116) aprovou
2.921 testes unitários, 739 integrações, build e 67 cenários de navegador. A release verificou
o destino, não encontrou migrations pendentes, conferiu o schema, aprovou login no candidato,
promoveu o artefato e aprovou login no domínio público. Sessão e estatísticas públicas
responderam 200 com o SHA esperado; estatísticas exigem o contrato HTTP v3. Consultas externas
conferiram esse SHA, OpenAPI `3.0.0`, recusa de v2/versão ausente com 409 e páginas PT/EN/ES com 200.
Os fluxos privados de S3 e o envio SES foram exercitados no artefato anterior `87ead6ce` em 29/10,
conforme abaixo. A medição inicial e o ensaio exploratório estão no
[registro do limite distribuído](technical-debt/api-distributed-rate-limit.md).

Antes dessa publicação, o merge do PR #166 (`0c65673e`) aprovou quality e build, mas o teste de seleção
de bairro/cidade verificou a URL antes de a navegação terminar. A
[execução 40943395733](https://github.com/done-Think/ketris/actions/runs/40943395733) falhou
em `auth-e2e` e ignorou `release-staging`, preservando `87ead6ce`. O PR #167 corrigiu a espera do
teste e preserva capturas de falha como artefatos por execução/tentativa, durante sete dias.

### Contrato HTTP v3 publicado

Com o inventário do staging limitado ao site Ketris, o PR #167 encerrou a transição de entradas
legadas: contrato HTTP v3, ações CRM canônicas e access tokens de tenant com `role`. Frontend, OpenAPI, tipos
gerados e smoke de publicação usam a mesma versão. O domínio público serve `4105c505` com v3.

Abas com v2 recebem 409 antes do handler e devem recarregar. Cookies de tenant dependentes
do claim aposentado exigem novo login; sessões canônicas conservam suas verificações de usuário
e versão. Históricos antigos permanecem legíveis. A cadeia de 53 migrations não muda.

Verificação local: 338 testes unitários direcionados, 39 testes dos scripts, 33 integrações
PostgreSQL e 67 cenários Cypress em 18 specs aprovados, além de build, tipos, lint, guardas e
OpenAPI. O navegador conferiu a sessão canônica, o novo login exigido pelo cookie legado e
o bloqueio de mutações de abas v2 antes da escrita. Os bancos descartáveis foram removidos.
O Cypress usou espera padrão de comandos de 30 s somente na CLI local; o CI mantém seus tempos padrão.

### Integrações exercitadas em 29/10/2026

- SES: requisição de confirmação pelo site para destinatário autorizado; o contador do SES
  passou de zero para um envio e o usuário confirmou o recebimento no Outlook, com remetente
  `contato@donethink.com`. O cadastro temporário da aplicação foi removido. A identidade verificada
  de envio é independente da URL Vercel do site.
- S3: APIs reais de Contracts e Maintenance, preflights HTTP da origem de staging, PUT com
  checksum, confirmação e downloads assinados com integridade conferida. Acesso anônimo e de
  outro tenant foram recusados. O registro manual das duas partes usou o PDF/hash corretos e
  produziu auditoria. Duas rodadas cobriram arquivos pequenos, PDF de 10 MiB e PNG de 7,49 MiB.
  Os quatro tenants temporários, registros e quatro versões S3 foram removidos.

As evidências detalhadas estão em [Contracts](technical-debt/contracts-s3-cors.md) e
[Maintenance](technical-debt/maintenance-s3-cors.md). Aceite humano das telas e ensaios de carga
no hosting continuam separados desses testes de integração.

A migration de renome muda o contrato físico do banco. Uma instância antiga não pode continuar
atendendo durante a troca. `X-Ketris-Api-Version` protege o contrato HTTP; não adapta uma
instância antiga ao banco novo. O incidente abaixo ocorreu com migrations manuais e deploy independente.
A automação de mudanças compatíveis coordena essas etapas e foi exercitada no staging.

## Automação implementada e validada no staging

Implementação integrada à `dev` pelo PR #162, commit `2ae29ef12f3d3dde8d69bb00263e5b10ed5d1718`.
Secrets, variables e restrição à branch `dev` foram configurados no GitHub Environment
`staging`. A [primeira execução](https://github.com/done-Think/ketris/actions/runs/40812034760)
expôs a ausência do repasse dos secrets. Nenhum deploy, reset ou apply AWS foi executado
nessa tentativa. O PR #163 corrigiu o repasse nominal dos secrets e a duplicação de CI nas
branches de trabalho; a execução bem-sucedida de 29/10 está registrada acima.

> **E2E fora do CI até o MVP (DTK-407).** Desde 05/12/2026 o job `auth-e2e` não existe mais:
> `plan` exige só a evidência de `quality` e `validation` aprova com `quality`. Onde esta página
> cita `auth-e2e` ou "ambas as evidências", leia apenas `quality`. A volta está na DTK-406.

```text
PR → quality → evidência do conteúdo testado
Merge na dev → plan → reutiliza a evidência ou executa quality
             → validation → deployment candidato sem promoção
             → migrations pendentes → diff do schema → conta de smoke isolada
             → login no candidato → promoção → login no domínio público
```

O CI chama o workflow reutilizável `deploy-staging.yml` pelo mesmo SHA. A chamada automática
não depende de `workflow_dispatch` na `main`. Push de outra branch e PR não publicam. O CI da
`dev` não é cancelado por outro push; release e reset compartilham a trava
`ketris-staging-release`. Um commit superado é recusado antes da alteração do banco.

Os testes completos rodam em cada abertura, reabertura ou atualização de PR. O gatilho
`push` fica restrito à `dev` e à `main`: branches de trabalho precisam de um PR aberto para
executar o CI, incluindo PRs em rascunho. Isso evita executar as mesmas suítes por push e
por atualização do PR. Depois do merge, `plan` confere se o conteúdo integrado na `dev`
corresponde ao conteúdo já aprovado. A execução na `main` mantém os testes completos.

### Reaproveitamento da validação do PR

O reaproveitamento exige um PR efetivamente integrado na `dev` por aquele commit e uma
execução bem-sucedida do workflow `ci.yml` para o último commit do PR, no mesmo repositório.
O Git tree completo precisa coincidir: arquivos, conteúdo, permissões e configuração do CI.
O SHA do commit pode mudar no merge; isso não altera necessariamente o conteúdo testado.

Cada job registra seu próprio Git tree em um artefato imutável após concluir os testes,
com o checkout limpo. `plan` exige evidências de **quality e E2E**, vinculadas ao PR, à mesma
execução/tentativa e ao conteúdo integrado. O nome do artefato registra essa identidade;
o JSON contém apenas metadados de Git e Actions, sem código, tokens ou dados da aplicação.
Os artefatos são retidos por sete dias, mas só permitem reaproveitamento por **24 horas**.
Falha no upload da evidência não invalida testes aprovados: o merge executa a suíte completa.

Executam a suíte completa: push sem PR integrado correspondente, atualização forçada, histórico indisponível,
push cujo primeiro pai não é o commit anterior da `dev`, fonte de outro repositório,
CI mais recente incompleto/falho, evidência ausente/expirada, mudança de conteúdo ou falha
de consulta/permissão no GitHub. Reexecuções parciais sem ambas as evidências da mesma
tentativa também usam a suíte completa. Não se escolhe uma execução verde antiga para
substituir uma execução mais recente que falhou.

Mudanças em `.github/`, `scripts/ci-validation.mjs`, `scripts/ci-validation-lib.mjs` ou em
seu teste exigem CI completo após o merge. Portanto, **o primeiro merge desta otimização
ainda executa os testes completos**; os próximos PRs podem reaproveitar suas aprovações.

O job `validation` aprova somente uma destas condições: `quality` e `auth-e2e` aprovados
na execução atual, ou `plan` comprovando a validação do PR e ambos os jobs redundantes
dispensados. Somente `validation` aprovado libera `release-staging`; falha/cancelamento
nunca libera publicação. Quando há reaproveitamento, ver `quality` e `auth-e2e` como
**skipped** é esperado, enquanto `plan`, `validation` e `release-staging` devem executar.
Os resumos de `plan` e `validation` mostram o motivo, o Git tree e a execução reutilizada.

**Validação local.** Há uma terceira condição de reaproveitamento. O hook `.husky/pre-push` roda uma
validação **rápida** (typecheck, lint, unit) e grava uma atestação `fast` (_git note_
`refs/notes/lv/<sha>`), que **não** dispensa o CI: o E2E continua sendo o portão do PR. Já
`npm run validate:local` roda a suíte completa (com integração e, conforme o diff, E2E) e grava uma
atestação `full`. Quando o commit de topo do PR (ou o commit enviado direto para a `dev`) tem
atestação `passed` de escopo `full` com o mesmo Git tree do conteúdo avaliado e a política do CI não
mudou, `quality` e `auth-e2e` também são
dispensados (`plan` informa `LOCAL_ATTESTATION`; `validation` aprova como `attested`). Atestação
ausente, de outro conteúdo ou **pulada** (`SKIP_PREPUSH`) executa a suíte completa e registra um aviso
de auditoria no resumo, com o autor e o motivo, ou com o autor do push quando o hook foi ignorado
(`--no-verify`). Alterações em `.husky/` e nos scripts de validação local também exigem CI completo.
Detalhes de uso em [README.md](../README.md#validação-local-husky--commitlint).

Essa consulta usa somente o `GITHUB_TOKEN` automático, com leitura de conteúdo, Actions
e PRs. Nenhum secret ou configuração adicional de AWS/Vercel é necessário. O deploy
continua construindo seu próprio candidato com as configurações de staging e realizando
migrations, conferência do schema e smoke tests antes da promoção.

A chamada repassa nominalmente os três secrets obrigatórios e o override opcional de bypass.
O job reutilizável continua vinculado ao environment `staging`, cujos valores prevalecem.
Sem esse repasse, o GitHub resolve os secrets como vazios mesmo com `environment` declarado;
ver [secrets em workflows reutilizáveis](https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows).

A CLI Vercel está fixada em `65.5.0`. O candidato é preparado por `--prod --skip-domain` e
promovido sem rebuild; o alvo production é do projeto de STAGING `ketris-web-x9bk`, não da
produção do Ketris. Nome, IDs, Root Directory, domínio e destino PostgreSQL são conferidos.
O header `X-Ketris-Release-Sha` permite confirmar o commit do candidato e do domínio público.
Ver [deploy pela CLI](https://vercel.com/docs/cli/deploying-from-cli).

Depois de promover, a checagem pública aceita até 20 leituras de estatísticas para observar o
SHA esperado, com intervalo de 1,5 s quando ainda recebe outro SHA. Essas novas tentativas
ocorrem antes de qualquer requisição de autenticação. Erros de contrato, HTTP ou login
continuam interrompendo a release; chamadas de login/logout não são repetidas. A checagem
do candidato permanece imediata.

O arquivo `apps/web/vercel.json` desabilita deployments diretos por Git da `dev`. Ao integrar
esta branch, o CI aprovado da `dev` aciona diretamente a release. Configurar os acessos antes
do merge e conferir os demais projetos do monorepo que usam `apps/web`. `.vercelignore` exclui
envs, credenciais locais, dumps e estados Terraform.

### Configuração e primeira publicação

1. Executar o [prompt de GitHub/Vercel](staging-console-setup.md) e configurar os secrets e
   variables da tabela abaixo. Usar a mesma URL PostgreSQL e a mesma chave de contratos da
   aplicação; não substituir a chave que protege os dados existentes.
2. Conferir CI verde nesta branch e o alcance da configuração da Vercel. O environment deve
   permitir a `dev` sem aprovação humana a cada execução. Preparar os acessos antes do merge.
3. Integrar na `dev`: o CI completo precede a primeira publicação. Nas seguintes, `plan`
   decide entre reaproveitar a aprovação do PR ou executar os testes completos. A publicação
   depende de `validation` aprovado. Não há flags de ativação ou de snapshot para cadastrar.
4. Conferir o resumo do Actions, o SHA do domínio e o login. Os próximos pushes/merges na `dev`
   repetem a sequência automaticamente. Se algum acesso estiver incorreto, corrigir a
   configuração e reexecutar o CI do commit atual. A recuperação manual opcional requer a
   definição do workflow também na branch padrão; o fluxo automático não requer.

| Configuração no environment staging  | Tipo / finalidade                                                              |
| ------------------------------------ | ------------------------------------------------------------------------------ |
| `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | Variables com os IDs confirmados do projeto/time                               |
| `VERCEL_TOKEN`                       | Secret com acesso ao projeto Vercel correto                                    |
| `STAGING_DATABASE_URL`               | Secret para o RDS declarado em `infra/deploy/staging.json`                     |
| `CONTRACTS_DATA_ENCRYPTION_KEY`      | Secret existente, idêntico ao da aplicação                                     |
| `VERCEL_AUTOMATION_BYPASS_SECRET`    | Override opcional; o pipeline resolve o acesso de automação pela API da Vercel |

O pipeline cria/reconcilia somente a fixture reservada `staging-ci-smoke-tenant` /
`staging-ci-smoke-user`, com papel AGENT e senha aleatória de 256 bits gerada em memória a
cada execução, sem secrets adicionais no GitHub. Colisões com outras contas impedem a publicação.
O teste faz CSRF → callback Credentials do NextAuth → sessão autenticada, verifica o ID do
usuário no RDS esperado e revoga o refresh token gerado. Não executa o seed completo nem reset.
Se o projeto tiver proteção, reutiliza um bypass de automação existente ou o cria pela API
com o token autorizado, antes de preparar o candidato. A proteção do projeto permanece ativa;
o valor fica em memória, sem ser escrito nos logs.

### Localização dos imóveis em staging

O candidato de staging recebe explicitamente `GEOCODING_SEARCH_URL` e
`GEOCODING_USER_AGENT` no build e na execução. Os valores de teste estão em
`infra/deploy/staging.json`; variables de mesmo nome no environment `staging` do GitHub
permitem trocar o endpoint sem alterar o código. Essa configuração não ativa serviços em produção.

Usamos o Nominatim público somente para os testes autorizados: identificação, cache e
no máximo uma consulta por segundo para toda a aplicação, coordenada no PostgreSQL.
Não há autocomplete nem varredura do catálogo. Veja a
[política do Nominatim](https://operations.osmfoundation.org/policies/nominatim/).
Ao salvar um endereço, o backend tenta obter as coordenadas. As buscas e os detalhes
também recuperam as coordenadas de anúncios existentes, processando até dois dos
resultados atuais por resposta e persistindo apenas se o endereço continuar igual.
Endereços não encontrados aguardam 15 minutos antes de nova tentativa. O cliente
consulta novamente enquanto houver outros resultados elegíveis na página.
O CEP preenche o endereço; não fornece a posição do imóvel. Sem cobertura da rua no
Nominatim, o anúncio permanece na lista e o mapa informa a ausência, sem inventar um ponto.
Os pontos obtidos pela rua são aproximados quando o número não está mapeado.

### Novas migrations e falhas

O coordenador abre conexões PostgreSQL separadas para conferir o histórico e preparar
a conta reservada de smoke. Cada conexão é encerrada ao terminar sua etapa; nenhuma
fica ociosa durante o build da Vercel, os comandos Prisma ou a promoção. Há timeout
de conexão de 15 segundos, limite de consulta de 30 segundos no cliente e no servidor,
keepalive e tratamento explícito do evento de desconexão do `pg`. Não há repetição
automática de transações ou migrations após falhas de rede.

Os comandos também têm limites: 20 minutos para criar o candidato, 5 minutos para
migrations e 2 minutos para comparar o schema ou promover. Se o processo não encerrar
após `SIGTERM`, recebe `SIGKILL` após 5 segundos. Qualquer falha antes da promoção mantém
o domínio no deploy anterior. Os logs indicam a etapa, sem imprimir credenciais ou
diagnósticos brutos dos provedores.

Cada migration pendente deve declarar sua compatibilidade em `infra/deploy/staging.json`:

```json
{
  "compatibleMigrations": {
    "20261105090000_add_optional_field": "Adds a nullable field; existing readers and writers remain compatible."
  }
}
```

Preservar os demais campos do arquivo. A declaração é feita no mesmo PR, sem aprovação manual
na execução. Revisar leitores/escritores anteriores e usar expansão/contração em entregas
separadas. A checagem bloqueia SQL com DROP, TRUNCATE, RENAME, DELETE ou ALTER COLUMN; é uma
barreira conservadora, não um parser ou prova de compatibilidade. Exceção: `DROP INDEX` é aceito
quando a mesma migration o substitui por um índice único parcial (`CREATE UNIQUE INDEX ... WHERE`),
pois a restrição fica mais fraca e nenhuma linha existente pode violá-la; cada `DROP INDEX` precisa
de um índice parcial correspondente. DDL incompatível permanece
bloqueado até existir um caminho de manutenção/drenagem efetivamente implementado e testado.

O ledger é conferido por checksum e migrations falhas/desconhecidas são recusadas. Depois da
aplicação, `migrate diff --exit-code` deve ficar vazio. Falha de build, migration ou
login do candidato impede a promoção. Falha após promover marca a release como falha; não
reseta dados nem reverte o schema automaticamente. Reexecutar o CI para retomar após corrigir
a causa. O teste de sessão anônima 200 não substitui o login real.

O usuário confirmou que os dados atuais de staging são fictícios e descartáveis e dispensou
as flags propostas. O pipeline não cria snapshots extras por publicação e não depende de
credenciais IAM ou configuração OIDC. A política de backups existente do RDS permanece
independente. Os registros históricos da recuperação e os procedimentos de produção abaixo
preservam as evidências e requisitos daqueles contextos.

### Verificação desta implementação

- 25 testes de sequência, falhas, alvo e autenticação com respostas simuladas.
- Ensaio em database temporário local com as 53 migrations reais: checksums conferidos;
  criação/repetição da fixture e conflitos com outras contas/tenants testados.
- 31 testes do proxy, incluindo o SHA da release; tipos e lint dos arquivos alterados.
- `actionlint` nos três workflows e `terraform validate` aprovados, sem apply.
- CLI oficial conferida para os argumentos deploy/promote. Publicação e autenticação reais
  aprovadas na execução `40897148130`; a entrega posterior do PR #166 aguarda corrigir o CI.

## Recuperação do staging em 28/10/2026

O commit `e76d31099fb2d89849d004cf6dc3430615c54c4c` chegou à `dev` com
[CI aprovado](https://github.com/done-Think/ketris/actions/runs/40722453727) e
[deploy da aplicação na Vercel](https://vercel.com/maaxsiqs-projects/ketris-web-x9bk/BzYMvTTnzvQL9USaGjwWP4sRoF59).
O RDS `ketris-staging` ainda tinha 49 migrations e tabelas em português. A aplicação nova
consultava `public.users`, causando a indisponibilidade da sessão. O build da Vercel não
executa migrations; o CI usa outro banco, efêmero.

Antes da alteração, o usuário confirmou o snapshot manual
`ketris-staging-pre-english-20261028` como **Available** no RDS. Uma cópia lógica recente do
staging foi restaurada em banco descartável no Docker e recebeu as quatro migrations pendentes.
O ensaio preservou as contagens das 44 tabelas (745 linhas) e os hashes das 17 colunas de
JSON/arrays inventariadas; a repetição do deploy não aplicou novas alterações. A execução das
migrations na cópia levou 1,642 s; isso não mede contenção sob carga no RDS. A restauração lógica
foi testada; a restauração do snapshot físico do RDS não foi executada.

Depois do ensaio, `prisma migrate deploy` aplicou no RDS, sem seed ou reset:

1. `20261101000000_rename_schema_to_english`
2. `20261102090000_tenant_scoped_children_and_required_metadata`
3. `20261103090000_incremental_mutation_authorship`
4. `20261104090000_remaining_aggregate_mutation_authorship`

O banco passou a registrar **53 migrations concluídas**, sem pendentes ou falhas, e
`prisma migrate diff` não detectou diferença para o schema da aplicação. As contagens antes e
depois permaneceram em **21 usuários, 25 imóveis e 12 tenants**. Em
`https://ketris-web-x9bk.vercel.app`, sessão anônima, estatísticas e listagem de imóveis
responderam **200**; a listagem informou 18 imóveis públicos. O usuário confirmou que o login
funcionou no navegador após a recuperação. Esses testes não encerram o aceite funcional completo.

A recuperação foi executada pelo Prisma local contra o RDS confirmado, com TLS e senha
mantida em arquivo local ignorado, pois a definição manual do workflow ainda não estava na
branch padrão `main`. Não houve execução do workflow de staging nem nova promoção na Vercel:
a aplicação compatível já estava publicada. O incidente comprova a necessidade de coordenar
essas etapas antes da próxima mudança incompatível.

O dump e os inventários privados do ensaio ficaram em
`/private/tmp/ketris-staging-rehearsal-52FM1J/`, fora do Git. São artefatos temporários locais;
o snapshot identificado acima é o ponto de recuperação registrado na AWS.

## Antes da janela

1. CI verde para o SHA exato, incluindo tipos OpenAPI, testes, build e navegador.
2. Ensaio em cópia autorizada do banco de staging: inventário de mídia, históricos mistos,
   chave de CPFs preservada, duração e locks medidos. O ensaio local não substitui esse passo.
3. Snapshot com restauração verificada e referência registrada; aplicação anterior e nova
   disponíveis como artefatos imutáveis. Confirmar quem promove/reverte o hosting.
4. Credenciais válidas no ambiente da aplicação, conexão PostgreSQL, bucket privado e CORS das
   origens exatas. Validar autorização → PUT com checksum → confirmação → leitura assinada.
5. SES com remetente/domínio verificado, permissões e restrições do sandbox conhecidas;
   validar cadastro, recuperação, convite e troca de e-mail com destinatários autorizados.

O botão **Run workflow** requer `workflow_dispatch` na branch padrão do repositório.
Conferir essa disponibilidade antes da janela: a definição manual somente na `dev` não
habilita o botão se a `main` ainda contém a definição antiga acionada por push.

## Durante a janela

1. Ativar manutenção no ingresso/hosting, interromper novas escritas e drenar todas as instâncias
   antigas e workers. Confirmar isso antes de executar o workflow.
2. Para DDL incompatível, preparar um procedimento específico com CI, snapshot e artefato
   compatível. O fluxo automático atual bloqueia essas migrations; não declará-las compatíveis
   para contornar o bloqueio. Seed completo e reset continuam fora da publicação automática.
3. Promover o artefato compatível no hosting, conferir cadeia de migrations e saúde do banco,
   login e permissões; conferir perfis, CRM, contrato, financeiro, agenda e uploads.
4. Testar chamada antiga (409), contrato v2 e recarregamento de uma aba antiga. Liberar tráfego
   somente depois dos smokes e monitorar erros, latência de banco e dos contadores compartilhados.

A release automática de mudanças compatíveis inclui a promoção e os testes de autenticação.
O caminho de manutenção/drenagem para DDL incompatível ainda precisa ser implementado e
exercitado; o procedimento acima permanece referência para essa etapa.

## Recuperação

Falha transacional: conferir catálogo e `_prisma_migrations`, reconciliar a execução falha e repetir
somente após corrigir a causa. Migration concluída: preferir correção compatível ou restauração
coordenada do snapshot e da aplicação. O `english-rename/down.sql` inverte apenas o renome congelado;
não é rollback das migrations de modelagem posteriores. Não apagar histórico do Prisma e não
executar esse down sobre o schema posterior sem compensações específicas e ensaiadas.

## Dependências externas em aberto

Assinatura eletrônica exige provedor, fluxo e sandbox; boleto exige gateway/convênio. Os registros
manuais atuais não passam a representar integrações oficiais. Termos/privacidade precisam de URLs
e versões aprovadas. Juros, multa, carência, renovação e aditivos precisam das regras do time
responsável. O código não presume aprovação dessas condições nem fabrica comprovantes.

O acesso PostgreSQL ao RDS e a compatibilidade do schema foram comprovados na recuperação
acima. A AWS CLI local continua sem credenciais; CORS, uploads S3 e fluxos SES publicados não
foram revalidados. Produção não foi alterada.

S3 e SES usam a cadeia padrão do SDK instalado: variáveis de credenciais temporárias
(incluindo `AWS_SESSION_TOKEN`), profile local ou role do workload. Para testar com um profile,
renovar sua sessão e iniciar o processo com `AWS_PROFILE` definido; uma sessão expirada continua
sendo erro de acesso. Sem credenciais/profile em desenvolvimento, uploads conservam o storage
local. Não é necessário criar chaves permanentes para executar esses testes locais.

## Verificação anterior, somente de leitura em 28/10/2026

A URL de staging registrada no Terraform, `https://ketris-web-x9bk.vercel.app`, respondeu 200 em
`/pt` e `/api/marketplace/stats`. Esses retornos não anunciaram o cabeçalho de contrato v2.
`/api/docs/openapi.json` respondeu 200 e informou API `0.1.0`, com os campos antigos em português
nas propriedades. A entrega do renome gerou OpenAPI `2.0.0`. Isso confirmou que aquela aplicação
não está promovida ali; não comprova o schema atual do RDS. Não houve escrita nem implantação
nessa verificação. A AWS continuou recusando STS com sessão expirada. Este é o registro anterior
ao merge e à recuperação descritos acima; não representa o estado atual do staging.
