import { randomCpf } from '../../support/journey-data'
import { seedActiveLease, type ActiveLease } from '../../support/journey-seed'
import { dialog, newRun, open, snackbar, uiLogin } from '../../support/journey-ui'

// Each management form refuses missing or invalid data with a message next to the field, keeps
// what was typed, and saves once the data is fixed. Server-side refusals (duplicates) show up too.

const describeIsolated =
  Cypress.expose('AUTH_MAILBOX_ENABLED') && Cypress.expose('CONTRACTS_STORAGE_ENABLED')
    ? describe
    : describe.skip

function expectMessages(messages: (string | RegExp)[]) {
  for (const message of messages) cy.contains(message).should('be.visible')
}

describeIsolated('Formulários — dados inválidos e campos obrigatórios', () => {
  const run = newRun()
  let lease: ActiveLease
  let proposal: ActiveLease

  before(() => {
    seedActiveLease(run, 'Formularios').then((created) => {
      lease = created
    })
    // A second agency with an accepted proposal and no contract yet, for the contract wizard.
    seedActiveLease(`${run}-b`, 'Formcontrato', { stage: 'accepted' }).then((created) => {
      proposal = created
    })
  })
  after(() => {
    const tenants = [lease?.agency.tenantId, proposal?.agency.tenantId].filter(Boolean)
    if (tenants.length) cy.task('cleanupJourney', tenants, { log: false })
  })
  beforeEach(() => {
    cy.viewport(1440, 1000)
  })

  it('1. imóvel: título, descrição e endereço obrigatórios; CEP inexistente e CEP que preenche', () => {
    // The address lookup goes straight from the browser to ViaCEP; answer it locally.
    cy.intercept('GET', 'https://viacep.com.br/ws/12345678/json/', { body: { erro: true } }).as(
      'unknownZip',
    )
    cy.intercept('GET', 'https://viacep.com.br/ws/01310100/json/', {
      fixture: 'viacep-avenida-paulista.json',
    })
    uiLogin(lease.agency.email)
    open('/pt/dashboard/properties/new', '**/api/**')
    cy.contains('button', 'Próximo').click()
    expectMessages(['Informe o título do anúncio', 'Informe uma descrição mais completa'])
    cy.get('input[name="title"]').type('Sala comercial com erros')
    cy.get('textarea[name="description"]').type('Curta')
    cy.contains('button', 'Próximo').click()
    cy.contains('Informe o título do anúncio').should('not.exist')
    cy.contains('Informe uma descrição mais completa').should('be.visible')
    cy.get('textarea[name="description"]').type(' demais para o anúncio.')
    cy.contains('button', 'Próximo').click()

    cy.get('input[name="zipCode"]').should('be.visible')
    cy.contains('button', 'Próximo').click()
    cy.contains(/^Informe o CEP$/).should('be.visible')
    cy.get('input[name="zipCode"]').type('12345678').blur()
    cy.wait('@unknownZip')
    cy.contains(/^Informe o CEP$/).should('not.exist')
    cy.contains('CEP não encontrado. Confira o CEP informado para continuar.').should('be.visible')
    cy.contains('button', 'Próximo').click()
    expectMessages([
      'Informe o endereço',
      'Informe o número',
      'Informe o bairro',
      'Informe a cidade',
      'CEP não encontrado. Confira o CEP informado.',
    ])
    cy.get('input[name="zipCode"]').clear().type('01310100').blur()
    cy.get('input[name="street"]').should('have.value', 'Avenida Paulista')
    cy.get('input[name="neighborhood"]').should('have.value', 'Bela Vista')
    cy.get('input[name="city"]').should('have.value', 'São Paulo')
    cy.get('input[name="state"]').should('have.value', 'SP')
    cy.contains('button', 'Próximo').click()
    cy.contains('Informe o número').should('be.visible')
    cy.get('input[name="number"]').type('1000')
    cy.contains('button', 'Próximo').click()
    cy.get('input[name="area"]').should('be.visible')
    cy.contains('Informe o endereço').should('not.exist')
  })

  it('2. contrato: proposta, CPFs, valor, vencimento e datas inválidos até gerar o contrato', () => {
    const cpf = randomCpf()
    uiLogin(proposal.agency.email)
    open('/pt/dashboard/contracts', '**/api/contracts?*')
    cy.contains('button', /Novo Contrato/i).click()
    cy.contains('button', 'Próximo passo').click()
    cy.contains('Selecione a oportunidade aceita').should('be.visible')
    cy.get('input[role="combobox"]').type(proposal.renter.name)
    cy.contains('[role="option"]', proposal.renter.name).click()
    cy.contains('button', 'Próximo passo').click()

    cy.get('input[name="tenantEmail"]').should('have.value', proposal.renter.email)
    cy.contains('button', 'Próximo passo').click()
    cy.contains('Informe o CPF').should('be.visible')
    cy.get('input[name="ownerCpf"]').type('11111111111')
    cy.get('input[name="tenantCpf"]').type(cpf)
    cy.contains('button', 'Próximo passo').click()
    cy.contains('Informe um CPF válido').should('be.visible')
    cy.get('input[name="ownerCpf"]').clear().type(cpf)
    cy.contains('button', 'Próximo passo').click()
    expectMessages([
      'Locador, locatário e fiador precisam ser pessoas diferentes',
      'Informe o telefone',
    ])
    cy.get('input[name="tenantCpf"]').clear().type(randomCpf())
    cy.get('input[name="ownerPhone"]').type('11977776666')
    cy.contains('button', 'Próximo passo').click()
    cy.get('input[name="amount"]').should('be.visible')
    cy.get('input[name="amount"]').clear()
    cy.get('input[name="dueDay"]').type('32')
    cy.get('input[name="startDate"]').type('01012032')
    cy.get('input[name="endDate"]').type('01012031')
    cy.contains('button', 'Próximo passo').click()
    expectMessages([
      'Informe um valor positivo para o contrato',
      'Informe um dia inteiro de 1 a 31.',
      'O término deve ser posterior ao início.',
      'Selecione a garantia',
      'Selecione o índice de reajuste',
    ])
    cy.get('input[name="amount"]').type('310000').should('have.value', '3.100,00')
    cy.get('input[name="dueDay"]').clear().type('10')
    cy.get('input[name="endDate"]').clear().type('01012034')
    cy.get('input[name="guaranteeType"]').parent().click()
    cy.contains('[role="option"]', /^Caução$/).click()
    cy.get('input[name="adjustmentIndex"]').parent().click()
    cy.contains('[role="option"]', /^IGP-?M$/).click()
    cy.contains('button', 'Próximo passo').click()

    cy.contains('3.100,00').should('be.visible')
    cy.intercept('POST', '**/api/contracts').as('createContract')
    cy.contains('button', 'Gerar contrato').click()
    cy.wait('@createContract').then(({ response }) => {
      expect(response?.statusCode, JSON.stringify(response?.body)).to.eq(201)
      expect(response?.body.contract.amount).to.eq(3100)
      expect(response?.body.contract.dueDay).to.eq(10)
    })
  })

  it('3. contato: nome e e-mail obrigatórios e e-mail já cadastrado', () => {
    uiLogin(lease.agency.email)
    open('/pt/crm/contacts', '**/api/crm/contacts*')
    cy.contains('button', 'Novo Contato').click()
    dialog().contains('button', 'Salvar').click()
    dialog().within(() => expectMessages(['Nome é obrigatório.', 'E-mail inválido.']))
    dialog().find('input[name="name"]').type('Contato Repetido')
    dialog().find('input[name="email"]').type('sem-arroba.example.test')
    dialog().contains('button', 'Salvar').click()
    dialog().contains('E-mail inválido.').should('be.visible')
    cy.intercept('POST', '**/api/crm/contacts').as('createContact')
    dialog().find('input[name="email"]').clear().type(lease.owner.email)
    dialog().contains('button', 'Salvar').click()
    cy.wait('@createContact').its('response.statusCode').should('eq', 409)
    snackbar('Já existe um contato com este e-mail.').should('exist')
    dialog().find('input[name="name"]').should('have.value', 'Contato Repetido')
    dialog().find('input[name="email"]').clear().type(`novo-contato-${run}@journey.example.test`)
    dialog().contains('button', 'Salvar').click()
    cy.wait('@createContact').its('response.statusCode').should('eq', 201)
    snackbar('Contato criado.').should('exist')
  })

  it('4. chamado: contrato, título e relato obrigatórios', () => {
    uiLogin(lease.agency.email)
    open('/pt/dashboard/maintenance', '**/api/maintenance/tickets*')
    cy.contains('button', /Novo Chamado/i).click()
    dialog().contains('button', 'Criar Chamado').click()
    dialog().within(() =>
      expectMessages([
        'Selecione o contrato',
        'Informe o título do chamado',
        'Descreva o problema',
      ]),
    )
    dialog().find('input[name="title"]').type('Torneira pingando')
    dialog().find('textarea[name="description"]').type('A torneira da cozinha não fecha.')
    dialog().find('[role="combobox"]').eq(0).click()
    cy.get('[role="option"]').first().click()
    dialog().find('[role="combobox"]').eq(1).click()
    cy.contains('[role="option"]', 'Hidráulica').click()
    cy.intercept('POST', '**/api/maintenance/tickets').as('createTicket')
    dialog().contains('button', 'Criar Chamado').click()
    cy.wait('@createTicket').its('response.statusCode').should('eq', 201)
    cy.contains('Torneira pingando').should('be.visible')
  })

  it('5. agenda: título, pessoa, telefone, imóvel e duração mínima', () => {
    uiLogin(lease.agency.email)
    open('/pt/dashboard/agenda', '**/api/agenda/**')
    cy.get('button').filter(':visible').contains('Novo Evento').click()
    cy.get('input[name="title"]').clear()
    cy.get('input[name="durationMinutes"]').clear().type('10')
    cy.intercept('POST', '**/api/agenda/events').as('createEvent')
    cy.contains('button', 'Criar evento').click()
    expectMessages([
      'Informe o título do evento',
      'Informe o nome da pessoa',
      'Informe um telefone válido',
      'Selecione o imóvel',
      'Informe ao menos 15 minutos',
    ])
    cy.get('input[name="phone"]').type('1199')
    cy.contains('button', 'Criar evento').click()
    cy.contains('Informe um telefone válido').should('be.visible')
    cy.get('@createEvent.all').should('have.length', 0)
  })

  it('6. cobrança: descrição, valor e vencimento obrigatórios', () => {
    uiLogin(lease.agency.email)
    open('/pt/dashboard/finance/charges', '**/api/financial/charges*')
    cy.contains('button', 'Nova cobrança').click()
    dialog().contains('button', 'Criar cobrança').click()
    dialog().within(() =>
      expectMessages([
        'Informe a descrição',
        'O valor deve ser maior que zero',
        'Informe uma data válida',
      ]),
    )
    dialog().find('input[name="description"]').type('Taxa de vistoria')
    dialog().find('input[name="amount"]').clear().type('15000').should('have.value', '150,00')
    dialog().find('input[name="dueDate"]').type('2031-03-10')
    cy.intercept('POST', '**/api/financial/charges').as('createCharge')
    dialog().contains('button', 'Criar cobrança').click()
    cy.wait('@createCharge').its('response.statusCode').should('eq', 201)
    snackbar('Cobrança criada').should('exist')
    cy.contains('tr', 'Taxa de vistoria').should('contain', '150,00')
  })

  it('7. equipe: convite sem nome, e-mail inválido ou já usado, e meta fora do limite', () => {
    uiLogin(lease.agency.email)
    open('/pt/dashboard/team', '**/api/team*')
    cy.contains('button', 'Convidar corretor').click()
    dialog().contains('button', 'Enviar convite').click()
    dialog().within(() =>
      expectMessages(['Informe o nome do corretor', 'Informe um e-mail válido']),
    )
    dialog().find('input[name="name"]').type('Corretor Repetido')
    dialog().find('input[name="email"]').type(lease.broker.email)
    dialog().contains('button', 'Enviar convite').click()
    snackbar('Este e-mail já está em uso nesta imobiliária').should('exist')
    dialog().contains('button', 'Cancelar').click()

    cy.contains('.broker-card-name', `Corretor ${run}`)
      .closest('.MuiPaper-root')
      .find('button[aria-label="Mais opções"]')
      .click()
    cy.contains('[role="menuitem"]', 'Definir meta mensal').click()
    for (const goal of ['0', '20000', '2.5']) {
      dialog().find('input[type="number"]').clear().type(goal)
      dialog().contains('button', 'Salvar').click()
      dialog().contains('Informe uma meta inteira entre 1 e 10000').should('be.visible')
    }
    dialog().find('input[type="number"]').clear().type('4')
    dialog().contains('button', 'Salvar').click()
    snackbar('Meta mensal atualizada').should('exist')
  })
})
