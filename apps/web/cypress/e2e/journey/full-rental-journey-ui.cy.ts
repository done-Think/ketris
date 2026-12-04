import { nextBusinessDay, randomCnpj, randomCpf, saoPauloDate } from '../../support/journey-data'
import type { AuthTestEmail } from '../../types/auth-mailbox'
import type { JourneyEvidence } from '../../types/journey-fixtures'
import type { TeamInvitationEmail } from '../../types/team-fixtures'

// A mesma locação de ponta a ponta, mas como uma pessoa faz: só pelas telas, clicando em botões,
// preenchendo formulários e diálogos, em pt-BR e em desktop. A jornada pela API
// (full-rental-journey.cy.ts) cobre as regras; esta garante que cada etapa é possível na interface.

const run = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
const password = 'jornada-ui-local-e2e-senha-123'
const agency = {
  name: 'Gestora Jornada UI',
  company: `Imobiliária Jornada UI ${run}`,
  email: `gestora-ui-${run}@journey.example.test`,
}
const broker = { name: 'Corretor Jornada UI', email: `corretor-ui-${run}@journey.example.test` }
const owner = {
  name: `Proprietária Jornada UI ${run}`,
  email: `proprietaria-ui-${run}@journey.example.test`,
}
const renter = { name: 'Inquilina Jornada UI', email: `inquilina-ui-${run}@journey.example.test` }
const propertyTitle = `Apartamento Jornada UI ${run}`
const ticketTitle = `Torneira pingando ${run}`
const documents = { agency: randomCnpj(), broker: randomCpf(), owner: randomCpf() }

function dialog() {
  return cy.get('[role="dialog"]').filter(':visible').last()
}
function enterCode(code: string) {
  cy.get('input[autocomplete="one-time-code"]')
    .closest('[role="group"]')
    .find('input')
    .each(($input, index) => {
      cy.wrap($input, { log: false }).type(`{selectall}${code[index]}`, { log: false })
    })
}
// Digita só depois de a página carregar a sessão (hidratada); senão o React apaga o que já foi
// digitado e o e-mail fica cortado.
function login(email: string) {
  cy.intercept('GET', '**/api/auth/session').as('loginSession')
  cy.visit('/pt/login')
  cy.wait('@loginSession')
  cy.get('input[name="email"]').type(email).should('have.value', email)
  cy.get('input[name="password"]').type(password, { log: false })
  cy.get('button')
    .filter(':visible')
    .contains(/^Entrar$/)
    .click()
  cy.location('pathname', { timeout: 90000 }).should('not.include', '/login')
}
// Abre a tela e só segue depois da primeira busca de dados dela: é o sinal de que o React já
// assumiu a página. Antes disso, cliques e digitação se perdem na hidratação.
function open(path: string, firstRequest: string) {
  cy.intercept('GET', firstRequest).as('screenData')
  cy.visit(path)
  cy.wait('@screenData', { timeout: 120000 })
}
function pickTime(time: string) {
  const [hour, minute] = time.split(':')
  cy.get('input[name="scheduledTime"]').click()
  cy.get('[role="menu"][aria-labelledby$="-hour"]').within(() => {
    cy.contains('[role="menuitem"]', new RegExp(`^${hour}$`)).click()
  })
  cy.get('[role="menu"][aria-labelledby$="-minute"]').within(() => {
    cy.contains('[role="menuitem"]', new RegExp(`^${minute}$`)).click()
  })
}
function pdf(name: string) {
  return {
    contents: Cypress.Buffer.from(`%PDF-1.7\n% ${name} ${run}\n%%EOF\n`),
    fileName: name,
    mimeType: 'application/pdf',
  }
}

const describeIsolated =
  Cypress.expose('AUTH_MAILBOX_ENABLED') && Cypress.expose('CONTRACTS_STORAGE_ENABLED')
    ? describe
    : describe.skip

describeIsolated(
  'Jornada completa pelas telas — da imobiliária nova ao fim da locação',
  { defaultCommandTimeout: 20000, pageLoadTimeout: 120000 },
  () => {
    const state: Record<string, string> = {}

    beforeEach(() => cy.viewport(1440, 1000))
    after(() => {
      if (state.tenantId) cy.task('cleanupJourney', [state.tenantId], { log: false })
    })

    it('1. a imobiliária cria a conta pelo formulário e confirma o e-mail com o código', () => {
      cy.intercept('POST', '**/api/register').as('register')
      cy.visit('/pt/register/details?profile=agency')
      cy.get('input[name="fullName"]').type(agency.name)
      cy.get('input[name="companyName"]').type(agency.company)
      cy.get('input[name="email"]').type(agency.email)
      cy.get('input[name="phone"]').type('11988887777')
      cy.get('input[name="cnpj"]').type(documents.agency)
      cy.get('input[name="password"]').type(password, { log: false })
      cy.get('input[name="passwordConfirmation"]').type(password, { log: false })
      cy.get('input[name="acceptTerms"]').check()
      cy.contains('button', 'Criar conta').click()
      cy.wait('@register').then(({ response }) => {
        expect(response?.statusCode).to.eq(201)
        state.tenantId = response?.body.tenantId
      })
      cy.contains('Confirme seu e-mail').should('be.visible')
      cy.task<AuthTestEmail>('readAuthEmail', agency.email, { log: false }).then(({ code }) =>
        enterCode(code),
      )
      cy.contains('button', /^Confirmar$/).click()
      cy.location('pathname', { timeout: 90000 }).should('eq', '/pt/dashboard')
    })

    it('2. convida o corretor pela tela de equipe e ele define a senha pelo link do e-mail', () => {
      login(agency.email)
      open('/pt/dashboard/team', '**/api/team*')
      cy.contains('button', 'Convidar corretor').click()
      dialog().find('input[name="name"]').type(broker.name)
      dialog().find('input[name="email"]').type(broker.email)
      dialog().contains('button', 'Enviar convite').click()
      cy.contains('Convite enviado para ' + broker.email).should('be.visible')
      cy.task<TeamInvitationEmail>('readTeamInvitationEmail', broker.email, { log: false }).then(
        ({ invitationUrl }) => {
          cy.clearAllCookies()
          cy.visit(new URL(invitationUrl).pathname + new URL(invitationUrl).search)
        },
      )
      cy.get('input[name="document"]').type(documents.broker)
      cy.get('input[name="password"]').type(password, { log: false })
      cy.get('input[name="passwordConfirmation"]').type(password, { log: false })
      cy.contains('button', 'Definir senha').click()
      cy.contains('Senha definida!').should('be.visible')
    })

    it('3. cadastra a proprietária no CRM', () => {
      login(agency.email)
      open('/pt/crm/contacts', '**/api/crm/contacts?*')
      cy.contains('button', 'Novo Contato').click()
      dialog().find('input[name="name"]').type(owner.name)
      dialog().find('input[name="email"]').type(owner.email)
      dialog().find('input[name="phone"]').type('11977776666')
      dialog().find('[role="combobox"]').first().click()
      cy.contains('[role="option"]', /^Proprietário$/).click()
      cy.intercept('POST', '**/api/crm/contacts').as('contact')
      dialog()
        .contains('button', /^Salvar$/)
        .click()
      cy.wait('@contact').its('response.statusCode').should('eq', 201)
      cy.contains('Contato criado.').should('be.visible')
    })

    it('4. cadastra o imóvel pelo assistente, com foto real, e publica', () => {
      login(agency.email)
      open('/pt/dashboard/properties/new', '**/api/properties/brokers*')
      cy.intercept('POST', '**/api/properties/media').as('upload')
      cy.intercept('POST', '**/api/properties').as('createProperty')
      cy.intercept('POST', '**/api/properties/*/publish').as('publish')
      cy.contains('label', /^Proprietário$/)
        .invoke('attr', 'for')
        .then((id) => cy.get(`[id="${id}"]`).type(owner.name))
      cy.contains('[role="option"]', owner.name).click()
      cy.contains('label', 'Corretores com acesso')
        .invoke('attr', 'for')
        .then((id) => cy.get(`[id="${id}"]`).click())
      cy.contains('[role="option"]', broker.name).click()
      cy.get('body').type('{esc}')
      cy.get('input[name="title"]').type(propertyTitle)
      cy.get('textarea[name="description"]').type('Dois quartos, varanda e uma vaga.')
      cy.contains('button', 'Próximo').click()
      cy.get('input[name="street"]').type('Rua da Jornada')
      cy.get('input[name="number"]').type('200')
      cy.get('input[name="neighborhood"]').type('Pinheiros')
      cy.get('input[name="city"]').type('São Paulo')
      cy.get('input[name="state"]').parent().find('[role="combobox"]').click()
      cy.contains('li[role="option"]', /^SP$/).click()
      cy.get('input[name="zipCode"]').type('05422000')
      cy.contains('button', 'Próximo').click()
      cy.get('input[name="area"]').clear().type('68')
      cy.contains('button', 'Próximo').click()
      cy.get('input[type="file"]').selectFile('cypress/fixtures/journey-photo.jpg', {
        force: true,
      })
      cy.wait('@upload').its('response.statusCode').should('eq', 201)
      cy.get('img').filter('[src*="/api/properties/media/"]').should('be.visible')
      cy.contains('button', 'Próximo').click()
      cy.get('input[name="mainValue"]').clear().type('3200,00')
      cy.get('textarea[name="negotiationTerm"]').type('Caução de três aluguéis')
      cy.contains('label', 'Exige caução').click()
      cy.contains('button', 'Próximo').click()
      cy.contains('button', 'Salvar rascunho').click()
      cy.wait('@createProperty').then(({ response }) => {
        expect(response?.statusCode).to.eq(201)
        state.propertyId = response?.body.property.id
      })
      cy.contains(propertyTitle).should('be.visible')
      cy.contains('button', /^Publicar$/).click()
      cy.wait('@publish').its('response.body.property.status').should('eq', 'PUBLISHED')
      cy.contains('Disponível').should('be.visible')
    })

    it('5. a interessada encontra o imóvel no site público e envia uma proposta', () => {
      cy.intercept('POST', '**/api/marketplace/properties/*/inquiries').as('inquiry')
      cy.then(() => cy.visit('/pt/properties/' + state.propertyId))
      cy.contains('h1', propertyTitle).should('be.visible')
      cy.get('img').filter(':visible').should('have.length.greaterThan', 0)
      cy.contains('button', 'Enviar proposta').should('be.visible')
      cy.get('body').should(($body) => {
        // Reclica até o diálogo abrir: a página pública vem do servidor e hidrata depois.
        if (!$body.find('[role="dialog"]').length)
          $body.find('button:contains("Enviar proposta")').trigger('click')
        expect($body.find('[role="dialog"]').length).to.be.greaterThan(0)
      })
      dialog().find('input[name="leadName"]').type(renter.name)
      dialog().find('input[name="leadEmail"]').type(renter.email)
      dialog().find('input[name="leadPhone"]').type('(11) 96666-5555')
      dialog().find('input[name="proposedValue"]').clear().type('300000')
      dialog().find('textarea[name="notes"]').type('Posso mudar no começo do mês.')
      dialog().contains('button', 'Enviar').click()
      cy.wait('@inquiry').then(({ response }) => {
        expect(response?.statusCode).to.eq(201)
        state.opportunityId = response?.body.inquiry.id
      })
      cy.contains('Mensagem enviada!').should('be.visible')
    })

    it('6. agenda a visita pela agenda', () => {
      login(agency.email)
      open('/pt/dashboard/agenda', '**/api/agenda/events?*')
      cy.intercept('POST', '**/api/agenda/events').as('event')
      cy.get('button').filter(':visible').contains('Novo Evento').click()
      cy.get('input[name="propertyId"]').type(propertyTitle)
      cy.contains('[role="option"]', propertyTitle).click()
      cy.get('input[name="title"]').clear().type(`Visita ${renter.name}`)
      cy.get('input[name="scheduledDate"]').clear().type(saoPauloDate(nextBusinessDay()))
      // O CI roda o navegador em UTC; 14h UTC = 11h em São Paulo, dentro do horário comercial.
      pickTime('14:00')
      cy.get('input[name="participant"]').type(renter.name)
      cy.get('input[name="phone"]').type('11966665555')
      cy.get('input[name="kind"]').parent().find('[role="combobox"]').click()
      cy.contains('[role="option"]', /^Visita$/).click()
      cy.contains('button', 'Criar evento').click()
      cy.wait('@event').its('response.statusCode').should('eq', 201)
      cy.get('button').filter(':visible').contains(`Visita ${renter.name}`).should('exist')
    })

    it('7. fecha a proposta movendo a oportunidade para a etapa final', () => {
      login(agency.email)
      cy.intercept('PATCH', '**/api/crm/opportunities/*').as('stage')
      cy.then(() =>
        open('/pt/crm/opportunities/' + state.opportunityId, '**/api/crm/opportunities/*'),
      )
      cy.contains(renter.name).should('be.visible')
      cy.contains('button', 'Mover de etapa').click()
      cy.contains('[role="menuitem"]', /^Fechado$/).click()
      dialog().contains('button', 'Confirmar mudança').click()
      cy.wait('@stage').its('response.body.opportunity.status').should('eq', 'ACCEPTED')
    })

    it('8. gera o contrato pelo assistente, anexa o PDF e registra as duas assinaturas', () => {
      login(agency.email)
      cy.intercept('POST', '**/api/contracts').as('createContract')
      open('/pt/dashboard/contracts', '**/api/contracts?*')
      cy.contains('button', /Novo Contrato/i).click()
      cy.get('input[role="combobox"]').type(renter.name)
      cy.contains('[role="option"]', renter.name).click()
      cy.contains('button', 'Próximo passo').click()
      cy.get('input[name="ownerName"]').clear().type(owner.name)
      cy.get('input[name="ownerEmail"]').then(($input) => {
        if (!$input.val()) cy.wrap($input).type(owner.email)
      })
      cy.get('input[name="ownerCpf"]').type(documents.owner)
      cy.get('input[name="tenantCpf"]').type(randomCpf())
      cy.get('input[name="ownerPhone"]').then(($input) => {
        if (!$input.val()) cy.wrap($input).type('11977776666')
      })
      cy.get('input[name="tenantPhone"]').then(($input) => {
        if (!$input.val()) cy.wrap($input).type('11966665555')
      })
      cy.contains('button', 'Próximo passo').click()
      cy.get('input[name="amount"]').clear().type('300000').should('have.value', '3.000,00')
      cy.get('input[name="dueDay"]').type('05')
      const start = new Date()
      start.setMonth(start.getMonth() + 1, 1)
      const end = new Date(start)
      end.setMonth(end.getMonth() + 30)
      const typed = (date: Date) =>
        String(date.getDate()).padStart(2, '0') +
        String(date.getMonth() + 1).padStart(2, '0') +
        date.getFullYear()
      cy.get('input[name="startDate"]').type(typed(start))
      cy.get('input[name="endDate"]').type(typed(end))
      cy.get('input[name="guaranteeType"]').parent().click()
      cy.contains('[role="option"]', /^Caução$/).click()
      cy.get('input[name="adjustmentIndex"]').parent().click()
      cy.contains('[role="option"]', /^IPCA$/).click()
      cy.contains('button', 'Próximo passo').click()
      cy.contains('3.000,00').should('be.visible')
      cy.contains('button', 'Gerar contrato').click()
      cy.wait('@createContract').then(({ response }) => {
        expect(response?.statusCode).to.eq(201)
        state.contractId = response?.body.contract.id
      })
      cy.then(() => {
        cy.intercept('POST', `**/api/contracts/${state.contractId}/documents`).as('document')
        cy.intercept('POST', `**/api/contracts/${state.contractId}/parties/*/sign`).as('sign')
        open('/pt/dashboard/contracts/' + state.contractId, '**/api/contracts/*')
      })
      cy.contains('[role="tab"]', 'Documentos').click()
      cy.get('input[type="file"]').selectFile(pdf('Contrato assinado.pdf'), { force: true })
      cy.contains('button', 'Enviar PDF').click()
      cy.wait('@document').its('response.statusCode').should('eq', 200)
      cy.contains('[role="tab"]', 'Resumo').click()
      for (let signature = 0; signature < 2; signature += 1) {
        cy.contains('button', 'Registrar assinatura manual').first().click()
        dialog().find('[role="combobox"]').click()
        cy.contains('[role="option"]', 'Contrato assinado.pdf').click()
        dialog().contains('button', 'Confirmar registro manual').click()
        cy.wait('@sign').its('response.statusCode').should('eq', 200)
      }
      cy.get('@sign').its('response.body.contract.status').should('eq', 'ACTIVE')
    })

    it('9. registra o pagamento do primeiro aluguel com comprovante', () => {
      login(agency.email)
      cy.intercept('POST', '**/payment').as('payment')
      cy.then(() =>
        cy
          .request({
            url: `/api/auth/session`,
            log: false,
          })
          .then(({ body }) =>
            cy.request({
              url: `/api/financial/charges?contractId=${state.contractId}`,
              headers: { Authorization: `Bearer ${body.accessToken}` },
              log: false,
            }),
          )
          .then(({ body }) => {
            state.chargeId = body.items[0].id
            open('/pt/dashboard/finance/charges/' + state.chargeId, '**/api/financial/charges/*')
          }),
      )
      cy.contains('3.000,00').should('be.visible')
      cy.contains('button', 'Registrar pagamento').click()
      dialog().find('input[name="paymentDate"]').type(saoPauloDate(new Date()))
      dialog().find('input[name="paymentMethod"]').type('PIX')
      dialog().find('input[type="file"]').selectFile(pdf('comprovante-aluguel.pdf'), {
        force: true,
      })
      dialog().contains('button', 'Confirmar pagamento').click()
      cy.wait('@payment').its('response.statusCode').should('eq', 200)
      cy.contains('Pagamento registrado').should('be.visible')
      cy.contains('button', 'Baixar comprovante-aluguel.pdf').should('be.visible')
    })

    it('10. abre um chamado de manutenção e conversa com a equipe', () => {
      login(agency.email)
      open('/pt/dashboard/maintenance', '**/api/maintenance/tickets?*')
      cy.intercept('POST', '**/api/maintenance/tickets').as('ticket')
      cy.contains('button', /Novo Chamado|Novo chamado/).click()
      dialog().find('input[name="title"]').type(ticketTitle)
      dialog()
        .find('textarea[name="description"]')
        .type('A torneira da cozinha não para de pingar.')
      dialog().find('[role="combobox"]').eq(0).click()
      cy.get('[role="option"]').first().click()
      dialog().find('[role="combobox"]').eq(1).click()
      cy.contains('[role="option"]', 'Hidráulica').click()
      cy.contains('button', 'Criar Chamado').click()
      cy.wait('@ticket').then(({ response }) => {
        expect(response?.statusCode).to.eq(201)
        state.ticketId = response?.body.ticket.id
      })
      cy.then(() =>
        open('/pt/dashboard/maintenance/' + state.ticketId, '**/api/maintenance/tickets/*'),
      )
      cy.contains(ticketTitle).should('be.visible')
      cy.get('textarea[name="message"]').type('Hidráulico confirmado para amanhã cedo.')
      cy.contains('button', 'Enviar Mensagem').click()
      cy.contains('Hidráulico confirmado para amanhã cedo.').should('be.visible')
    })

    it('11. encerra a locação pela tela do contrato e confere o que ficou gravado', () => {
      login(agency.email)
      cy.intercept('POST', '**/api/contracts/*/close').as('close')
      cy.then(() => open('/pt/dashboard/contracts/' + state.contractId, '**/api/contracts/*'))
      cy.contains('button', 'Encerrar contrato').click()
      dialog().find('textarea[name="reason"]').type('Fim da locação simulada pelas telas.')
      dialog().contains('button', 'Confirmar').click()
      cy.wait('@close').its('response.body.contract.status').should('eq', 'CLOSED')
      cy.contains('Contrato encerrado').should('be.visible')
      cy.then(() =>
        cy.task<JourneyEvidence>(
          'readJourneyEvidence',
          { tenantId: state.tenantId, contractId: state.contractId, propertyId: state.propertyId },
          { log: false },
        ),
      ).then((evidence) => {
        expect(evidence.tenant?.cnpj).to.eq(documents.agency)
        expect(evidence.userRoles).to.include.members(['OWNER', 'AGENT'])
        expect(evidence.property?.mediaCount).to.eq(1)
        expect(evidence.opportunity?.status).to.eq('ACCEPTED')
        expect(evidence.contract).to.include({ status: 'CLOSED', signatureCount: 2 })
        const rent = evidence.charges.find((charge) => charge.type === 'RECEIVABLE')
        expect(rent).to.include({ status: 'PAID', amount: 3000 })
        expect(evidence.agenda).to.deep.include({ kind: 'VISIT', status: 'CONFIRMED' })
        expect(evidence.maintenance).to.have.length(1)
      })
    })
  },
)
