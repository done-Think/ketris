import type {
  ContractEvidenceResult,
  ContractFixtureSeedResult,
} from '../../types/contracts-fixtures'

const password = 'contracts-local-e2e-password-123'
function login(email: string) {
  cy.visit('/pt/login')
  cy.get('input[name="email"]').type(email)
  cy.get('input[name="password"]').type(password, { log: false })
  cy.get('button')
    .filter(':visible')
    .contains(/^Entrar$/)
    .click()
  cy.location('pathname', { timeout: 90000 }).should('not.include', '/login')
}
function createContract(data: ContractFixtureSeedResult) {
  cy.intercept('POST', '**/api/contracts').as('createContract')
  cy.visit('/pt/dashboard/contracts')
  cy.contains('button', /Novo Contrato/i).click()
  cy.get('input[role="combobox"]').type(data.leadName)
  cy.contains('[role="option"]', data.leadName).click()
  cy.contains('button', 'Próximo passo').click()
  cy.get('input[name="ownerName"]').should('have.value', data.ownerName)
  cy.get('input[name="tenantEmail"]').should('have.value', data.renterEmail)
  cy.get('input[name="ownerCpf"]').type('52998224725')
  cy.get('input[name="tenantCpf"]').type('98765432100')
  cy.contains('button', 'Próximo passo').click()
  cy.get('input[name="amount"]').clear().type('230045').should('have.value', '2.300,45')
  cy.get('input[name="dueDay"]').type('05')
  cy.get('input[name="startDate"]').type('01012031')
  cy.get('input[name="endDate"]').type('01012032')
  cy.get('input[name="guaranteeType"]').parent().click()
  cy.contains('[role="option"]', /^Caução$/).click()
  cy.get('input[name="adjustmentIndex"]').parent().click()
  cy.contains('[role="option"]', /^IPCA$/).click()
  cy.contains('button', 'Próximo passo').click()
  cy.contains('2.300,45').should('be.visible')
  cy.contains('button', 'Gerar contrato').click()
  return cy.wait('@createContract').then(({ response }) => {
    expect(response?.statusCode).to.eq(201)
    expect(response?.body.contract.amount).to.eq(2300.45)
    return response?.body.contract.id as string
  })
}
function openTab(name: 'Resumo' | 'Documentos') {
  cy.contains('[role="tab"]', name).click()
  cy.contains('[role="tab"]', name).should('have.attr', 'aria-selected', 'true')
}
function upload(name: string) {
  cy.intercept('POST', '**/api/contracts/*/documents').as('confirmDocument')
  cy.contains('button', 'Escolher arquivo').should('be.visible')
  // O input nativo fica oculto atrás do botão "Escolher arquivo"; o Cypress precisa de force.
  cy.get('input[type="file"]').selectFile(
    {
      contents: Cypress.Buffer.from('%PDF-1.7\n' + name + '\n%%EOF'),
      fileName: name,
      mimeType: 'application/pdf',
    },
    { force: true },
  )
  cy.contains(name).should('be.visible')
  cy.contains('button', 'Enviar PDF').click()
  cy.wait('@confirmDocument').then(({ response }) => {
    expect(response?.statusCode).to.eq(200)
    expect(response?.body.document.sha256).to.match(/^[a-f0-9]{64}$/)
    expect(response?.body.document.canDownload).to.eq(true)
    expect(response?.body.document).not.to.have.property('objectKey')
  })
}
function registerSignature() {
  cy.contains('button', 'Registrar assinatura manual').click()
  cy.get('[role="dialog"]').within(() => {
    cy.contains('Este é um registro manual').should('be.visible')
    cy.get('[role="combobox"]').click()
  })
  cy.contains('[role="option"]', 'Atualizado.pdf').click()
  cy.get('[role="dialog"]').contains('button', 'Confirmar registro manual').click()
  return cy.wait('@signContract')
}

describe('Contracts: real flows with private documents', () => {
  let fixtures: ContractFixtureSeedResult | undefined
  beforeEach(() => {
    cy.task<ContractFixtureSeedResult>(
      'seedContractFixtures',
      {
        suffix: Date.now() + '-' + Math.random().toString(36).slice(2, 8),
        password,
      },
      { log: false },
    ).then((data) => {
      fixtures = data
    })
  })
  afterEach(() => {
    if (fixtures) cy.task('cleanupContractFixtures', fixtures.tenantIds, { log: false })
    fixtures = undefined
  })

  it('creates, edits, requires an updated PDF, records manual signatures and closes while keeping the financial records', () => {
    const data = fixtures!
    expect(Cypress.expose('CONTRACTS_STORAGE_ENABLED')).to.eq(true)
    cy.viewport(1440, 1000)
    login(data.ownerEmail)
    cy.visit('/pt/dashboard/properties/' + data.propertyId)
    cy.contains('Participantes').should('not.exist')
    cy.contains('button', /^Valores$/).click()
    cy.contains('TAXA DE ADMINISTRAÇÃO').should('not.exist')
    cy.contains('GARANTIA').should('not.exist')
    cy.contains('ÚLTIMO AJUSTE').should('not.exist')
    createContract(data).then((contractId) => {
      cy.intercept('PATCH', '**/api/contracts/' + contractId).as('editContract')
      cy.intercept('POST', '**/api/contracts/' + contractId + '/parties/*/sign').as('signContract')
      cy.intercept('POST', '**/api/contracts/' + contractId + '/close').as('closeContract')
      cy.visit('/pt/dashboard/contracts/' + contractId)
      cy.contains('Dados do contrato').should('be.visible')
      openTab('Documentos')
      upload('Original.pdf')
      cy.contains('button', 'Editar').click()
      cy.get('[role="dialog"]')
        .find('input[name="amount"]')
        .clear()
        .type('180025')
        .should('have.value', '1.800,25')
      cy.get('[role="dialog"]').contains('button', 'Salvar alterações').click()
      cy.wait('@editContract').its('response.body.contract.dataRevision').should('eq', 1)
      cy.contains('Versão anterior: envie um novo PDF').should('be.visible')
      openTab('Resumo')
      cy.contains('button', 'Registrar assinatura manual').first().click()
      cy.get('[role="dialog"]').contains('Envie um PDF para a revisão atual').should('be.visible')
      cy.get('[role="dialog"]')
        .contains('button', 'Confirmar registro manual')
        .should('be.disabled')
      cy.get('[role="dialog"]').contains('button', 'Voltar').click()
      openTab('Documentos')
      upload('Atualizado.pdf')
      openTab('Resumo')
      registerSignature().its('response.statusCode').should('eq', 200)
      cy.contains('button', 'Editar').should('not.exist')
      registerSignature().its('response.body.contract.status').should('eq', 'ACTIVE')
      cy.contains('Registro manual').should('be.visible')
      cy.visit('/pt/dashboard/properties/' + data.propertyId)
      cy.contains('Participantes').should('be.visible')
      cy.contains(data.ownerName).should('be.visible')
      cy.contains(data.leadName).should('be.visible')
      cy.visit('/pt/dashboard/contracts/' + contractId)
      cy.contains('button', 'Encerrar contrato').click()
      cy.get('[role="dialog"]').find('textarea[name="reason"]').type('Locação concluída no teste')
      cy.get('[role="dialog"]').contains('button', 'Confirmar').click()
      cy.wait('@closeContract').its('response.body.contract.status').should('eq', 'CLOSED')
      cy.contains('Contrato encerrado').should('be.visible')
      cy.visit('/pt/dashboard/properties/' + data.propertyId)
      cy.contains('Participantes').should('not.exist')
      cy.contains(data.leadName).should('not.exist')
      cy.task<ContractEvidenceResult>('readContractEvidence', contractId, { log: false }).then(
        (result) => {
          expect(result).to.include({
            status: 'CLOSED',
            propertyStatus: 'INACTIVE',
            chargeCount: 12,
            protectedCpfs: true,
          })
          expect(result.signatures).to.have.length(2)
          result.signatures.forEach((signature) => {
            expect(signature.method).to.eq('MANUAL')
            expect(signature.author).to.eq(data.ownerId)
            expect(signature.hash).to.match(/^[a-f0-9]{64}$/)
          })
          expect(result.actions).to.include.members([
            'CREATED',
            'UPDATED',
            'DOCUMENT_UPLOADED',
            'MANUAL_SIGNATURE_REGISTERED',
            'CLOSED',
          ])
        },
      )
    })
  })

  it('paginates on the server and cancels a contract that is not active yet with a required reason', () => {
    const data = fixtures!
    cy.intercept('GET', '**/api/contracts?*', (request) => {
      if (Number(request.query.page) === 2) request.alias = 'contractsPage2'
    })
    login(data.ownerEmail)
    cy.visit('/pt/dashboard/contracts')
    cy.get('button[aria-label="Próxima página"]').click()
    cy.wait('@contractsPage2').then(({ response }) => {
      expect(response?.body.items).to.have.length(5)
      expect(response?.body.totalCount).to.eq(26)
      expect(response?.body.summary.total).to.eq(26)
    })
    createContract(data).then((contractId) => {
      cy.intercept('POST', '**/api/contracts/' + contractId + '/cancel').as('cancelContract')
      cy.visit('/pt/dashboard/contracts/' + contractId)
      cy.contains('button', 'Cancelar contrato').click()
      cy.get('[role="dialog"]').contains('button', 'Confirmar').click()
      cy.contains('Informe o motivo.').should('be.visible')
      cy.get('[role="dialog"]').find('textarea[name="reason"]').type('Proposta cancelada')
      cy.get('[role="dialog"]').contains('button', 'Confirmar').click()
      cy.wait('@cancelContract').then(({ response }) => {
        expect(response?.statusCode).to.eq(200)
        expect(response?.body.contract.status).to.eq('CANCELED')
        expect(response?.body.contract.cancellationReason).to.eq('Proposta cancelada')
      })
      cy.contains('Contrato cancelado').should('be.visible')
      cy.contains('button', 'Registrar assinatura manual').should('not.exist')
      cy.task<ContractEvidenceResult>('readContractEvidence', contractId, { log: false })
        .its('chargeCount')
        .should('eq', 0)
    })
  })
})
