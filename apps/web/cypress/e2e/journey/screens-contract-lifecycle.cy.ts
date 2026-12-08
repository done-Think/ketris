import { saoPauloDate } from '../../support/journey-data'
import { seedActiveLease, type ActiveLease } from '../../support/journey-seed'
import { api, dialog, newRun, open, snackbar, uiLogin } from '../../support/journey-ui'

// A contract from the first draft to the months of rent, through the screens: cancelling before
// it starts, editing before the signatures, then several months of charges with late payments,
// default, a payment and the yearly adjustment applied to the next rent.

const describeIsolated =
  Cypress.expose('AUTH_MAILBOX_ENABLED') && Cypress.expose('CONTRACTS_STORAGE_ENABLED')
    ? describe
    : describe.skip

const day = 24 * 60 * 60 * 1000
const daysFromNow = (days: number) => saoPauloDate(new Date(Date.now() + days * day))

function openContract(contractId: string) {
  open(`/pt/dashboard/contracts/${contractId}`, '**/api/contracts/*')
  cy.contains('Dados do contrato', { timeout: 60000 }).should('be.visible')
}

function openTab(name: 'Resumo' | 'Pagamentos' | 'Documentos') {
  cy.contains('[role="tab"]', name).click()
  cy.contains('[role="tab"]', name).should('have.attr', 'aria-selected', 'true')
}

function uploadContractPdf(name: string) {
  cy.intercept('POST', '**/api/contracts/*/documents').as('confirmDocument')
  openTab('Documentos')
  // The native input sits behind the "Escolher arquivo" button.
  cy.get('input[type="file"]').selectFile(
    {
      contents: Cypress.Buffer.from(`%PDF-1.7\n% ${name}\n%%EOF\n`),
      fileName: name,
      mimeType: 'application/pdf',
    },
    { force: true },
  )
  cy.contains('button', 'Enviar PDF').click()
  cy.wait('@confirmDocument').its('response.statusCode').should('eq', 200)
}

function registerSignature(documentName: string) {
  cy.intercept('POST', '**/api/contracts/*/parties/*/sign').as('sign')
  cy.contains('button', 'Registrar assinatura manual').first().click()
  dialog().find('[role="combobox"]').click()
  cy.contains('[role="option"]', documentName).click()
  dialog().contains('button', 'Confirmar registro manual').click()
  return cy.wait('@sign')
}

describeIsolated('Contrato até o fim — cancelamento, edição, meses, atraso e reajuste', () => {
  const run = newRun()
  const tenants: string[] = []
  const seed = (label: string, stage: 'draft' | 'active') =>
    seedActiveLease(`${run}-${label.toLowerCase()}`, label, { stage }).then((lease) => {
      tenants.push(lease.agency.tenantId)
      return lease
    })

  after(() => {
    if (tenants.length) cy.task('cleanupJourney', tenants, { log: false })
  })
  beforeEach(() => {
    cy.viewport(1440, 1000)
  })

  it('1. cancela antes da ativação: sem cobranças, imóvel segue anunciado e a proposta fica presa ao contrato cancelado', () => {
    seed('Cancela', 'draft').then((lease) => {
      uiLogin(lease.agency.email)
      openContract(lease.contractId)
      cy.intercept('POST', '**/api/contracts/*/cancel').as('cancel')
      cy.contains('button', 'Cancelar contrato').click()
      dialog().contains('button', 'Confirmar').click()
      dialog().contains('Informe o motivo.').should('be.visible')
      dialog().find('textarea[name="reason"]').type('Locatário desistiu antes de assinar')
      dialog().contains('button', 'Confirmar').click()
      cy.wait('@cancel').then(({ response }) => {
        expect(response?.statusCode).to.eq(200)
        expect(response?.body.contract.status).to.eq('CANCELED')
      })
      cy.contains('Contrato cancelado').should('be.visible')
      cy.contains('button', 'Registrar assinatura manual').should('not.exist')
      openTab('Pagamentos')
      cy.contains('Nenhuma cobrança lançada para este contrato.').should('be.visible')

      // The property was never rented, so it is still on the marketplace.
      cy.visit(`/pt/imoveis/${lease.propertyId}`)
      cy.contains('h1', lease.propertyTitle, { timeout: 60000 }).should('be.visible')

      // Each proposal holds a single contract, even a cancelled one: redoing it needs a new
      // proposal (DTK-361 asks whether that should change).
      api<{ code?: string; error?: { code?: string } }>(
        'POST',
        '/contracts',
        lease.agency.token,
        {
          opportunityId: lease.opportunityId,
          amount: 3000,
          type: 'RESIDENTIAL',
          dueDay: 5,
          startDate: daysFromNow(30),
          endDate: daysFromNow(400),
          adjustmentIndex: 'IPCA',
          guaranteeType: 'DEPOSIT',
          owner: {
            name: lease.owner.name,
            cpf: '52998224725',
            email: lease.owner.email,
            phone: '11977776666',
          },
          tenant: {
            name: lease.renter.name,
            cpf: lease.renter.cpf,
            email: lease.renter.email,
            phone: '11966665555',
          },
        },
        409,
      ).then((body) => {
        expect(JSON.stringify(body)).to.contain('CONTRACT_OPPORTUNITY_ALREADY_HAS_CONTRACT')
      })
    })
  })

  it('2. edita valor e vencimento antes das assinaturas; a edição trava na primeira assinatura', () => {
    seed('Edita', 'draft').then((lease) => {
      uiLogin(lease.agency.email)
      openContract(lease.contractId)
      cy.intercept('PATCH', `**/api/contracts/${lease.contractId}`).as('editContract')
      cy.contains('button', 'Editar').click()
      dialog().find('input[name="amount"]').clear().type('315000').should('have.value', '3.150,00')
      dialog().find('input[name="dueDay"]').clear().type('10')
      dialog().contains('button', 'Salvar alterações').click()
      cy.wait('@editContract').then(({ response }) => {
        expect(response?.statusCode).to.eq(200)
        expect(response?.body.contract.amount).to.eq(3150)
        expect(response?.body.contract.dueDay).to.eq(10)
      })
      cy.contains('3.150,00').should('be.visible')

      uploadContractPdf('Contrato-assinado.pdf')
      openTab('Resumo')
      registerSignature('Contrato-assinado.pdf').its('response.statusCode').should('eq', 200)
      cy.contains('button', 'Editar').should('not.exist')
      registerSignature('Contrato-assinado.pdf')
        .its('response.body.contract.status')
        .should('eq', 'ACTIVE')

      openTab('Pagamentos')
      cy.contains('3.150,00', { timeout: 30000 }).should('be.visible')
      cy.contains(/Vence em \d{2}\/\d{2}\/\d{4}/).should('contain', '10/')
      open(`/pt/dashboard/properties/${lease.propertyId}`, '**/api/properties/*')
      cy.contains('Alugado').should('be.visible')
      cy.contains('button', /^Publicar$/).should('not.exist')
    })
  })

  it('3. vários meses: atraso, inadimplência, pagamento em atraso e reajuste registrado no contrato', () => {
    seed('Meses', 'active').then((lease: ActiveLease) => {
      const charges: Record<'late' | 'lastMonth' | 'next' | 'afterNext', string> = {
        late: '',
        lastMonth: '',
        next: '',
        afterNext: '',
      }
      const dueDates = { late: -40, lastMonth: -10, next: 50, afterNext: 80 }
      for (const [key, offset] of Object.entries(dueDates) as [keyof typeof charges, number][])
        api<{ charge: { id: string } }>(
          'POST',
          '/financial/charges',
          lease.agency.token,
          {
            contractId: lease.contractId,
            type: 'RECEIVABLE',
            amount: 3000,
            dueDate: daysFromNow(offset),
            status: 'PENDING',
          },
          201,
        ).then(({ charge }) => {
          charges[key] = charge.id
        })

      uiLogin(lease.agency.email)
      openContract(lease.contractId)
      cy.contains(/2 cobranças atrasadas, somando R\$\s?6\.000,00/).should('be.visible')
      openTab('Pagamentos')
      cy.get('section[aria-label]').should('have.length.at.least', 4)
      cy.contains('section', 'Atrasado').should('exist')
      cy.contains('section', 'A vencer').should('exist')

      open('/pt/dashboard/finance/charges', '**/api/financial/charges*')
      cy.contains('p', /^Em atraso$/)
        .next()
        .should('contain', '6.000,00')
      cy.contains('button', /Atrasada/).click()
      cy.get('tbody tr').should('have.length', 2)

      // The renter pays the oldest late rent today.
      cy.then(() => open(`/pt/dashboard/finance/charges/${charges.late}`, '**/api/financial/**'))
      cy.intercept('POST', '**/payment').as('payment')
      cy.contains('button', 'Registrar pagamento').click()
      dialog().find('input[name="paymentDate"]').type(daysFromNow(0))
      dialog().find('input[name="paymentMethod"]').type('PIX')
      dialog().contains('button', 'Confirmar pagamento').click()
      cy.wait('@payment').its('response.statusCode').should('eq', 200)
      snackbar('Pagamento registrado').should('exist')
      openContract(lease.contractId)
      cy.contains(/1 cobrança atrasada, somando R\$\s?3\.000,00/).should('be.visible')

      // Yearly adjustment (IPCA 4,62%) decided by the agency and registered on the contract: only
      // the pending rent due from the effective date on changes, and every party is told by e-mail.
      openContract(lease.contractId)
      cy.intercept('POST', `**/api/contracts/${lease.contractId}/rent-adjustment`).as('adjustRent')
      cy.contains('button', 'Reajustar aluguel').click()
      dialog().find('input[name="amount"]').clear().type('313860').should('have.value', '3.138,60')
      dialog().find('input[name="effectiveFrom"]').type(daysFromNow(60))
      dialog().contains('button', 'Registrar reajuste').click()
      cy.wait('@adjustRent').then(({ response }) => {
        expect(response?.statusCode).to.eq(200)
        expect(response?.body.contract.amount).to.eq(3138.6)
        expect(response?.body.adjustedCharges).to.be.greaterThan(0)
      })
      cy.then(() => {
        api<{ charge: { amount: number } }>(
          'GET',
          `/financial/charges/${charges.afterNext}`,
          lease.agency.token,
        )
          .its('charge.amount')
          .should('eq', 3138.6)
        api<{ charge: { amount: number } }>(
          'GET',
          `/financial/charges/${charges.next}`,
          lease.agency.token,
        )
          .its('charge.amount')
          .should('eq', 3000)
      })
      openContract(lease.contractId)
      cy.contains('3.138,60').should('be.visible')

      // The property owner sees the late rent on the contract too.
      cy.clearAllCookies()
      uiLogin(lease.owner.email, undefined, 'pt', { confirmEmail: true })
      openContract(lease.contractId)
      cy.contains(/1 cobrança atrasada, somando R\$\s?3\.000,00/).should('be.visible')
    })
  })
})
