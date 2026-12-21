const password = 'data-import-e2e-password-123'
const databaseTest =
  Cypress.expose('DATABASE_AVAILABLE') || Cypress.expose('AUTH_MAILBOX_ENABLED') ? it : it.skip
let tenantId: string | null = null

function login(email: string) {
  cy.visit('/pt/login')
  cy.get('input[name="email"]').type(email)
  cy.get('input[name="password"]').type(password, { log: false })
  cy.contains('button', 'Entrar').click()
  cy.location('pathname', { timeout: 90000 }).should('not.include', '/login')
}

function panel() {
  return cy.get('[role="tabpanel"]').filter(':visible')
}

function importStep(tab: string, fileName: string, lines: string[], ready: number) {
  cy.contains('[role="tab"]', tab).click()
  panel()
    .find('input[type="file"]')
    .selectFile(
      { contents: Cypress.Buffer.from(lines.join('\r\n')), fileName, mimeType: 'text/csv' },
      { force: true },
    )
  panel()
    .contains('button', ready === 1 ? 'Importar 1 linha' : `Importar ${ready} linhas`)
    .click()
  panel().contains(ready === 1 ? '1 criada' : `${ready} criadas`, { timeout: 60000 })
}

afterEach(() => {
  if (tenantId) cy.task('cleanupImportTenant', tenantId)
  tenantId = null
})

describe('Importação de planilhas', () => {
  databaseTest('importa contatos, imóveis e um contrato ativo e aponta a linha com erro', () => {
    const suffix = Date.now() + '-' + Math.floor(Math.random() * 10000)
    const email = `import-${suffix}@example.test`
    const ownerEmail = `dono-${suffix}@example.test`
    cy.viewport(1440, 1000)
    cy.task<string>('seedAuthUser', { email, password, tenantSlug: `e2e-import-${suffix}` }).then(
      (id) => {
        tenantId = id
      },
    )
    login(email)
    cy.visit('/pt/dashboard/import')
    cy.contains('h1', 'Importar dados').should('be.visible')
    cy.screenshot('importacao-1-inicio')

    importStep(
      '1. Contatos',
      'contatos.csv',
      [
        'Nome;E-mail;Telefone;Tipo;Observações',
        `Ana Dona;${ownerEmail};(35) 99999-0000;Proprietário;`,
        'Sem e-mail;;;Inquilino;',
      ],
      1,
    )
    panel().contains('E-mail: ').should('be.visible')
    panel().contains('button', 'Baixar erros (CSV)').should('be.visible')
    cy.screenshot('importacao-2-contatos')

    importStep(
      '2. Imóveis',
      'imoveis.csv',
      [
        'Código;Título;Finalidade;Tipo;Valor;Rua;Número;Bairro;Cidade;UF;CEP;E-mail do proprietário',
        `IMV-${suffix};Apto centro;Aluguel;Apartamento;2.500,00;Rua A;10;Centro;Pouso Alegre;MG;37550-000;${ownerEmail}`,
      ],
      1,
    )
    cy.screenshot('importacao-3-imoveis')

    importStep(
      '3. Contratos ativos',
      'contratos.csv',
      [
        'Código do contrato;Código do imóvel;Tipo;Valor do aluguel;Dia de vencimento;Início;' +
          'Término;Índice de reajuste;Garantia;Nome do locador;CPF do locador;E-mail do locador;' +
          'Nome do locatário;CPF do locatário;E-mail do locatário',
        `CTR-${suffix};IMV-${suffix};Residencial;2.500,00;10;01/03/2025;28/02/2030;IGP-M;Caução;` +
          'Ana Dona;529.982.247-25;ana@example.test;Rui Locatário;111.444.777-35;rui@example.test',
      ],
      1,
    )
    cy.screenshot('importacao-4-contratos')

    cy.visit('/pt/dashboard/contracts')
    cy.contains('Rui Locatário', { timeout: 30000 }).should('be.visible')
    cy.screenshot('importacao-5-contrato-na-lista')
  })
})

export {}
