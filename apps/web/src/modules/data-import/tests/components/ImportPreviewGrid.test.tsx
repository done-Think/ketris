import { ThemeProvider } from '@mui/material'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { theme } from '@shared/theme/theme'

import { ImportPreviewGrid } from '../../components/ImportPreviewGrid'

function renderGrid(rows: Parameters<typeof ImportPreviewGrid>[0]['rows']) {
  return render(
    <ThemeProvider theme={theme}>
      <ImportPreviewGrid rows={rows} />
    </ThemeProvider>,
  )
}

describe('ImportPreviewGrid', () => {
  it('lists every problem of a row under its spreadsheet line', () => {
    renderGrid([
      {
        id: 4,
        rowNumber: 4,
        status: 'failed',
        record: '',
        issues: ['CPF do locador: Informe um CPF válido.', 'Término: O contrato já terminou.'],
      },
    ])

    expect(screen.getByText('4')).toBeInTheDocument()
    expect(screen.getByText('Não importada')).toBeInTheDocument()
    expect(screen.getByText('CPF do locador: Informe um CPF válido.')).toBeInTheDocument()
    expect(screen.getByText('Término: O contrato já terminou.')).toBeInTheDocument()
  })

  it('says when the spreadsheet has no rows', () => {
    renderGrid([])

    expect(screen.getByText('Nenhuma linha na planilha.')).toBeInTheDocument()
  })
})
