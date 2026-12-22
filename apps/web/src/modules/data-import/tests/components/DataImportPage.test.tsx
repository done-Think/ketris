import { ThemeProvider } from '@mui/material'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, AxiosHeaders } from 'axios'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { theme } from '@shared/theme/theme'

import { DataImportPage } from '../../components/DataImportPage'

const service = vi.hoisted(() => ({ preview: vi.fn(), commit: vi.fn() }))

vi.mock('../../services/import-service', () => ({ importService: service }))
vi.mock('@shared/hooks/use-query-scope', () => ({
  useQueryScope: () => ({ scope: ['tenant-1', 'owner-1', 'OWNER'] }),
}))

function renderPage() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <ThemeProvider theme={theme}>
        <DataImportPage />
      </ThemeProvider>
    </QueryClientProvider>,
  )
}

function chooseFile(container: HTMLElement) {
  fireEvent.change(container.querySelector('input[type="file"]')!, {
    target: { files: [new File(['Nome;E-mail;Tipo'], 'contatos.csv', { type: 'text/csv' })] },
  })
}

beforeEach(() => vi.clearAllMocks())
afterEach(() => vi.unstubAllGlobals())

describe('DataImportPage', () => {
  it('shows the three steps in the order they must be imported', () => {
    renderPage()

    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      '1. Contatos',
      '2. Imóveis',
      '3. Contratos ativos',
    ])
    expect(screen.getByRole('tabpanel', { name: '1. Contatos' })).toBeVisible()
  })

  it('previews the spreadsheet with the errors of each row by column', async () => {
    service.preview.mockResolvedValue([
      {
        rowNumber: 2,
        data: { name: 'Ana', email: 'ana@example.test', phone: null, type: 'OWNER', notes: null },
        issues: [],
      },
      {
        rowNumber: 3,
        data: null,
        issues: [{ path: 'email', message: 'Informe um e-mail válido.' }],
      },
    ])
    const { container } = renderPage()

    chooseFile(container)

    expect(await screen.findByText('contatos.csv: 1 linha pronta e 1 com erro.')).toBeVisible()
    expect(service.preview).toHaveBeenCalledWith('contacts', expect.any(File))
    const grid = screen.getByRole('grid')
    expect(within(grid).getByText('Ana · ana@example.test')).toBeInTheDocument()
    expect(within(grid).getByText('E-mail: Informe um e-mail válido.')).toBeInTheDocument()
    expect(within(grid).getByText('Com erro')).toBeInTheDocument()
  })

  it('imports the ready rows and offers the errors of the other rows as CSV', async () => {
    service.preview.mockResolvedValue([
      {
        rowNumber: 2,
        data: { name: 'Ana', email: 'ana@example.test', phone: null, type: 'OWNER', notes: null },
        issues: [],
      },
      { rowNumber: 3, data: null, issues: [{ path: 'email', message: 'Informe um e-mail.' }] },
    ])
    service.commit.mockResolvedValue([{ rowNumber: 2, outcome: 'created', issues: [] }])
    const createObjectURL = vi.fn().mockReturnValue('blob:erros')
    vi.stubGlobal(
      'URL',
      Object.assign(class extends URL {}, { createObjectURL, revokeObjectURL: vi.fn() }),
    )
    const { container } = renderPage()

    chooseFile(container)
    fireEvent.click(await screen.findByRole('button', { name: 'Importar 1 linha' }))

    expect(
      await screen.findByText(
        /1 criada, nenhuma já existia e nenhuma falhou\. 1 linha com erro ficou de fora\./,
      ),
    ).toBeVisible()
    expect(service.commit).toHaveBeenCalledWith('contacts', [
      {
        rowNumber: 2,
        name: 'Ana',
        email: 'ana@example.test',
        phone: null,
        type: 'OWNER',
        notes: null,
      },
    ])
    expect(within(screen.getByRole('grid')).getByText('Criada')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Baixar erros (CSV)' }))

    const blob: Blob = createObjectURL.mock.calls[0][0]
    expect(await blob.text()).toBe('Linha;Problemas\r\n3;E-mail: Informe um e-mail.\r\n')
  })

  it('explains a spreadsheet without the template columns', async () => {
    service.preview.mockRejectedValue(
      new AxiosError('422', 'ERR_BAD_REQUEST', undefined, undefined, {
        status: 422,
        statusText: 'Unprocessable Entity',
        headers: {},
        config: { headers: new AxiosHeaders() },
        data: { error: { message: 'Faltam colunas', code: 'SPREADSHEET_COLUMNS_MISSING' } },
      }),
    )
    const { container } = renderPage()

    chooseFile(container)

    expect(
      await screen.findByText(
        'Faltam colunas obrigatórias do modelo. Baixe o modelo e confira os cabeçalhos.',
      ),
    ).toBeVisible()
  })

  it('downloads the template with the headers of the step in the user language', async () => {
    const createObjectURL = vi.fn().mockReturnValue('blob:modelo')
    vi.stubGlobal(
      'URL',
      Object.assign(class extends URL {}, { createObjectURL, revokeObjectURL: vi.fn() }),
    )
    renderPage()

    fireEvent.click(screen.getAllByRole('button', { name: 'Baixar modelo' })[0])

    const blob: Blob = createObjectURL.mock.calls[0][0]
    expect(await blob.text()).toBe('Nome;E-mail;Telefone;Tipo;Observações\r\n')
  })
})
