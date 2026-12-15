# Instagram: conexão pessoal por tenant e publicação de imóveis

Requisitos conferidos na documentação oficial em 23/10/2026. Fluxo escolhido:
Instagram API **with Instagram Login**, não Facebook Login nem Instagram Basic Display.

## Escopo e arquitetura

- A conexão é pessoal: uma conta profissional por usuário dentro do tenant. A mesma
  conta Instagram não pode ficar conectada a dois usuários/tenants simultaneamente.
- Perfis de negócio: ADMIN anuncia qualquer imóvel do tenant; AGENT anuncia apenas
  imóveis em que é o representante; OWNER anuncia apenas seus próprios imóveis.
- Correspondência técnica atual, sem renomeação global: ADMIN de negócio é o papel
  persistido OWNER; proprietário/OWNER de negócio é PROPERTY_OWNER; corretor é AGENT.
  As permissões reutilizam as políticas de auth, sem aceitar ADMIN como alias de token.
- O vínculo do corretor usa Imovel.responsavelId e o do dono usa proprietarioId. A origem
  da representação pode ser a imobiliária ou o proprietário; solicitar/aceitar/alterar
  essa representação é um fluxo separado. Não há novos vínculos automáticos.
- A conexão fica em Meu Perfil e também no detalhe do imóvel. Cada usuário publica
  somente na própria conta, com revisão de fotos, ordem e legenda.
- `src/server/instagram`: casos de uso dependem de ports; Prisma, Meta, criptografia e
  preparação das imagens ficam em infrastructure; `container.ts` monta as dependências.
- Tipos ficam em `types`. O cliente fica em `src/modules/instagram`: conexão, editor,
  painel do imóvel, revisão do cadastro, hooks e serviço. Regras de recorte e telemetria que o
  servidor também usa ficam em `src/shared/contracts/instagram`.
- Nenhum módulo do frontend importa `modules/instagram`. A camada `src/app` faz a composição:
  `dashboard/profile/page.tsx` passa a conexão em `slots.integrations` de `auth`;
  `PropertyDetailComposition` passa `renderInstagramPanel`. `CreatePropertyComposition` e
  `EditPropertyComposition` passam `renderInstagramReview` e `queueInstagramPublication` para
  `properties`. Sem essas props, o
  imóvel funciona sem Instagram. A interface usa MUI, tokens, React Hook Form e next-intl.
- Na última etapa do cadastro, a opção de marketplace agora chama a publicação do imóvel
  após sua criação. A opção de Instagram abre a revisão de seleção, ordem e legenda.
- `useCreateAndPublishProperty` cria o imóvel uma vez. Se a publicação no site falhar, a tela
  abre o detalhe do imóvel, onde o usuário corrige os dados e publica. Se o Instagram recusar o
  envio (4xx, como conta para reconectar), a tela também abre o detalhe. Se o envio falhar por
  rede, limite (429) ou erro do servidor (5xx), o formulário fica aberto e travado na última
  etapa, com "Continuar publicação" e "Abrir imóvel". O próximo envio repete só o Instagram,
  com o mesmo imóvel e o mesmo `requestId`. Se o servidor responder que esse pedido já terminou
  em `FAILED` ou `CANCELLED`, o próximo envio usa um novo `requestId`. O `requestId` só é
  gerado quando há envio ao Instagram.
- Na edição, a revisão do Instagram fica na etapa Publicação. Ela só fica disponível quando o
  imóvel já está publicado no site, porque a edição não muda o status de publicação. Num
  rascunho, o aviso pede para publicar o imóvel pelo detalhe. Num imóvel publicado sem conta
  conectada, o aviso pede para conectar a conta no Meu Perfil (`websiteRequirement: 'published'`).
  Ao salvar, `EditPropertyForm` atualiza o imóvel e depois envia o post pela fila
  (`useQueuePropertyInstagram`). Uma recusa 4xx abre o detalhe do imóvel. Uma falha de rede, 429
  ou 5xx mantém o formulário aberto, e o próximo envio repete o mesmo `requestId`. Se a legenda,
  as fotos ou o enquadramento mudarem antes do próximo envio, ele usa um novo `requestId`, porque
  o servidor devolve o job existente para um `requestId` repetido. Se o pedido já terminou em
  `FAILED` ou `CANCELLED`, o próximo envio também usa um novo `requestId`.
- O detalhe do imóvel permite acompanhar o resultado e revisar um novo envio quando
  ainda não existe publicação ou quando uma tentativa falhou antes da confirmação.
- A publicação no site é independente. Falha de OAuth, banco da integração ou Meta não
  desfaz nem despublica um imóvel que já foi publicado no site.
- Primeiro escopo: fotos, uma imagem ou carrossel, sem Reels, vídeos, Stories ou anúncios.

## Requisitos atuais da Meta

- Conta Instagram profissional Business ou Creator; Instagram Login não exige uma Página
  do Facebook vinculada. A conta adicionada para teste deve ser pública.
- Escopos: `instagram_business_basic` e `instagram_business_content_publish`.
  Não solicitar permissões de mensagens, comentários, insights ou Facebook Pages para
  este fluxo. Não usar os antigos escopos `business_basic`/`business_content_publish`.
- Código OAuth de uso único trocado exclusivamente no backend. Token longo tem validade
  aproximada de 60 dias, conforme `expires_in`; pode ser renovado depois de 24 horas,
  enquanto ainda válido. Expirado ou revogado, exige nova autorização.
- Host de publicação: `graph.instagram.com`. Criar os contêineres em `/{id}/media`,
  verificar `status_code`, confirmar em `/{id}/media_publish` e guardar o ID retornado.
- Imagens JPEG, até 8 MB, proporção entre 4:5 e 1,91:1. A referência atual permite até
  20 itens no carrossel. Legenda limitada a 2.200 caracteres nesta implementação.
- A Meta precisa baixar as imagens sem login no Ketris. O backend lê somente fotos do
  imóvel autorizado no S3 e prepara cópias sRGB JPEG com largura de 1080 pixels e altura
  proporcional, com o recorte escolhido pelo usuário para cada foto, sem adicionar margens.
  A primeira foto selecionada define o formato de toda a publicação, limitado a 4:5–1,91:1.
  O formato é ajustado à resolução de saída para manter o JPEG nos limites da API.
  Trocar a primeira foto recalcula as prévias e mantém posição e zoom individuais.
  O botão Editar enquadramento ativa uma moldura na própria foto: arrastar o centro
  move a seleção e os cantos alteram seu tamanho, com suporte a toque e teclado.
  Os originais não são
  modificados. Links assinados duram 48 horas.
- O payload inclui `imageCrops`, uma lista de `{ url, x, y, zoom, aspectRatio? }`. A URL mantém a
  associação ao reordenar fotos. `x` e `y` variam de 0 a 1 e representam a posição
  no intervalo disponível de movimento. `zoom` varia de 1 a 3. A orientação EXIF é
  aplicada antes do recorte. Prévia e backend usam a mesma geometria e arredondamento
  em pixels. Fotos sem ajuste manual usam o centro e zoom 1 na proporção do conjunto.
  Quando há `aspectRatio`, todas as fotos selecionadas devem ter um recorte com a mesma
  proporção. O servidor rejeita conjuntos incompletos ou com proporções diferentes.
  Registros antigos sem `aspectRatio` continuam quadrados. A proporção fica no JSON
  existente, sem uma nova coluna ou migration adicional.
- `InstagramPublication.imageCrops` guarda o ajuste para o worker e suas tentativas.
  A migration `20261201120000_instagram_photo_crops` adiciona apenas essa coluna JSONB,
  com padrão `[]`. Aplicá-la exige autorização separada e deve anteceder o deploy do
  código que lê a coluna. A demo local funciona sem essa aplicação.
- O recorte se aplica às novas cópias preparadas. Fotos já preparadas para trabalhos
  em andamento e posts já publicados não são alterados automaticamente. Margens que
  já fazem parte da foto original não são detectadas nem removidas especificamente.
- Os documentos atuais têm números diferentes para alguns limites gerais/carrosséis.
  Por isso o código consulta `content_publishing_limit` e não fixa uma cota diária.

Fontes oficiais:

- [Criação do aplicativo](https://developers.facebook.com/documentation/instagram-platform/create-an-instagram-app)
- [Instagram Login](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/)
- [Login empresarial e tokens](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/business-login/)
- [Publicação de conteúdo](https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/content-publishing/)
- [Referência de mídia](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media/)
- [App Review](https://developers.facebook.com/docs/instagram-platform/app-review/)
- [Versões Graph API](https://developers.facebook.com/docs/graph-api/changelog/)

## Configurar o aplicativo no Meta for Developers

1. Acesse `https://developers.facebook.com/apps/` com a conta responsável da equipe e
   crie um aplicativo. No assistente descrito pela Meta: **Outro → Empresa/Business**;
   preencha o nome e e-mail de contato e associe o portfólio empresarial quando solicitado.
   Se o painel mostrar outro assistente, selecione o caso de uso que disponibiliza
   Instagram e confirme que o produto permite **API setup with Instagram Login**.
2. Adicione o produto **Instagram**. Abra **Instagram → Configuração da API com login do
   Instagram**. Não configure este código com credenciais de Facebook Login.
3. Solicite apenas as duas permissões acima. Remova as permissões recomendadas de
   mensagens/comentários/insights que o assistente eventualmente selecionar.
4. Em **Adicionar conta**, adicione `@monkeystecnologia`, confirme que é profissional
   e pública e conclua o login/convite indicado pelo painel. Para desenvolvimento,
   adicione a equipe às funções/testadores apropriados e aceite os convites pendentes.
   A senha dessa conta nunca é digitada no Ketris.
5. Em **Configurar login da empresa no Instagram → Configurações de login da empresa**,
   copie o **Instagram App ID** e o **Instagram App Secret** para o ambiente do backend.
   Esses dados podem diferir do ID/secret geral exibido em outra seção do aplicativo.
6. Cadastre exatamente estes endereços:

   | Configuração                     | URL inicial                                                       |
   | -------------------------------- | ----------------------------------------------------------------- |
   | URI de redirecionamento OAuth    | `https://ketris-web-x9bk.vercel.app/api/instagram/oauth/callback` |
   | Retorno de desautorização        | `https://ketris-web-x9bk.vercel.app/api/instagram/deauthorize`    |
   | Solicitação de exclusão de dados | `https://ketris-web-x9bk.vercel.app/api/instagram/data-deletion`  |

7. Em configurações básicas, informe domínio `ketris-web-x9bk.vercel.app`, e-mail de
   contato e URL pública da política de privacidade aprovada pela empresa. Preencha as
   informações adicionais exigidas pelo painel. O projeto não cria texto jurídico nem
   inventa uma política de privacidade. A rota de exclusão retorna URL de acompanhamento
   e código de confirmação; as requisições precisam da assinatura válida da Meta.
8. Para publicar fotos com consulta de status, não é necessário assinar webhooks de
   mensagens/comentários. O retorno OAuth não é um webhook. Se esses produtos forem
   adicionados depois, terão configuração e permissões próprias.
9. Mantenha o aplicativo em **Development** no teste inicial. Use a conta adicionada e
   Standard Access. Não marque o app como pronto para atender clientes antes da análise.

## Variáveis de ambiente

Todas as variáveis `INSTAGRAM_*` e `CRON_SECRET` são do servidor, sem `NEXT_PUBLIC_`.
O arquivo `.env.example` não contém tokens ou segredos reais.

| Variável                         | Valor/finalidade                                                                   |
| -------------------------------- | ---------------------------------------------------------------------------------- |
| `INSTAGRAM_ENABLED`              | `false` por padrão; `true` somente depois da migration/configuração                |
| `INSTAGRAM_APP_ID`               | Instagram App ID do painel                                                         |
| `INSTAGRAM_APP_SECRET`           | Instagram App Secret, no cofre de segredos do ambiente                             |
| `INSTAGRAM_GRAPH_API_VERSION`    | `v26.0`, versão atual consultada; revisar a política de versões antes de atualizar |
| `INSTAGRAM_REDIRECT_URI`         | Callback OAuth exato da tabela anterior                                            |
| `INSTAGRAM_PUBLIC_MEDIA_ORIGIN`  | `https://ketris-web-x9bk.vercel.app`, sem caminho                                  |
| `INSTAGRAM_TOKEN_ENCRYPTION_KEY` | Chave aleatória independente de 32 bytes em base64                                 |
| `CRON_SECRET`                    | Segredo independente para autenticar o agendador                                   |

Gerar cada segredo localmente, sem enviar o resultado ao chat ou commitá-lo:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

Também são necessárias as variáveis existentes de banco, NextAuth e S3. `NEXTAUTH_URL`
e o endereço efetivo do site devem usar o domínio estável do teste. Abra o Ketris nesse
mesmo domínio antes de conectar; o cookie OAuth é restrito ao host e não funciona se o
fluxo começar em outro preview. O domínio e a rota de fotos não podem exigir a tela de
proteção de deploy da Vercel. Nunca desative proteção de outro ambiente por conta própria.

## Migration e processamento

- Migration única e aditiva: `20261124090000_instagram_integration`. Cria o enum de status,
  as conexões pessoais (chave tenantId + connectedBy), os estados OAuth de uso único e a
  fila/histórico de publicações, com unicidade e índices. As tabelas nascem vazias; não
  migra contas e não altera imóveis existentes. Sem DROP, passa na regra do release de
  staging e está declarada em `infra/deploy/staging.json`.
- `20261209202950_instagram_foreign_keys` e `20261209202952_validate_instagram_foreign_keys`
  ligam os registros do Instagram ao tenant, ao usuário e ao imóvel, sempre com o
  `tenantId` no par. Publicações apontam para `properties` e `users`, e conexões apontam
  para `users`, com `ON DELETE NO ACTION`. Estados OAuth apontam para `tenants` e
  `users`, com `ON DELETE CASCADE`. A primeira migration confere os órfãos, aborta se
  encontrar algum e adiciona as FKs como `NOT VALID`. A segunda valida as linhas
  existentes. Imóveis e usuários costumam ser inativados, não apagados. Apagar de forma
  física um imóvel ou usuário com publicações ou conexão do Instagram passa a ser
  recusado até a exclusão desses dados. A exclusão do tenant continua em cascata.
  Diagnóstico somente de leitura antes do deploy:

  ```sql
  SELECT count(*) AS orphan_publications FROM instagram_publications p
  WHERE NOT EXISTS (SELECT 1 FROM properties r WHERE r.id = p."propertyId" AND r."tenantId" = p."tenantId")
     OR NOT EXISTS (SELECT 1 FROM users u WHERE u.id = p."requestedBy" AND u."tenantId" = p."tenantId");
  SELECT count(*) AS orphan_connections FROM instagram_connections c
  WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.id = c."connectedBy" AND u."tenantId" = c."tenantId");
  SELECT count(*) AS orphan_states FROM instagram_oauth_states s
  WHERE NOT EXISTS (SELECT 1 FROM users u WHERE u.id = s."actorId" AND u."tenantId" = s."tenantId");
  ```

- `20261209220000_instagram_deletion_requests` cria a tabela `instagram_deletion_requests`,
  que nasce vazia. Cada linha é um pedido de exclusão da Meta: o código de confirmação
  (UUID aleatório, chave primária), o `oauthUserId`, as chaves gravadas e os prefixos
  capturados no bloqueio, o status `PENDING`/`COMPLETED`, `sweepAfter`, tentativas, último
  erro, lease e datas. A tabela não tem FK nem `tenantId`: o pedido pertence ao usuário da
  Meta e precisa sobreviver à exclusão do tenant para terminar a limpeza do S3. Na
  conclusão, o `oauthUserId`, as chaves e os prefixos são apagados. A linha que sobra só
  tem o código, o status e as datas, e a cron a apaga 90 dias depois de `completedAt`.
- O release de staging (`scripts/staging-release.mjs`) aplica a migration com
  `prisma migrate deploy` antes de promover o deploy.
- Histórico e nova tentativa são restritos ao solicitante e exigem vínculo atual com
  o imóvel. Mesmo o gestor não usa a credencial nem consulta o histórico de outro usuário.
- Pedidos repetidos para o mesmo imóvel e conta não criam outro post. Outra conta pode
  anunciar o mesmo imóvel. Se uma conta antes usada por outra pessoa for reconectada,
  o histórico anterior não é exposto nem a publicação antiga duplicada automaticamente.

- `prisma generate` apenas gera o cliente. **Não aplica a migration.** A aplicação no
  banco local ou em outros ambientes exige autorização separada.
- A primeira tentativa usa `after()` do Next.js após gravar a fila. Enquanto a Meta
  responde `IN_PROGRESS`, ela consulta o container a cada 5 s por até 60 s
  (`instagramRequestMediaWaitMs`) e publica na mesma chamada. No caso normal, o post sai
  sem depender do agendador. A fila persistente permite retomar interrupções.
- `apps/web/vercel.json` agenda um Vercel Cron diário (`0 9 * * *`, 06:00 em Brasília)
  para `GET /api/cron/instagram`. O plano Hobby aceita só cron diário. A rota tem
  `maxDuration = 120`. Ela primeiro faz a varredura final dos pedidos de exclusão
  vencidos, com 30 s de orçamento e no máximo 20 pedidos. Depois processa os pedidos de
  publicação vencidos por até 45 s, renova tokens que vencem em até 7 dias até 65 s
  contados do início da manutenção e limpa estados OAuth vencidos. Tokens expirados não
  são renovados. A resposta inclui `deletionsCompleted` e `deletionFailures`, e responde
  500 quando uma renovação ou uma varredura de exclusão falha.
- A renovação tenta até 10 conexões por execução e grava `refreshAttemptedAt` antes de
  cada tentativa. A fila começa pelas conexões nunca tentadas ou tentadas há mais tempo.
  Uma conexão que falha sempre não toma a vez das outras.
- Política de falha do processamento e da renovação
  (`shouldReportInstagramFailure` em `server/instagram/domain/errors.ts`):
  - **Ação do usuário**: `InstagramError` com status abaixo de 500 ou reconexão exigida
    (`INSTAGRAM_RECONNECT_REQUIRED`, `INSTAGRAM_TOKEN_UNAVAILABLE`). O job fica `FAILED`
    (botão "Tentar de novo") ou `BLOCKED` (reconectar ou conferir no Instagram). Não vai
    ao Sentry.
  - **Recuperação automática**: no processamento, o job vai para `VERIFYING` e o cron
    confere de novo. Na renovação, o erro da Meta é temporário (`is_transient`) e o
    próximo cron tenta de novo. Não vai ao Sentry.
  - **Todo o resto vai ao Sentry**: erro que não é `InstagramError` e falha de
    infraestrutura ou da Meta que deixa o job `FAILED` sem nova tentativa automática.
    `FAILED` e `BLOCKED` não são retomados pelo cron.
  - **Conferência esgotada**: quando o cron desiste de conferir um envio incerto, o job
    passa de `VERIFYING` para `BLOCKED` e vai ao Sentry uma vez
    (`publication_verification`, código `INSTAGRAM_CHECK_FAILED`). O motivo fica em
    `details.reason`: `container_status` (Meta respondeu `ERROR`, `EXPIRED` ou sem
    status), `max_attempts` (6 tentativas) ou `timeout` (24 h).
- Depois de uma resposta 500, a Vercel não repete a chamada. A fila usa lease e
  `nextAttemptAt`, então uma entrega duplicada não refaz trabalho já tratado.
- Defina `CRON_SECRET` nas variáveis de ambiente da Vercel. A Vercel envia
  `Authorization: Bearer <CRON_SECRET>` sozinha. Sem a variável, a rota responde 401.
  Com `INSTAGRAM_ENABLED=false`, a rota ainda faz a varredura dos pedidos de exclusão,
  que usa só o banco e o S3, e não processa publicações nem tokens.
- Um pedido que não terminar na primeira tentativa espera o cron do dia seguinte, ou o
  botão "Tentar de novo" no detalhe do imóvel. No plano Pro, o cron pode rodar a cada
  minuto (`* * * * *`).
- As cópias preparadas ficam em `instagram/<tenantId>/<jobId>/<runId>/<índice>.jpg`, fora
  do prefixo `properties/` das fotos originais. Uma limpeza de `properties/` não alcança
  essas cópias. O caminho vem de um único helper, `domain/prepared-media-key.ts`. O
  `runId` é um UUID novo em cada preparação. Assim, duas execuções do mesmo job nunca
  gravam nem apagam os arquivos uma da outra. Cópias
  gravadas antes desta mudança continuam em `properties/<tenantId>/instagram/<jobId>/`.
  Elas não são movidas: a chave fica gravada em `preparedKeys`, e a exclusão a usa.
  A chave da foto original vem de `propertyMediaKeyFromUrl`, exposta por
  `server/properties/public/property-media-key.ts`.
- O bucket de uploads tem versionamento. Apagar uma cópia exige apagar cada versão e cada
  delete marker com o `VersionId`; um DELETE simples só esconde os bytes. A policy
  `infra/terraform/iam.tf` dá `ListBucketVersions` com condição de prefixo e
  `DeleteObject`/`DeleteObjectVersion` somente em `instagram/*` e
  `properties/*/instagram/*`. As fotos originais dos imóveis continuam sem permissão de
  exclusão. Aplique o Terraform antes do deploy desta versão. Sem a policy nova, a
  limpeza recebe AccessDenied: o pedido de exclusão fica `pending`, a falha vai para o
  Sentry e a cron tenta de novo, mas o pedido não termina até a policy existir.
- Toda chamada ao S3 deste adapter (`GetObject` com a leitura do corpo, `PutObject`,
  cada página de `ListObjectVersions` e cada lote de `DeleteObjects`) recebe um
  `abortSignal` com o menor prazo entre 30 s e o orçamento restante da etapa. O sinal
  cancela a requisição e os retries do SDK, e fecha a conexão. Um timeout só de conexão ou
  de socket não teria esse efeito. O teste `s3-instagram-media-transport.test.ts` prova
  isso com o SDK real e um servidor HTTP local que trava ou falha.
- O backend também precisa de S3 GetObject/PutObject e ListBucket. Não
  usa upload direto do navegador para a Meta. Storage local/URLs externas não são
  convertidos por este adapter; fotos antigas precisam ser reenviadas pelo cadastro.
- Recomenda-se configurar expiração das cópias derivadas no storage, preservando os
  originais, para remover também arquivos órfãos de execuções interrompidas. Essa regra
  de infraestrutura não foi ativada automaticamente.

## Segurança e prevenção de duplicidade

- O detalhe do imóvel verifica as publicações da conta conectada ao abrir a tela e a
  cada minuto enquanto ela estiver aberta. "Atualizar status" usa a mesma consulta.
  O GET retorna o estado persistido; a checagem ocorre em `after()`, após a resposta,
  sem aguardar a Meta nem gravar o resultado durante a leitura. O resultado atualizado
  aparece em uma consulta seguinte.
  A consulta de rotina respeita um intervalo mínimo de 60 segundos no banco, com lease
  por publicação para evitar consultas simultâneas entre processos. Não usa webhook
  de exclusão nem executa sincronização contínua enquanto a tela estiver fechada.
- O resultado histórico `PUBLISHED` permanece registrado. `lastErrorCode` informa
  indisponibilidade, consulta em andamento, falha de verificação ou necessidade de
  reconexão. `nextAttemptAt` controla a próxima consulta dos registros publicados;
  esses registros não entram na fila de processamento. Não há alteração de schema.
- A consulta usa o `mediaId` publicado e solicita `id,permalink`. Um erro 100/subcode 33
  sem indicação transitória só vira indisponibilidade depois de validar a identidade
  da conta em `me?fields=user_id`, que exige `instagram_business_basic`. O host
  `graph.instagram.com` não oferece `me/permissions`. Outros erros, falta de ID ou
  credencial inválida impedem confirmar a disponibilidade e não liberam reenvio.
  Outros formatos de erro da Meta exigem nova análise; não são tratados como exclusão.
- A tela retira "Ver publicação" somente quando a mídia é confirmada como indisponível.
  Falhas temporárias e pedidos de reconexão preservam o link conhecido.
  Uma publicação indisponível pode estar excluída ou arquivada. O Ketris não afirma
  qual ação ocorreu e solicita conferência da conta antes de um novo envio.
- "Publicar novamente" exige revisar fotos e legenda. Antes de reenfileirar, o servidor
  consulta a mídia outra vez, mesmo dentro do intervalo de rotina. Se ela estiver
  acessível ou a consulta falhar, bloqueia o reenvio. A gravação condicional exige o
  mesmo `mediaId` indisponível e permite apenas um reinício concorrente do registro.
  O reinício limpa IDs e link e reinicia `createdAt` para o limite de 24 horas da nova
  tentativa. As referências às cópias anteriores permanecem até o worker obter seu
  lease e removê-las do S3, antes de preparar novas cópias. Uma falha de exclusão mantém
  as referências para nova tentativa e para exclusão de dados. Os arquivos originais
  do imóvel permanecem preservados. O registro passa a acompanhar a nova tentativa.
  Publicações restauradas após a última consulta ainda podem exigir conferência manual.

- AES-256-GCM v3 com IV aleatório e tenant, usuário e conta como dado autenticado.
  A mesma cifra não pode ser aberta para outra identidade ou destino. A chave
  `INSTAGRAM_TOKEN_ENCRYPTION_KEY` não é usada direto: o HKDF-SHA256 deriva uma subchave
  por finalidade, `instagram:token-encryption` para os tokens e
  `instagram:media-signature` para os links de mídia. Tokens `v2`, cifrados antes com a
  chave crua, continuam legíveis. A renovação do cron grava cada token de novo em `v3`.
  Links de mídia assinados antes do deploy deixam de valer; um novo envio gera links
  novos. A chave deve ser preservada e ter backup seguro; trocá-la sem migração exige
  reconectar as contas. Token e secret não fazem parte de DTOs públicos.
- Rollback com tokens `v3`: uma versão do app anterior a esta lê só `v2`. Depois do
  deploy, cada conexão nova e cada renovação do cron grava o token em `v3`. Se o deploy
  voltar para uma versão anterior, essas conexões falham com
  `INSTAGRAM_TOKEN_UNAVAILABLE`, e a pessoa precisa conectar o Instagram de novo. As
  conexões que ainda estão em `v2` continuam a funcionar. Para medir o impacto antes do
  rollback, conte as conexões por versão:

  ```sql
  SELECT split_part("encryptedToken", '.', 1) AS version, count(*)
  FROM instagram_connections GROUP BY 1;
  ```

  Não existe conversão de volta para `v2`, porque ela exigiria gravar tokens com a chave
  crua outra vez. Prefira corrigir para a frente. Se o rollback for necessário, avise as
  pessoas com conexão `v3` para reconectar.

- OAuth usa estado aleatório de 10 minutos, hash no banco, cookie HttpOnly/Secure/Lax,
  vínculo ao tenant/usuário e consumo atômico. O callback também exige a sessão do mesmo usuário, revalidada pelo token service.
- Chamadas de token não geram spans/breadcrumbs de saída para evitar registrar query
  strings sensíveis. Erros da Meta são traduzidos em códigos locais, sem propagar o
  corpo recebido, tokens ou URLs de troca de credenciais aos logs da aplicação.
- A chave única combina tenant, imóvel e conta Instagram. Repetir a solicitação não
  cria um segundo post. O conteúdo confirmado fica congelado enquanto estiver em envio.
- Envio e nova tentativa exigem `requestId` (UUID). O envio guarda o `requestId` do pedido
  que o colocou na fila. Um pedido com o mesmo `requestId` devolve o envio atual e não o
  coloca de novo na fila, mesmo depois de uma falha. Um `requestId` novo é uma nova operação.
- No cliente (`apps/web/src/modules/instagram`), enviar e tentar novamente usam mutations que
  ignoram um segundo clique enquanto o pedido está pendente. Cada revisão aberta gera um
  `requestId`; cada falha do envio gera um `requestId` para a nova tentativa. Repetir depois
  de um erro de rede reutiliza o mesmo valor. A lista de publicações consulta a
  cada 5 s com envio ativo e a cada 60 s com post publicado, e para quando a consulta falha.
- O worker utiliza lease atômico, confere a conta/revisão, usuário ativo, papel atual,
  aprovação do corretor, tenant ativo e vínculo com o imóvel, além de seu estado publicado.
  A autorização é conferida novamente imediatamente antes de media_publish. A troca
  da conta ou retirada do imóvel impede a continuidade de trabalhos antigos.
- Antes de `media_publish`, grava `PUBLISHING`. Timeout/crash após essa fase resulta em
  `VERIFYING`: consulta o contêiner e nunca repete automaticamente a confirmação. Se não
  puder confirmar o resultado, termina em `BLOCKED`, exigindo conferência humana.
- Falhas anteriores à confirmação podem ser tentadas novamente ou revistas pelo solicitante autorizado.
  Não existe garantia distribuída de exactly-once da Meta; a escolha conservadora é
  bloquear uma tentativa incerta em vez de arriscar duplicar uma publicação.
- Desconectar remove somente a credencial do usuário e cancela seus trabalhos ainda
  não confirmados. O histórico pessoal é preservado; trabalhos com confirmação incerta
  são bloqueados pelo worker quando a conexão não pode mais ser verificada. Não apaga posts
  que já estão no Instagram. Também é possível revogar o aplicativo pelo próprio Instagram.
- Desautorização e exclusão assinadas (`deauthorize` e `data-deletion`, as duas com
  `maxDuration = 120`) recusam o pedido antes de gravar qualquer dado: corpo que não é
  formulário responde 400 (`INSTAGRAM_INVALID_REQUEST`), assinatura inválida ou com
  `issued_at` a mais de 24 h do relógio do servidor responde 401
  (`INSTAGRAM_INVALID_SIGNATURE`) e integração desligada responde 503. Um pedido válido
  segue esta ordem:
  1. Bloqueio e pedido, numa só transação: pega o advisory lock do `oauthUserId`, apaga a
     conexão e os estados OAuth, marca como `CANCELLED` as publicações ainda não
     publicadas, limpa o lease de todas, captura as chaves gravadas e os prefixos
     `instagram/<tenantId>/<jobId>/` e `properties/<tenantId>/instagram/<jobId>/` de cada
     publicação e grava o pedido `PENDING`. O banco calcula
     `sweepAfter = clock_timestamp() + 10 min` no fim dessa transação. Se já existe um
     pedido pendente do mesmo usuário, ele é reusado: os prefixos são somados e o
     `sweepAfter` avança. Assim, `deauthorize` e `data-deletion` geram um pedido só.
  2. Limpeza imediata no S3, com 60 s de orçamento: todas as versões das chaves gravadas e
     tudo que estiver nas pastas capturadas, com nova listagem para conferir.
  3. Apaga as linhas operacionais do usuário. O pedido e os prefixos ficam.
  4. Varredura final pela cron, depois de `sweepAfter`: refaz o bloqueio, a limpeza do S3
     e a exclusão das linhas, porque cada etapa é idempotente. Depois, numa transação, o
     banco confere que não sobra conexão nem publicação do usuário e marca `COMPLETED`.
     Essa transação confere só o banco; ela não torna a conferência do S3 atômica. A
     garantia sobre o S3 vem de três pontos: o bloqueio persistido, o prazo de vida dos
     escritores e a varredura posterior com a nova listagem.

  A rota `data-deletion` responde com o código assim que o passo 1 grava o pedido. Se o
  passo 2 ou 3 falhar, a falha vai para o Sentry, a resposta continua 200 e a cron
  conclui o trabalho. Se o passo 1 falhar, a rota responde erro e a Meta repete.
  `GET /api/instagram/deletion-status?receipt=<código>` mostra só o código, `status`
  (`pending` ou `completed`), `requested_at` e `completed_at`. Um código desconhecido
  recebe 404. Os recibos assinados emitidos antes desta versão continuam válidos e
  respondem `completed`.

  Com a cron diária, o pedido fica elegível 10 min depois do bloqueio e termina na
  próxima execução da cron. Isso é uma previsão, não uma garantia de prazo: uma falha
  adia a conclusão para uma execução seguinte. Após uma falha, o pedido continua
  `PENDING`, soma uma tentativa, grava o código do erro e só volta a ser pego depois de
  5 min. Uma varredura que esgota o orçamento solta o lease sem contar falha. O lease da
  varredura dura 5 min, mais que a vida da função; um lease abandonado vence e outra
  execução pega o pedido.

  Bloqueio de trabalho novo: enquanto o pedido estiver `PENDING`, `saveConnection` (o
  callback OAuth que já consumiu o state antes do bloqueio), `enqueue`, `retry` e `claim`
  pegam o mesmo advisory lock (`instagram-deletion:<oauthUserId>`) e conferem o pedido na
  mesma transação da gravação. Gravar conexão, enfileirar e reenviar respondem
  `INSTAGRAM_DELETION_PENDING` (409); o `claim` não pega o job. Um trabalho que gravou
  antes do bloqueio é cancelado e listado pelo passo 1.

  Prazo da varredura final: um upload só existe dentro de uma das funções que rodam o
  worker (`cron/instagram`, `POST …/publications` e `…/retry`), todas com
  `maxDuration = 120`. Depois do bloqueio, nenhum upload novo começa, porque o worker
  confere o lease antes e depois de cada `PutObject`. Um upload que já tinha começado
  termina ou é abortado em até 30 s. Os 10 min cobrem esse limite com folga, além do
  tempo do S3 para concluir uma gravação que já recebeu o corpo inteiro. O teste
  `deletion-policy.test.ts` falha se alguma dessas rotas perder o limite ou se o prazo
  ficar menor que o limite mais 30 s.

  O worker grava cada execução numa pasta própria (`<runId>/`). Se perde o lease ou falha
  no meio, ele apaga as versões só dessa pasta e para. A pasta de outra execução do mesmo
  job fica intacta. Se o processo parar antes dessa limpeza, a varredura do job na
  exclusão da conta apaga os restos. Imóveis do site e fotos originais são dados do
  Ketris, não são removidos por essa operação. Após exclusão do histórico, uma nova
  autorização deve ser precedida de conferência dos posts existentes; a deduplicação
  apagada não pode comprovar publicações antigas. Uma operação remota já em andamento
  na Meta pode concluir.

## Pendências conhecidas

- A preparação ainda carrega a foto original inteira em memória antes do `sharp`, com
  limite de 12 MB por arquivo. Reduzir isso exige streaming e fica para outra task.
- Os links de mídia assinados valem 48 h. Reduzir esse prazo exige confirmar com a Meta
  quanto tempo ela leva para baixar a mídia, e também fica para outra task.

## Teste inicial: Horizonte Sul Imóveis

1. Obter aprovação e aplicar a migration no ambiente escolhido; configurar os segredos
   do aplicativo de teste, storage e processamento. Não usar token global da equipe.
2. Entrar no domínio estável com um gestor da **Horizonte Sul Imóveis** (papel técnico OWNER). A seleção do tenant
   vem da autenticação, não do nome digitado nem de parâmetro enviado pelo navegador.
3. Em **Meu Perfil**, clicar em **Conectar Instagram**, autorizar
   `@monkeystecnologia` no domínio oficial do Instagram e conferir o @ no retorno.
4. Criar um imóvel de teste com fotos sem dados sensíveis, selecionar publicar no site
   e também no Instagram, revisar a ordem, as imagens e a legenda antes de confirmar.
5. Conferir o imóvel no marketplace, o status no detalhe e o post real da conta. Repetir
   o pedido e verificar que o mesmo registro é devolvido, sem criar outro post.
6. Simular falha da Meta em ambiente de teste; conferir que o imóvel continua publicado.
   Testar também expiração/reconexão, acesso de outro tenant, corretor sem representação
   e proprietário sem vínculo. Cada usuário usa sua própria conexão.
7. Remover o post de teste manualmente no Instagram, se necessário. O Ketris não remove
   conteúdo remoto nesta versão. Não publicar em contas de clientes nessa fase.

## Para atender clientes

Standard Access atende as contas próprias/gerenciadas adicionadas ao aplicativo. Para
contas de imobiliárias clientes, solicitar **Advanced Access** para as duas permissões,
concluir **App Review**, verificação empresarial e demais verificações que o painel exigir.
O simples ato de mudar para Live não concede essas permissões.

Preparar política de privacidade, exclusão de dados, descrição de cada permissão,
credenciais de teste do Ketris quando solicitadas e gravação mostrando o fluxo completo:
Usuário autorizado → conectar → consentimento → @ pessoal conectado → fotos/legenda → confirmar → post real.
Enviar cada permissão para análise. Depois da aprovação, verificar os níveis concedidos,
habilitar o modo apropriado de produção e permitir que cada cliente autorize sua conta.
Não usar senhas dos clientes nem compartilhar o token da equipe.

## Validação e dependências externas

Os testes locais cobrem criptografia, OAuth, escopo por tenant, seleção/ordenação,
estados de publicação e resultado incerto com Meta simulada. Há testes de integração
preparados para banco real, incluindo unicidade e concorrência; precisam da migration.

O teste OAuth/publicação real depende do aplicativo, credenciais, conta profissional,
deploy HTTPS, banco migrado, S3 e agendador configurados. Sem essas etapas não se deve
afirmar que a conexão ou uma publicação real foi validada. Não foram criados recursos
Meta/AWS/Vercel nem executados deploy, migration ou posts por esta implementação.
