import { waitForHydration } from '../../support/hydration'
import type {
  MaintenanceEvidence,
  MaintenanceFixtureResult,
} from '../../types/maintenance-fixtures'
const password = 'maintenance-local-e2e-password-123'
let fixture: MaintenanceFixtureResult | null = null
beforeEach(() => cy.viewport(1440, 1000))
afterEach(() => {
  if (fixture) cy.task('cleanupMaintenanceFixtures', fixture.tenantIds)
  fixture = null
})
const crcTable = Array.from({ length: 256 }, (_, value) => {
  let crc = value
  for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1
  return crc >>> 0
})
function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}
function pngChunk(type: string, data: Uint8Array) {
  const chunk = new Uint8Array(12 + data.length)
  const view = new DataView(chunk.buffer)
  view.setUint32(0, data.length)
  chunk.set(
    Array.from(type, (letter) => letter.charCodeAt(0)),
    4,
  )
  chunk.set(data, 8)
  view.setUint32(8 + data.length, crc32(chunk.subarray(4, 8 + data.length)))
  return chunk
}
function pngWithFillerChunks(base64Png: string, totalSize: number) {
  const png = Uint8Array.from(atob(base64Png), (letter) => letter.charCodeAt(0))
  const endChunkStart = png.length - 12
  const fillerSize = totalSize - png.length
  const chunkCount = Math.ceil(fillerSize / (1024 * 1024 + 12))
  const dataSize = fillerSize - 12 * chunkCount
  const chunks = Array.from({ length: chunkCount }, (_, index) =>
    pngChunk(
      'prVt',
      new Uint8Array(Math.floor(dataSize / chunkCount) + (index === 0 ? dataSize % chunkCount : 0)),
    ),
  )
  const file = new Uint8Array(totalSize)
  let offset = 0
  for (const part of [png.subarray(0, endChunkStart), ...chunks, png.subarray(endChunkStart)]) {
    file.set(part, offset)
    offset += part.length
  }
  return file
}
function setup(renter = false) {
  cy.task<MaintenanceFixtureResult>('seedMaintenanceFixtures', {
    suffix: Date.now() + '-' + Math.floor(Math.random() * 10000),
    password,
  }).then((result) => {
    fixture = result
    cy.visit('/pt/login')
    waitForHydration('input[name="email"]')
    cy.get('input[name="email"]').type(renter ? result.renterEmail : result.ownerEmail)
    cy.get('input[name="password"]').type(password, { log: false })
    cy.get('button')
      .filter(':visible')
      .contains(/^Entrar$/)
      .click()
    cy.location('pathname', { timeout: 90000 }).should('not.include', '/login')
  })
}
function detail() {
  cy.then(() => cy.visit('/pt/dashboard/maintenance/' + fixture!.ticketId))
}
function confirm() {
  cy.get('[role="dialog"]')
    .contains('button', /^Confirmar$/)
    .click()
}

describe('Maintenance real workflows', () => {
  it('gerencia o catálogo sem alterar os dados já atribuídos ao chamado', () => {
    setup()
    cy.visit('/pt/dashboard/maintenance')
    cy.contains('button', 'Prestadores da imobiliária').click()
    cy.contains('button', 'Cadastrar prestador').click()
    cy.get('[role="dialog"]').last().find('input[name="name"]').type('Prestador original E2E')
    cy.intercept('POST', '**/api/maintenance/providers').as('providerCreate')
    cy.get('[role="dialog"]')
      .last()
      .contains('button', /^Salvar$/)
      .click()
    cy.wait('@providerCreate').its('response.statusCode').should('eq', 201)
    cy.contains('button', /^Fechar$/).click()
    detail()
    cy.contains('button', 'Definir prestador').click()
    cy.get('[role="dialog"] input[role="combobox"]').type('Prestador original')
    cy.contains('[role="option"]', 'Prestador original E2E').click()
    cy.intercept('POST', '**/actions').as('providerAssign')
    confirm()
    cy.wait('@providerAssign').its('response.statusCode').should('eq', 200)
    cy.visit('/pt/dashboard/maintenance')
    cy.contains('button', 'Prestadores da imobiliária').click()
    cy.contains('button', /^Editar$/).click()
    cy.get('[role="dialog"]')
      .last()
      .find('input[name="name"]')
      .clear()
      .type('Prestador atualizado E2E')
    cy.intercept('PATCH', '**/api/maintenance/providers/*').as('providerUpdate')
    cy.get('[role="dialog"]')
      .last()
      .contains('button', /^Salvar$/)
      .click()
    cy.wait('@providerUpdate').its('response.statusCode').should('eq', 200)
    cy.contains('button', 'Inativar').click()
    cy.wait('@providerUpdate').its('response.body.provider.active').should('eq', false)
    cy.contains('label', 'Incluir inativos').click()
    cy.contains('Prestador atualizado E2E').should('be.visible')
    cy.then(() => cy.task<MaintenanceEvidence>('readMaintenanceEvidence', fixture!.ticketId)).then(
      (result) => {
        expect(result.providerName).to.eq('Prestador original E2E')
        expect(result.providerId).to.be.a('string')
      },
    )
    cy.contains('button', 'Reativar').click()
    cy.wait('@providerUpdate').its('response.body.provider.active').should('eq', true)
  })

  it('pagina no servidor, mantém contagens globais e cadastra pelo contrato sem propertyId redundante', () => {
    setup()
    cy.intercept('GET', '**/api/maintenance/tickets?*').as('tickets')
    cy.visit('/pt/dashboard/maintenance')
    cy.wait('@tickets').then(({ response }) => {
      expect(response?.body.items).to.have.length(5)
      expect(response?.body.summary.totalCount).to.eq(6)
      expect(response?.body.summary.urgentCount).to.eq(1)
    })
    cy.get('button[aria-label="Ir para a próxima página"]').filter(':visible').click()
    cy.wait('@tickets').then(({ request, response }) => {
      expect(request.url).to.include('page=2')
      expect(response?.body.items).to.have.length(1)
      expect(response?.body.summary.totalCount).to.eq(6)
    })
    cy.get('[role="combobox"][aria-label="Filtrar por categoria"]')
      .filter(':visible')
      .should('contain.text', 'Filtrar por categoria')
      .click()
    cy.contains('[role="option"]', 'Elétrica').click()
    cy.wait('@tickets').then(({ request, response }) => {
      expect(request.url).to.include('category=ELECTRICAL')
      expect(request.url).to.include('page=1')
      expect(response?.body.items).to.have.length(0)
      expect(response?.body.summary.totalCount).to.eq(6)
    })
    cy.get('[role="combobox"][aria-label="Filtrar por categoria"]')
      .filter(':visible')
      .should('contain.text', 'Elétrica')
      .click()
    cy.contains('[role="option"]', 'Todas as categorias').click()
    cy.get('[role="combobox"][aria-label="Filtrar por categoria"]')
      .filter(':visible')
      .should('contain.text', 'Filtrar por categoria')
    cy.get('tbody tr').should('have.length', 5)
    cy.contains('button', /Novo Chamado|Novo chamado/).click()
    cy.get('[role="dialog"] input[name="title"]').type('Novo chamado real')
    cy.get('[role="dialog"] textarea[name="description"]').type('Relato real do problema')
    cy.get('[role="dialog"] [role="combobox"]').eq(0).click()
    cy.contains('[role="option"]', 'MNT-E2E-001').click()
    cy.get('[role="dialog"] [role="combobox"]').eq(1).click()
    cy.contains('[role="option"]', 'Hidráulica').click()
    cy.intercept('POST', '**/api/maintenance/tickets').as('create')
    cy.contains('button', 'Criar Chamado').click()
    cy.wait('@create').then(({ request, response }) => {
      expect(response?.statusCode).to.eq(201)
      expect(request.body.category).to.eq('PLUMBING')
      expect(request.body).not.to.have.property('propertyId')
    })
  })
  it('deixa prestador e data com a imobiliária e permite ao locatário compartilhado enviar 8 MB privados e finalizar', () => {
    setup(true)
    detail()
    cy.contains('button', 'Finalizar chamado').should('be.visible')
    cy.contains('button', 'Definir prestador').should('not.exist')
    cy.get('input[name="scheduledDate"]').should('be.disabled')
    cy.contains('button', 'Salvar data').should('be.disabled')
    cy.intercept('POST', '**/attachments/upload').as('prepareUpload')
    cy.intercept('POST', '**/attachments/complete').as('completeUpload')
    let original!: ReturnType<typeof pngWithFillerChunks>
    cy.window().then((win) => {
      const bytes = pngWithFillerChunks(
        'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEklEQVQImWOQqzghV3GCAUIBACOuBXkyPgc+AAAAAElFTkSuQmCC',
        8 * 1024 * 1024,
      )
      original = bytes
      const transfer = new win.DataTransfer()
      transfer.items.add(new win.File([bytes], 'repair-8mb.png', { type: 'image/png' }))
      const input = win.document.querySelector<HTMLInputElement>('input[type="file"]')!
      input.files = transfer.files
      input.dispatchEvent(new win.Event('change', { bubbles: true }))
    })
    const expectSanitizedAttachment = (url: string) =>
      cy.request({ url, followRedirect: false }).then((result) => {
        expect(result.status).to.eq(302)
        expect(result.headers['cache-control']).to.eq('private, no-store')
        cy.window().then(async (win) => {
          const image = await win.fetch(String(result.headers.location))
          expect(image.status).to.eq(200)
          expect(image.headers.get('content-type')).to.eq('image/webp')
          const stored = new Uint8Array(await image.arrayBuffer())
          expect(stored.byteLength).to.be.lessThan(8 * 1024 * 1024)
          expect(String.fromCharCode(...stored.subarray(8, 12))).to.eq('WEBP')
        })
      })
    cy.wait('@prepareUpload').then(({ response: prepared }) => {
      const upload: { url: string; headers: Record<string, string> } = prepared!.body.upload
      cy.wait('@completeUpload', { timeout: 45000 }).then(({ response }) => {
        expect(response?.statusCode).to.eq(201)
        const url: string = response!.body.attachment.url
        expect(url).to.match(/\/clean\/[^/]+-repair-8mb\.webp$/)
        expectSanitizedAttachment(url)
        cy.window().then(async (win) => {
          expect((await win.fetch(upload.url, { method: 'HEAD' })).status).to.eq(404)
          const replay = await win.fetch(upload.url, {
            method: 'PUT',
            headers: upload.headers,
            body: new win.Blob([original]),
          })
          expect(replay.status).to.eq(200)
        })
        expectSanitizedAttachment(url)
      })
    })
    cy.get('textarea[name="message"]').type('Prestador confirmou a visita, sem dados fictícios.')
    cy.contains('button', 'Enviar Mensagem').click()
    cy.contains('Prestador confirmou a visita, sem dados fictícios.').should('be.visible')
    cy.intercept('POST', '**/actions').as('action')
    cy.contains('button', 'Finalizar chamado').click()
    confirm()
    cy.wait('@action').its('response.body.ticket.status').should('eq', 'RESOLVED')
    cy.then(() => cy.task<MaintenanceEvidence>('readMaintenanceEvidence', fixture!.ticketId)).then(
      (result) => {
        expect(result.attachmentCount).to.eq(1)
        expect(result.uploadId).to.be.a('string')
        expect(result.status).to.eq('RESOLVED')
      },
    )
  })
})
