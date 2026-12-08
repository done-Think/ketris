import { enUS, esES, ptBR } from '@mui/material/locale'
import { createTheme } from '@mui/material/styles'
import { enUS as gridEn, esES as gridEs, ptBR as gridPt } from '@mui/x-data-grid/locales'

import { resolveLocale } from '@/i18n/routing'
import { theme } from './theme'

const muiLocales = {
  'pt-BR': { material: ptBR, grid: gridPt },
  'en-US': { material: enUS, grid: gridEn },
  'es-ES': { material: esES, grid: gridEs },
}

export function getLocalizedTheme(locale: string) {
  const messages = muiLocales[resolveLocale(locale)]
  return createTheme(theme, messages.material, messages.grid)
}
