# Políticas de administração, visibilidade pública e limites

Estas regras concretizam as recomendações da revisão na entrega de refatoração autorizada em
27/10/2026.

## Administração da plataforma

A plataforma mantém pelo menos um `ADMIN` ativo. Um administrador pode reduzir seu próprio papel
somente quando outro `ADMIN` ativo permanece. A proibição de autodesativação continua valendo.

Criação, edição e desativação passam pelo mesmo advisory lock transacional do PostgreSQL. A
autorização do ator é consultada novamente após o lock; a checagem HTTP anterior não autoriza uma
mutação se o papel ou a atividade do ator tiver mudado. Rebaixamento/desativação e revogação dos
refresh tokens ficam na mesma transação. O seed inicial continua responsável pelo bootstrap.

## Perfis públicos

Perfis de imobiliária aparecem somente com publicação `PUBLISHED` e tenant `ACTIVE` ou `TRIAL`.
Perfis de corretor exigem também usuário ativo, vínculo aprovado e papel `OWNER` ou `AGENT`.
Os mesmos predicados são usados nas listas, nos detalhes, na busca por slug, nas estatísticas de
corretores e no sitemap. Destaques da equipe excluem usuários inelegíveis na leitura pública;
o editor privado preserva a seleção existente.

Desativar/suspender esconde o perfil sem mudar seu estado de publicação. Reativar um perfil que
continuava publicado restaura sua visibilidade. Um rascunho não é publicado pela reativação.

Listas, detalhes e estatísticas públicas devolvem `Cache-Control: no-store`. Conteúdo já aberto em
uma aba muda no próximo refetch/recarregamento; essa política não afirma remoção instantânea do
estado já carregado pelo navegador.

## Headers globais e CSP (F-04 / DTK-255)

`apps/web/next.config.mjs` aplica os headers a todas as rotas. A política completa
começa em `Content-Security-Policy-Report-Only`; ela observa violações, mas não
bloqueia scripts ou recursos. Uma CSP separada com `frame-ancestors 'none'` e
`X-Frame-Options: DENY` bloqueia o enquadramento desde o início, inclusive por
páginas da mesma origem. Login e dashboard recebem também `nosniff`,
`Referrer-Policy: strict-origin-when-cross-origin` e uma Permissions-Policy que
nega câmera, microfone, pagamentos e USB, mantendo geolocalização na própria origem.
O prefixo português existente é `/pt`, portanto a tela de login é `/pt/login`.
O endereço `/pt-BR/login` também recebe headers no redirecionamento de idioma, mas
não é uma rota de login válida no roteamento atual. Esta entrega não cria aliases.

O face_check mantém suas regras específicas: câmera apenas na própria origem,
microfone negado, `no-referrer`, `noindex, nofollow` e enquadramento proibido.
A mesma exceção cobre `/pt/dashboard/face_check/my-verifications/*`, onde também
existe captura autenticada. As regras usam o parâmetro de idioma para todos os locales.
HSTS usa `max-age=31536000` no build de produção. Navegadores só o aceitam por HTTPS;
conferir a resposta do domínio customizado após o deploy. Não são ativados
`includeSubDomains` nem `preload` sem revisão separada dos domínios.

O proxy gera um nonce aleatório por resposta e substitui qualquer nonce recebido
do cliente. Ele encaminha a política ao renderizador do Next.js e o nonce ao cache
do Emotion. Scripts inline arbitrários não são liberados; `unsafe-eval` só existe
no desenvolvimento. Atributos de estilo inline continuam permitidos para os
componentes e mapas. MapLibre pode criar workers `blob:`. As origens de conexão
incluem CARTO e as URLs configuradas de API, mapa e DSN público do Sentry, sem chaves
do DSN. Provedores de tiles/glyphs adicionais devem informar suas origens HTTP(S)
em `CSP_CONNECT_ORIGINS`, separadas por espaço, sem tokens ou wildcards. Imagens e
mídia HTTPS permanecem permitidas para os arquivos dos usuários e as imagens públicas.

Nonces exigem renderização por requisição. O layout passa a ler `headers()` e as
respostas de páginas recebem `Cache-Control: private, no-store`; não reutilizar HTML
com nonce via CDN ou cache público. Isso aumenta o trabalho de SSR das páginas
públicas e deve ser acompanhado no ambiente de destino. A navegação e os providers
existentes continuam responsáveis pela sessão e pelos dados da aplicação.

### Coleta e janela de observação

O navegador envia relatórios para `POST /api/security/csp-report` via `report-uri`
ou Reporting API. Esse endpoint público recebe os formatos dos navegadores sem
exigir o header de versão do cliente nem gravar contadores no Postgres. O corpo tem
limite de 8 KiB e prazo de leitura de dois segundos, com até oito relatórios por
lote e orçamento de 60 requisições por minuto por instância. Relatórios repetidos
são reduzidos a um por combinação de rótulos por minuto. Não usar essa coleta como
contador exato ou como prova de um ataque; o conteúdo é fornecido pelo cliente e
pode ser forjado, bloqueado por extensões ou limitado pelo orçamento.

Somente diretiva conhecida, classe da origem bloqueada (`inline`, `eval`, `data`,
`blob`, `same-origin`, `external` ou `other`), área (`login`, `dashboard`, `public`)
e disposição (`report`/`enforce`) chegam aos logs e ao evento Sentry
`security.csp_violation`. Não são registrados corpo bruto, trechos de script,
URLs, query strings, cookies, IPs, usuários ou o nonce. Documentos de outra origem
e páginas do face_check são descartados. O coletor não faz requisições às URLs
informadas nos relatórios. Sem DSN, usar os logs sanitizados da aplicação.

Após o deploy, validar login, dashboard, estilos, navegação, mapas e face_check,
incluindo os serviços externos e o domínio HTTPS reais. Confirmar que um relatório
de teste aparece na coleta, sem dados privados. Registrar data, ambiente, release,
responsável e evidências de início da observação. Aguardar sete dias consecutivos
sem violações legítimas; corrigir recursos legítimos identificados antes de iniciar
ou reiniciar essa janela. Não ampliar a política com `*` ou scripts inline livres
para esconder violações. A documentação interativa de API e extensões do navegador
também podem gerar relatórios e precisam ser classificadas durante a revisão.

A passagem para enforce exige uma alteração revisada após essa janela, preservando
o nonce por requisição e as exceções do face_check, além de nova execução dos E2E.
Não existe promoção automática por data. Sem deploy e sete dias de evidências, esse
critério de aceite permanece pendente. A F-06 de refresh tokens tem escopo separado.

### Validação local da implementação

Em 2026-12-04, passaram o build de produção, 108 testes unitários selecionados de
segurança, providers e privacidade, 195 testes de scripts, ESLint, formatação e
verificações de nomes, convenções e contrato da API. Os cinco E2E de login validam
os headers HTTP reais, o nonce nos scripts do Next.js e estilos do Emotion e as
exceções de câmera.

Nos 39 arquivos E2E executados, 174 testes passaram e um teste de enquadramento do
mapa falhou: o limite direito do marcador foi 1416,8359375 px para um limite de
1416 px. O mesmo teste falhou com os mesmos valores em uma cópia isolada do commit
`3daca9fc`, sem a DTK-255. O mapa e seu teste foram mantidos fora desta alteração.
Esse resultado não representa uma suíte E2E inteiramente verde nem substitui a
janela de observação no ambiente de destino.

## Sessão no navegador e refresh tokens

O refresh token (30 dias) fica apenas no cookie criptografado do NextAuth. `/api/auth/session`
devolve só o access token curto; a renovação roda no servidor (`update({ refresh: true })` no
callback `jwt`) e o logout revoga o token por `POST /api/session/logout`.

O refresh token é de uso único, mas aceita **reapresentação por 20 segundos** depois da rotação
(`REFRESH_TOKEN_ROTATION_GRACE_SECONDS`). Isso cobre a corrida em que outra aba reescreve o cookie
com o token anterior (o `GET /api/auth/session` regrava o cookie a partir do que o navegador enviou).
Dentro da janela, o token antigo é rotacionado de novo a partir do seu substituto, que é revogado,
então só há um token vivo. Fora da janela, o reuso é rejeitado como antes. O logout feito com um
token recém-rotacionado revoga o substituto. A rotação guarda `rotatedAt` e `replacedById` em
`refresh_tokens`. Limitação conhecida: os tokens de administradores da plataforma ainda não têm a
janela de tolerância (acompanhamento).

**Exceção conhecida e aceita:** as respostas de `POST /auth/login`, `POST /platform/login` e da
confirmação de e-mail do cadastro ainda devolvem o refresh token no corpo, e o cliente o passa uma
vez ao provider `token-session` do NextAuth durante o login. Ele não fica na sessão exposta ao
JavaScript depois disso, mas um XSS durante o login poderia observá-lo. Acompanhamento: emitir a
sessão inteiramente no servidor (login e confirmação via Route Handler que grava o cookie), sem
devolver o refresh token ao navegador.

## Limites compartilhados

Todos os contadores da API usam a tabela `auth_rate_limit_buckets` existente. Os nomes das políticas
separam os orçamentos geral, autenticação, propostas por cliente e propostas por imóvel/contato.
A atualização por UPSERT é atômica entre instâncias e a expiração usa o relógio do PostgreSQL.

A política geral (`api`) reserva a quota em lotes de `API_RATE_LIMIT_BATCH_SIZE` por instância,
numa gravação atômica: a soma liberada entre instâncias nunca passa do limite, lotes não usados
expiram com a janela e um cliente bloqueado não grava até a janela virar. As demais políticas
continuam com uma gravação por requisição; `API_RATE_LIMIT_BATCH_SIZE=1` desliga os lotes.
As leituras (`GET` e `HEAD`) passam pelo `ApiReadRateLimiter`, que consome do mesmo lote e mantém
o fallback local quando o banco está lento.

Efeito colateral dos lotes: cada instância que atende o cliente reserva até
`API_RATE_LIMIT_BATCH_SIZE` vagas, e as vagas que ela não usar ficam presas até o fim da janela.
Com `N` instâncias atendendo o mesmo cliente, ele pode receber 429 até `N × (lote − 1)` requisições
antes do limite (com o padrão, 9 por instância numa janela de 300). Quanto maior o lote, menos
gravações e maior essa perda; para limite exato, use `API_RATE_LIMIT_BATCH_SIZE=1`.

A recuperação de senha tem um orçamento próprio por cliente (`auth-password-recovery`),
com o mesmo limite e janela configurados em `AUTH_RATE_LIMIT_*`. Solicitar o código,
validá-lo e concluir a redefinição compartilham essa quota, inclusive em caminhos
codificados ou com barra final. Login, callbacks e renovação de sessão não a consomem;
o esgotamento da recuperação também não bloqueia o login.

A renovação de sessão (`/auth/refresh` e `/platform/refresh`) também tem orçamento próprio
(`auth-refresh`), mais alto e separado do login, para que uma equipe atrás do mesmo NAT não
seja deslogada por renovações legítimas. Esgotar a renovação não bloqueia o login, e vice-versa. As proteções adicionais por
e-mail, o intervalo de reenvio e o limite de tentativas do código continuam valendo.

| Configuração                                                                      | Padrão                                  |
| --------------------------------------------------------------------------------- | --------------------------------------- |
| `API_RATE_LIMIT_MAX` / `API_RATE_LIMIT_WINDOW_MS`                                 | 300 por 60.000 ms                       |
| `API_RATE_LIMIT_BATCH_SIZE`                                                       | 10 requisições por gravação             |
| `AUTH_RATE_LIMIT_MAX` / `AUTH_RATE_LIMIT_WINDOW_MS`                               | 10 por 900.000 ms                       |
| `AUTH_REFRESH_RATE_LIMIT_MAX` / `AUTH_REFRESH_RATE_LIMIT_WINDOW_MS`               | 120 por 900.000 ms                      |
| `MARKETPLACE_INQUIRY_RATE_LIMIT_MAX` / `MARKETPLACE_INQUIRY_RATE_LIMIT_WINDOW_MS` | 5 por 600.000 ms por cliente            |
| `MARKETPLACE_CONTACT_INQUIRY_LIMIT` / `MARKETPLACE_CONTACT_INQUIRY_WINDOW_MS`     | 3 por 86.400.000 ms por imóvel e e-mail |

O proxy mantém os cabeçalhos `RateLimit-*` e `Retry-After`. Quando o armazenamento está indisponível,
autenticação, recuperação, propostas e escritas retornam 503 e `Retry-After: 60`.
Autenticação conserva `AUTH_RATE_LIMIT_UNAVAILABLE`; as demais políticas usam `API_RATE_LIMIT_UNAVAILABLE`.
Somente leituras `GET`/`HEAD` da política geral `api` têm contingência limitada a 30 requisições
por dez segundos para a instância inteira. Esse orçamento não substitui uma cota distribuída.
O contador tem pool isolado e prazo curto, para não ocupar as conexões das leituras.
Leituras saudáveis aguardam na fila do contador; a quarta chamada não ativa contingência.
A fila admite até 128 chamadas, com espera máxima de dez segundos. Esgotá-la retorna 503,
sem abrir o circuito nem consumir a cota local de contingência.
O prazo da operação começa após sair da fila.
Consulte [resiliência do banco](database-resilience.md) para limites, testes e restrições operacionais.

Na Vercel, a identidade de rede usa `x-vercel-forwarded-for`. Em outro hosting, configure
`TRUSTED_CLIENT_IP_HEADER` apenas para um cabeçalho sobrescrito pelo proxy confiável, como
`CloudFront-Viewer-Address`. Cabeçalhos encaminhados não confiáveis não geram novas cotas.
Sem a configuração, todos compartilham o identificador `local`, adequado ao desenvolvimento. Em
produção (`NODE_ENV=production`) fora da Vercel, o servidor não inicia sem
`TRUSTED_CLIENT_IP_HEADER`, para que esse contador único nunca chegue a usuários reais.
Endereços IPv4/IPv6, inclusive com porta, são reconhecidos. As chaves persistidas usam HMAC com
`AUTH_TOKEN_SECRET`, sem registrar o IP ou o e-mail em texto nos contadores.

## Tentativas de códigos de 6 dígitos

Os códigos de recuperação de senha, de confirmação de e-mail no cadastro e de troca de e-mail
têm 6 dígitos e até 5 tentativas por código. Como um novo código pode ser pedido a cada 60 segundos,
esse contador sozinho permitia cerca de 5 palpites por minuto por e-mail, com rotação de IP.

Cada **falha** de confirmação (código errado, expirado ou inexistente) consome também um orçamento
cumulativo por e-mail, que **não é reiniciado quando o código é substituído ou reenviado**: 10
falhas por hora e 30 por dia, por fluxo (`PASSWORD_RESET`, `SIGNUP_VERIFICATION`, `EMAIL_CHANGE`).
Antes de verificar o código, o use-case apenas consulta o orçamento (sem gastá-lo); com o orçamento
esgotado, a confirmação retorna 429 (`RATE_LIMIT_EXCEEDED`) mesmo com um código novo e correto,
até a janela expirar. Confirmações bem-sucedidas nunca gastam orçamento, e um código correto
continua funcionando depois de falhas abaixo do limite. Na troca de e-mail a chave é o endereço de
destino do código, não o valor enviado pelo cliente, para que variar o campo não gere orçamentos
novos. Verificações concorrentes podem ultrapassar o limite em no máximo o número de requisições
simultâneas.

Os contadores usam a tabela `auth_rate_limit_buckets` (políticas `auth-code-attempts-hour` e
`auth-code-attempts-day`), com chave HMAC do e-mail normalizado (`AUTH_TOKEN_SECRET`), sem e-mail em
texto. Os limites podem ser ajustados com `AUTH_CODE_ATTEMPTS_HOURLY_LIMIT` e
`AUTH_CODE_ATTEMPTS_DAILY_LIMIT`.

Trade-off conhecido: quem conhece o e-mail de outra pessoa pode gastar o orçamento de falhas dela
com palpites errados e adiar a confirmação até a janela expirar (até 10 falhas por hora; o limite
por IP do proxy restringe o ritmo de cada origem, mas não impede vários IPs). O dano é uma espera,
não o acesso à conta. Não há como distinguir o dono de um atacante antes de checar o código sem
reabrir a força bruta, então o bloqueio vale também para o código correto.

## Falhas de login por conta

O login da imobiliária (`/auth/login` e o callback `credentials` do NextAuth) e o do admin da
plataforma (`/platform/login` e o callback `platform-credentials`) também contam as **falhas** por
e-mail, com o mesmo orçamento cumulativo dos códigos (10 por hora e 30 por dia, ajustáveis por
`AUTH_CODE_ATTEMPTS_*`), nas chaves `LOGIN` e `PLATFORM_LOGIN`. Senha errada e e-mail inexistente
contam igual, para que o bloqueio não revele quais e-mails têm conta. Com o orçamento esgotado, o login
responde 429 (`RATE_LIMIT_EXCEEDED`) antes de conferir a senha, mesmo vindo de outro endereço,
com `Retry-After` nos segundos que faltam para a janela esgotada mais longa acabar (pelo relógio do
banco) e `Cache-Control: no-store`; logins bem-sucedidos não gastam orçamento. Vale o mesmo trade-off dos códigos: quem conhece o e-mail
de outra pessoa pode atrasar o login dela até a janela expirar, mas não ganha acesso.

## Enumeração de contas e imobiliárias

Decisão do produto (F-11): mitigar apenas o que é barato e manter a experiência de cadastro.

- **Cadastro:** continua informando "e-mail já em uso". Exigir verificação de e-mail antes de
  revelar isso prejudicaria o cadastro; o risco aceito é a confirmação de que um e-mail tem conta,
  limitado pelo orçamento de autenticação por cliente (`AUTH_RATE_LIMIT_*`).
- **Busca pública de imobiliárias (`GET /tenants/search`):** exige `q` com pelo menos 2 caracteres
  não vazios. Com `q` ausente, vazio ou curto, responde 200 com `tenants: []` (e não 400, para não
  quebrar o autocomplete do cadastro), de modo que a rota deixa de listar as imobiliárias sem
  critério. Com 2 ou mais caracteres, o limite de 20 resultados e os filtros de elegibilidade
  continuam. O cliente só consulta a API a partir de 2 caracteres.
- **Recuperação de senha (`POST /auth/password-reset-codes`):** a resposta é sempre 204 neutra e é
  enviada antes de consultar contas, gravar o código ou enviar o e-mail (`after()` do Next). O
  tempo de resposta deixa de depender de o e-mail existir, de estar em cooldown ou da latência do
  SES. Falhas ocorridas depois da resposta são registradas no Sentry sem PII, com limitação de taxa.

## Propostas públicas

O campo opcional `website` é um honeypot: o formulário o mantém vazio, fora da navegação e dos
leitores de tela. Preenchê-lo rejeita o envio antes de consultar o imóvel ou gravar uma proposta.

O orçamento adicional normaliza o e-mail com trim/lowercase e o associa ao imóvel. A reserva da
cota e a criação da oportunidade compartilham uma transação: falhas na criação não consomem uma
tentativa válida. Repetições acima do orçamento retornam 429 com `Retry-After`; não criam novas
oportunidades. Uma nova janela permite novos envios. Indisponibilidade da verificação impede a
criação da proposta com `INQUIRY_RATE_LIMIT_UNAVAILABLE`.

## Documentação da API

O Swagger UI (`/api/docs`), seus arquivos (`/api/docs/assets/...`) e o contrato
(`/api/docs/openapi.json`) respondem 404 em produção, definida como `NEXT_PUBLIC_ENV=production`
fora de um deploy Vercel Preview (a mesma regra da indexação pública). Em desenvolvimento, staging e
prévias eles continuam abertos para quem integra e testa. Nenhuma rota depende do sigilo do contrato:
autenticação e autorização continuam valendo em todas elas.
