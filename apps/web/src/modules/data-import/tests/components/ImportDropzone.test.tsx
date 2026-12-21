import { ThemeProvider } from '@mui/material'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { theme } from '@shared/theme/theme'

import { ImportDropzone } from '../../components/ImportDropzone'

function renderDropzone(disabled = false) {
  const onFile = vi.fn()
  const view = render(
    <ThemeProvider theme={theme}>
      <ImportDropzone disabled={disabled} onFile={onFile} />
    </ThemeProvider>,
  )
  return { ...view, onFile }
}

describe('ImportDropzone', () => {
  it('hands over a CSV file', async () => {
    const { container, onFile } = renderDropzone()
    const file = new File(['Nome'], 'contatos.csv', { type: 'text/csv' })

    fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } })

    await waitFor(() => expect(onFile).toHaveBeenCalledWith(file))
  })

  it('refuses a workbook that is not CSV and says what to send', async () => {
    const { container, onFile } = renderDropzone()
    const workbook = new File(['PK'], 'contatos.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })

    fireEvent.change(container.querySelector('input[type="file"]')!, {
      target: { files: [workbook] },
    })

    expect(await screen.findByText('Envie um único arquivo CSV de até 2 MB.')).toBeVisible()
    expect(onFile).not.toHaveBeenCalled()
  })

  it('shows that the spreadsheet is being checked', () => {
    renderDropzone(true)

    expect(screen.getByText('Conferindo a planilha…')).toBeVisible()
  })
})
