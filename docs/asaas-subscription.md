# Assinatura do Ketris no Asaas

A assinatura é a mensalidade que a conta paga para usar o Ketris. O pagamento de aluguel e de compra
de imóvel não faz parte desta integração.

## Regra

- Durante o teste grátis, o painel é livre. Quando o teste vence, uma janela cobre o painel e o CRM.
  As páginas do plano e do perfil continuam abertas, e os dados continuam salvos.
- Publicar um imóvel exige teste grátis em andamento ou assinatura ativa. Assinatura ativa é a conta
  com `Tenant.status = ACTIVE`. O teste dura 7 dias e termina em `Tenant.trialEndsAt`.
- A conta criada pelo cadastro nasce `TRIAL`. O webhook do Asaas, ao confirmar o Pix ou o cartão da primeira
  mensalidade, passa a conta para `ACTIVE`. O super admin também pode ativar a conta.
- Com o teste vencido, `POST /api/properties/{id}/publish` responde `409 TRIAL_EXPIRED`. Nas outras contas
  sem assinatura, responde `402 SUBSCRIPTION_REQUIRED`. Nos dois casos, o imóvel
  continua `DRAFT`. Permissões e campos obrigatórios são checados antes.
- A conta isenta de cobrança (`billingExempt`, marcada pelo super admin) publica sem assinatura
  enquanto estiver `TRIAL` ou `ACTIVE`. Se tentar assinar, recebe `409 SUBSCRIPTION_BILLING_EXEMPT`.
- O webhook só ativa uma conta `TRIAL`. Uma conta suspensa ou cancelada continua nas mãos do super
  admin, mesmo que o pagamento seja confirmado.
- Se o super admin voltar para `TRIAL` uma conta que já assinou, o próximo pagamento confirmado ativa a
  conta de novo. Isso vale também para um aviso atrasado de um pagamento antigo.
- O webhook responde com sucesso e ignora eventos repetidos e pagamentos sem assinatura, para o Asaas
  não reenviar o evento.

## Valores

- O valor da assinatura é o `monthlyPrice` do `PlatformPlan` do tipo de conta, no momento da
  contratação. Ele fica gravado em `tenant_subscriptions.monthlyPrice`.
- A tela `/dashboard/plan` compara os 3 planos cadastrados. Só o plano do tipo de conta pode ser
  assinado.
- Se o tipo de conta mudar antes do pagamento, a próxima tentativa atualiza o valor no Asaas e no
  Ketris.
- A cobrança de unidades extras não entra na assinatura nesta versão. A tela destaca o valor que o
  Asaas cobra, sem os extras.

## Fluxo

1. O dono clica em Publicar. Com o teste vencido, a API recusa. A tela abre a janela "Ativar plano". O corretor vê
   o aviso para falar com o responsável pela conta.
2. O dono escolhe a forma de pagamento na janela ou em `/dashboard/plan`, aberta pelo perfil.
3. "Pagar com Pix" ou "Pagar com cartão" chama `POST /api/tenants/current/subscription` com
   `paymentMethod` `PIX` ou `CREDIT_CARD`:
   - cria ou reaproveita o cliente no Asaas (CNPJ da empresa, senão CPF ou CNPJ do dono);
   - cria a assinatura `MONTHLY` na forma escolhida, com o primeiro vencimento hoje (horário de São Paulo);
   - no Pix, devolve o QR Code e o copia e cola da mensalidade em aberto;
   - no cartão, devolve a página do Asaas (`invoiceUrl`) onde a pessoa digita o cartão, em outra aba.
     Os dados do cartão não passam pelo Ketris, e o Asaas guarda o cartão na assinatura.
   - numa assinatura pendente, a nova escolha troca a forma de pagamento da mesma cobrança;
   - se a assinatura foi apagada no Asaas, cria outra e guarda a nova no lugar.
4. A tela consulta `GET /api/tenants/current/subscription` a cada 5 segundos.
5. O Asaas chama `POST /api/platform/webhooks/asaas` com `payment.subscription` e
   `PAYMENT_RECEIVED` (Pix) ou `PAYMENT_CONFIRMED` (cartão).
   A assinatura e a conta ficam `ACTIVE`.
6. A pessoa fecha a janela e clica em Publicar de novo.

Com `ASAAS_ENABLED=false` ou sem configuração, a tela mostra que o pagamento está indisponível e
o botão de assinar fica desligado.

## Configuração

A mensalidade cai na conta Asaas do Ketris. Variáveis:

```
ASAAS_ENABLED=true
ASAAS_API_URL=https://api-sandbox.asaas.com
ASAAS_API_KEY=<chave do sandbox>
ASAAS_WEBHOOK_TOKEN=<token configurado no webhook do Asaas>
```

No painel do Asaas sandbox, cadastre um webhook para `https://<url pública>/api/platform/webhooks/asaas`
com o mesmo token e os eventos de cobrança. Localmente, use um túnel (por exemplo, ngrok) para a
URL pública.

## Testar sem cobrança real

- Testes: `publish-property.use-case.test.ts`, os testes de `server/platform` e
  `app/api/tenants/current/subscription/tests/route.integration.test.ts` (fluxo inteiro com o Asaas
  simulado).
- Bloqueio sem Asaas: com uma conta `TRIAL` e `trialEndsAt` no passado, crie um rascunho completo e clique em Publicar.
- Liberar sem pagamento: o super admin troca a conta para `ACTIVE` em
  `PATCH /api/platform/tenants/{id}/account`.
- Sandbox: assine pela tela e simule o pagamento da cobrança no painel do Asaas sandbox.

## Pendente

- Cobrar unidades extras.
- Cancelar a assinatura no Asaas quando a conta é cancelada ou marcada como isenta. Hoje o Asaas
  continua cobrando.
- Atualizar o valor no Asaas quando o tipo de uma conta já ativa muda.
- Atraso, cancelamento e inadimplência (`PAYMENT_OVERDUE`, `SUBSCRIPTION_DELETED`): hoje a conta
  continua ativa.
- Uma nova tentativa reaproveita a assinatura ativa da conta no Asaas (mesma `externalReference`).
  Só dois pedidos exatamente ao mesmo tempo ainda podem criar duas assinaturas no Asaas. O Ketris
  guarda só a primeira; a outra precisa ser cancelada no painel do Asaas.
