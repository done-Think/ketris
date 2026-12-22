import { afterEach, describe, expect, it, vi } from 'vitest'

import { downloadFile } from '../../utils/download-file'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('downloadFile', () => {
  it('saves the file under the given name and releases the temporary link', () => {
    const file = new Blob(['%PDF-'])
    const revokeObjectURL = vi.fn()
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:file'), revokeObjectURL }),
    )
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    downloadFile(file, 'informe-rendimentos-2026.pdf')

    const link = click.mock.contexts[0] as HTMLAnchorElement
    expect(URL.createObjectURL).toHaveBeenCalledWith(file)
    expect(link.href).toBe('blob:file')
    expect(link.download).toBe('informe-rendimentos-2026.pdf')
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:file')
  })
})
