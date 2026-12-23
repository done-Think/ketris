# Acesso pré-pago do Ketris no Asaas

O acesso é pré-pago: a conta paga 1 mês por vez, com uma cobrança avulsa no Asaas. Não há assinatura
recorrente nem débito automático: o Ketris cria a cobrança do mês, e o dono paga quando quiser. O pagamento de aluguel e de compra de imóvel não faz parte
desta integração.

## Regra

- Durante o teste grátis, o painel é livre. O teste dura 7 dias e termina em `Tenant.trialEndsAt`.
- Cada pagamento confirmado vale 1 mês. A nova data `Tenant.accessUntil` é
  `max(hoje, accessUntil atual) + 1 mês`. Os dias são dias de Brasília (`PLATFORM_TIME_ZONE`), e o
  acesso vale até o fim do dia de `accessUntil`.
  - Pagamento adiantado mantém o dia do contrato (vence 10/03, paga 05/03 → 10/04).
  - Pagamento atrasado faz o dia do pagamento ser a nova referência (vence 10/03, paga 25/03 → 25/04).
  - Mês curto usa o último dia do mês (dia 31 → 28/02 → 31/03). O dia do contrato fica em
    `Tenant.accessAnchorDay`.
  - Pagar durante o teste conta o fim do teste como a data atual de acesso.
- O primeiro pagamento passa a conta de `TRIAL` para `ACTIVE`. Uma conta `SUSPENDED` ou `CANCELED`
  pelo super admin recebe a nova data, mas o status não muda.
- Sem acesso pago = `status = SUSPENDED` (marcado pelo super admin) ou `status = ACTIVE` com
  `accessUntil` anterior a hoje e sem `billingExempt`. Conta isenta sempre tem acesso.
- Sem acesso pago, o login funciona, mas uma janela que não fecha cobre a área paga (painel e CRM).
  Abrem só `/dashboard/plan` (para o dono) e `/dashboard/profile` (dono e corretor). Na API, dono e
  corretor recebem `409 SUBSCRIPTION_OVERDUE` fora das rotas liberadas
  (`shared/config/overdue-access.ts`). Inquilino e proprietário não são afetados.
- Publicar um imóvel exige teste grátis em andamento ou acesso pago. Com o teste vencido,
  `POST /api/properties/{id}/publish` responde `409 TRIAL_EXPIRED`. Nas outras contas sem acesso,
  responde `402 SUBSCRIPTION_REQUIRED`. O imóvel continua `DRAFT`.
- Os imóveis de contas sem acesso pago, bloqueadas e canceladas não aparecem no site público.
- A conta isenta (`billingExempt`, marcada pelo super admin) não paga. Se tentar pagar, recebe
  `409 SUBSCRIPTION_BILLING_EXEMPT`. Uma conta isenta não pode ficar "Atrasada" nem "Bloqueada": a
  API responde `409 TENANT_BILLING_EXEMPT_STATUS_CONFLICT`. Para atrasar ou bloquear, tire a isenção
  na mesma alteração.
- **Bloqueada** (`BLOCKED`): só o super admin marca. Com a senha certa, o login responde
  `ACCOUNT_BLOCKED` com um `contactToken` de 15 minutos, sem sessão. `POST /api/auth/blocked-contact`
  envia o e-mail para `SUPPORT_EMAIL` e aceita 1 mensagem por usuário a cada 24 horas. Uma conta
  bloqueada continua nas mãos do super admin, mesmo que um pagamento seja confirmado.
- `SUPPORT_EMAIL` não está na infraestrutura do repositório: configure em cada ambiente
  (`contact@donethink.com`).

## Telas

- Página do plano: botão "Pagar 1 mês" e "Acesso até {data}". Com uma cobrança pendente, mostra
  "Seu plano: R$ X, vence em dd/mm/aaaa" (`pendingValue` e `pendingDueDate` de
  `GET /api/tenants/current/subscription`).
- Aviso "Seu acesso vence em {dias} dias" 5 dias antes da data. Depois da data, "Seu acesso venceu em
  {data}".
- Teste grátis: só no último dia do teste (dia de Brasília de `trialEndsAt`), o dono vê a janela "Seu
  teste grátis termina hoje", com o preço do plano e "Pagar 1 mês". Ele pode fechar a janela e seguir
  usando o Ketris até o fim do teste. O fechamento vale só para aquele dia (chave
  `ketris.dashboard.trialLastDay.<conta>.<dia>` no `localStorage`). "Pagar 1 mês" esconde a janela só
  na página aberta: ao recarregar, ela volta enquanto o pagamento não entrou.
- Perfil e selo: "Ativo até {data}" ou "Vencido em {data}".
- Detalhe da conta no admin: "Acesso até".

## Valores

- O valor da cobrança é o `monthlyPrice` do `PlatformPlan` do tipo de conta, no momento da cobrança.
  Só o plano do tipo de conta pode ser pago.
- Cobrança de unidades extras não entra nesta versão.

## Fluxo

1. O dono clica em "Pagar 1 mês" (na página do plano ou na janela de conta vencida) e escolhe Pix ou
   cartão.
2. `POST /api/tenants/current/subscription` com `paymentMethod` `PIX` ou `CREDIT_CARD`:
   - cria ou reaproveita o cliente no Asaas (CNPJ da empresa, senão CPF ou CNPJ do dono);
   - cria ou reaproveita o cliente e desliga as notificações dele no Asaas
     (`PUT /v3/customers/{id}` com `notificationDisabled: true`). Se esse `PUT` falhar, a cobrança
     continua e a falha vai para o Sentry (`platform.asaas_disable_notifications`);
   - cria uma cobrança avulsa `POST /v3/payments` com `billingType: 'PIX'`,
     `externalReference` = id da conta e vencimento hoje (Brasília). O id fica em
     `tenant_access_payments`. Não existe boleto;
   - no Pix, garante que a cobrança está como Pix (`PUT /v3/payments/{id}` com `billingType: 'PIX'`,
     `value` e `dueDate` da própria cobrança, só quando ela está como cartão), depois busca o QR Code e
     o copia e cola em `/pixQrCode`. A mesma leitura da cobrança serve para as duas etapas;
   - no Pix e no cartão, se a leitura mostra que a cobrança não está mais `PENDING`, a troca para e a
     API responde 409 `ACCESS_PAYMENT_CHANGED`;
   - no cartão, muda a mesma cobrança para `CREDIT_CARD` (`PUT /v3/payments/{id}`) e devolve a página
     do Asaas (`invoiceUrl`) em outra aba. Os dados do cartão não passam pelo Ketris.
3. Existe no máximo 1 cobrança `PENDING` por conta (índice único parcial). Uma cobrança pendente com o
   mesmo valor é reaproveitada, e Pix ↔ cartão usa a mesma cobrança. Antes, o Ketris consulta a
   cobrança no Asaas:
   - `PENDING` com o mesmo valor: reaproveita.
   - `RECEIVED`, `CONFIRMED` ou `RECEIVED_IN_CASH` (paga, mas o webhook ainda não chegou): marca a
     cobrança como paga, dá o mês de acesso e responde `pix` e `cardCheckout` nulos. A tela atualiza.
   - `AWAITING_RISK_ANALYSIS`: responde `409` e não cancela a cobrança.
   - Outro status, cobrança apagada ou valor diferente: cancela a cobrança no Asaas, marca `CANCELED`
     e cria outra.
4. Só com a janela de pagamento aberta e uma cobrança pendente, a tela consulta
   `GET /api/tenants/current/subscription` a cada 5 segundos. Os outros pontos do painel não repetem
   a consulta.
5. O Asaas chama `POST /api/platform/webhooks/asaas` (header `asaas-access-token` =
   `ASAAS_WEBHOOK_TOKEN`). Só `PAYMENT_RECEIVED` e `PAYMENT_CONFIRMED` de um id guardado como
   `PENDING` contam. Numa transação, a cobrança vira paga uma vez só e a conta recebe a nova data.
   O dia do pagamento é o `clientPaymentDate` do evento, senão `paymentDate`, senão `confirmedDate`
   (dia de Brasília), senão a hora em que o webhook chegou. Um webhook atrasado não muda o mês pago.
   Evento repetido, `RECEIVED` seguido de `CONFIRMED` e qualquer outro id ou evento respondem `200`
   sem efeito. Se o pagamento chega para uma cobrança da conta já `CANCELED` (por exemplo, paga na
   página do Asaas depois de cancelada), a conta recebe o mês mesmo assim, uma vez só, e o Sentry
   recebe o aviso `platform.canceled_access_charge_paid` (nível `warning`).
6. O primeiro pagamento de uma conta em teste grava a mudança `TRIAL` → `ACTIVE` no histórico. O
   pagamento não reativa uma conta `SUSPENDED`: só o super admin muda esse status.

## Cobrança mensal automática

A rotina diária `GET /api/internal/platform/billing` (`PLATFORM_BILLING_SECRET`, chamada pelo
workflow `platform-billing.yml`) roda `RunAccessBillingUseCase`:

1. Cobranças `PENDING` vencidas (`dueDate` antes de hoje; sem `dueDate`, criadas antes de hoje):
   consulta o Asaas. Paga → marca como paga com a data do Asaas e dá o mês. Em análise → mantém.
   Outro status → cancela no Asaas e marca `CANCELED`. Não fica dívida.
2. Contas `ACTIVE` e `TRIAL`, sem isenção e fora da conta `locatarios`: o vencimento é `accessUntil`
   (ativa) ou o dia de Brasília de `trialEndsAt` (teste). Conta ativa: de 5 dias antes até o dia do
   vencimento. Conta em teste: só no último dia do teste. Se não existe cobrança `PENDING`, cria a
   cobrança Pix de 1 mês com esse vencimento e guarda `dueDate`. Conta sem dono ativo, ou dono sem
   CPF/CNPJ ou e-mail: a rotina pula a conta, sem erro no Sentry.
3. Só quando a cobrança é criada (`CREATED`), envia o e-mail do Ketris (SES) ao dono:
   "Seu plano: R$ X, vence em dd/mm/aaaa" e o botão "Pagar agora", que abre a página do plano no
   Ketris (o e-mail não tem link do Asaas). Idioma: o idioma guardado do dono (`User.locale`), se for
   pt-BR, en-US ou es-ES; senão pt-BR. Uma falha no e-mail vai para o Sentry e não para a rotina.
4. Rodar duas vezes no mesmo dia não cria outra cobrança nem outro e-mail.

A rotina não emite fatura interna e não muda o status da conta. Sem pagamento, a conta perde o
acesso no dia seguinte ao vencimento pela data (`accessUntil`), com o mesmo bloqueio da conta
vencida; o status continua `ACTIVE`, e o pagamento libera na hora. As faturas internas antigas
(DTK-389) ficam como histórico na tela de finanças.

O cliente é criado no Asaas com `notificationDisabled: true`: o Asaas não manda e-mail próprio. Um
cliente reaproveitado (o id guardado na conta ou o mesmo CPF/CNPJ no Asaas) recebe
`PUT /v3/customers/{id}` com `notificationDisabled: true` antes de cada cobrança.

## Idioma do usuário

`User.locale` (texto, nulo) guarda o idioma ativo do app. O login (`POST /api/auth/login`, campo
`locale`) grava o idioma da tela. Ao trocar o idioma no menu do perfil, o app chama
`PUT /api/auth/me/locale` (`{ "locale": "pt-BR" | "en-US" | "es-ES" }`, 204). O e-mail da cobrança
mensal e os e-mails de notificação usam esse idioma; sem idioma guardado, pt-BR. Um login sem
`locale` não muda o idioma guardado. Se a gravação do idioma falhar, o login continua e a falha vai
para o Sentry (`auth.save_login_locale`).

A resposta da rotina tem `chargesCreated`, `chargesCanceled` e `emailsSent`.

Com `ASAAS_ENABLED=false` ou sem configuração, a tela mostra que o pagamento está indisponível e o
botão fica desligado.

## Configuração

```
ASAAS_ENABLED=true
ASAAS_API_URL=https://api-sandbox.asaas.com
ASAAS_API_KEY=<chave do sandbox>
ASAAS_WEBHOOK_TOKEN=<token configurado no webhook do Asaas>
```

No painel do Asaas, cadastre um webhook para `https://<url pública>/api/platform/webhooks/asaas`
com o mesmo token e só os eventos `PAYMENT_RECEIVED` e `PAYMENT_CONFIRMED`. Localmente, use um túnel
(por exemplo, ngrok).

## Deploy

- Contas `ACTIVE` que já existem não têm `accessUntil`: perdem o acesso até o super admin marcar a
  conta como isenta. Não há backfill, por decisão.
- As tabelas antigas `tenant_subscriptions` e `tenant_subscription_payments` ficam sem uso, porque a
  ferramenta de release do staging recusa `DROP`. Remova-as depois, numa release de manutenção.
- A rotina diária não emite mais faturas internas nem suspende contas. A variável
  `PLATFORM_AUTO_SUSPENSION_ENABLED` não é mais lida: remova-a dos ambientes.
- A migração `20261223120000_access_payment_due_date` cria a coluna `dueDate`. As cobranças
  pendentes antigas ficam com `dueDate` nulo e a rotina as trata pela data de criação.

## Testar sem cobrança real

- Testes: `publish-property.use-case.test.ts`, os testes de `server/platform`, o webhook e
  `app/api/tenants/current/subscription/tests/route.integration.test.ts` (fluxo inteiro com o Asaas
  simulado).
- Testes de integração: `apps/web/src/test/integration-global-setup.ts` instala um gatilho só de teste.
  Ele dá uma data distante a contas `ACTIVE` não isentas inseridas com `accessUntil` nulo. O setup
  só roda num PostgreSQL local com `KETRIS_DISPOSABLE_TEST_DB=1`. Essa variável é definida apenas
  em bancos descartáveis: `scripts/run-with-temp-db.mjs`, `scripts/test-face-check-integration.mjs`
  e o job `quality` do CI. Sem ela, os testes de integração param com um erro.
- Liberar sem pagamento: o super admin marca a conta como isenta. Mudar o status para `ACTIVE` não
  dá acesso, porque uma conta `ACTIVE` sem `accessUntil` não tem acesso pago.
- Sandbox: pague pela tela e simule o pagamento da cobrança no painel do Asaas sandbox.

## Pendente

- Cobrar unidades extras.
- Renovação automática, estorno e pagamento manual pelo admin.
- Aviso por e-mail antes do vencimento.
- Decidir a rotina de faturas internas (DTK-389) junto com a cobrança do Asaas.
