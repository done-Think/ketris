# Acesso pré-pago do Ketris no Asaas

O acesso é pré-pago: a conta paga 1 mês por vez, com uma cobrança avulsa no Asaas. Não há assinatura
recorrente e não há renovação automática. O pagamento de aluguel e de compra de imóvel não faz parte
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

- Página do plano: botão "Pagar 1 mês" e "Acesso até {data}".
- Aviso "Seu acesso vence em {dias} dias" 5 dias antes da data. Depois da data, "Seu acesso venceu em
  {data}".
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
   - cria uma cobrança avulsa `POST /v3/payments` com `billingType: 'UNDEFINED'`,
     `externalReference` = id da conta e vencimento hoje (Brasília). O id fica em
     `tenant_access_payments`;
   - no Pix, busca o QR Code e o copia e cola em `/pixQrCode`;
   - no cartão, devolve a página do Asaas (`invoiceUrl`) em outra aba. Os dados do cartão não passam
     pelo Ketris.
3. Existe no máximo 1 cobrança `PENDING` por conta (índice único parcial). Uma cobrança pendente com o
   mesmo valor é reaproveitada, e Pix ↔ cartão usa a mesma cobrança. Antes, o Ketris consulta a
   cobrança no Asaas:
   - `PENDING` com o mesmo valor: reaproveita.
   - `RECEIVED`, `CONFIRMED` ou `RECEIVED_IN_CASH` (paga, mas o webhook ainda não chegou): marca a
     cobrança como paga, dá o mês de acesso e responde `pix` e `cardCheckout` nulos. A tela atualiza.
   - `AWAITING_RISK_ANALYSIS`: responde `409` e não cancela a cobrança.
   - Outro status, cobrança apagada ou valor diferente: cancela a cobrança no Asaas, marca `CANCELED`
     e cria outra.
4. A tela consulta `GET /api/tenants/current/subscription` a cada 5 segundos.
5. O Asaas chama `POST /api/platform/webhooks/asaas` (header `asaas-access-token` =
   `ASAAS_WEBHOOK_TOKEN`). Só `PAYMENT_RECEIVED` e `PAYMENT_CONFIRMED` de um id guardado como
   `PENDING` contam. Numa transação, a cobrança vira paga uma vez só e a conta recebe a nova data.
   O dia do pagamento é o `clientPaymentDate` do evento, senão `paymentDate`, senão `confirmedDate`
   (dia de Brasília), senão a hora em que o webhook chegou. Um webhook atrasado não muda o mês pago.
   Evento repetido, `RECEIVED` seguido de `CONFIRMED` e qualquer outro id ou evento respondem `200`
   sem efeito.
6. O primeiro pagamento de uma conta em teste grava a mudança `TRIAL` → `ACTIVE` no histórico. O
   pagamento não reativa uma conta `SUSPENDED`: só o super admin muda esse status.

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
- A rotina de faturas internas (DTK-389) ainda emite faturas e pode suspender a conta. Isso espera a
  confirmação do André e é outra tarefa.
- Mantenha `PLATFORM_AUTO_SUSPENSION_ENABLED=false` em todos os ambientes até a rotina de faturas
  internas (DTK-389) parar de suspender contas. Uma conta suspensa por ela não volta com o pagamento
  de 1 mês.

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
