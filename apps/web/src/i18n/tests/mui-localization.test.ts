import { describe, expect, it } from 'vitest'

import { getLocalizedTheme } from '@shared/theme/localized-theme'
import { theme } from '@shared/theme/theme'

describe('localized Material UI defaults', () => {
  it.each([
    ['pt-BR', 'Nenhuma linha'],
    ['en-US', 'No rows'],
    ['es-ES', 'Sin filas'],
  ])('localizes grid text for %s while preserving the base palette', (locale, noRowsLabel) => {
    const localized = getLocalizedTheme(locale)
    expect(localized).toMatchObject({
      palette: { primary: { main: theme.palette.primary.main } },
      components: { MuiDataGrid: { defaultProps: { localeText: { noRowsLabel } } } },
    })
  })
})
