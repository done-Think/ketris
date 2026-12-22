import type { SxProps, Theme } from '@mui/material'
import { brand, maintenanceColor } from '@shared/theme/tokens'

import type { MaintenanceProviderRatingTone } from '../types/maintenance-review'

const toneColors: Record<MaintenanceProviderRatingTone, { bgcolor: string; color: string }> = {
  alert: { bgcolor: maintenanceColor.errorBackground, color: maintenanceColor.errorText },
  rated: { bgcolor: maintenanceColor.infoBackground, color: maintenanceColor.infoText },
  unrated: { bgcolor: maintenanceColor.neutralBackground, color: brand.neutral[600] },
}

export function avatarSx(
  tone: MaintenanceProviderRatingTone | null,
  small: boolean,
): SxProps<Theme> {
  return {
    ...toneColors[tone ?? 'rated'],
    width: small ? 34 : 42,
    height: small ? 34 : 42,
    fontSize: small ? 13 : 15,
    fontWeight: 700,
  }
}

export function pillSx(tone: MaintenanceProviderRatingTone): SxProps<Theme> {
  const colors =
    tone === 'rated'
      ? { bgcolor: maintenanceColor.ratingSoft, color: maintenanceColor.ratingText }
      : toneColors[tone]
  return {
    ...colors,
    display: 'inline-flex',
    alignItems: 'center',
    gap: 0.4,
    borderRadius: 999,
    px: 1.2,
    py: 0.5,
    fontSize: 13,
    fontWeight: 700,
    whiteSpace: 'nowrap',
    flex: 'none',
  }
}

export function pillIconSx(tone: MaintenanceProviderRatingTone): SxProps<Theme> {
  return {
    fontSize: 17,
    color: tone === 'alert' ? maintenanceColor.errorText : maintenanceColor.ratingStar,
  }
}

export const metaSx: SxProps<Theme> = {
  display: 'flex',
  flexDirection: { xs: 'column', sm: 'row' },
  flexWrap: 'wrap',
  alignItems: { xs: 'flex-start', sm: 'center' },
  columnGap: 0.5,
  color: brand.neutral[500],
  fontSize: 13,
}

export const metaAlertSx: SxProps<Theme> = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 0.3,
  color: maintenanceColor.errorText,
  fontWeight: 700,
}

export const metaAlertIconSx: SxProps<Theme> = { fontSize: 16 }

export const metaSeparatorSx: SxProps<Theme> = { display: { xs: 'none', sm: 'inline' } }

const providerLayout = {
  display: 'grid',
  gridTemplateColumns: { xs: 'auto minmax(0, 1fr)', sm: 'auto minmax(0, 1fr) auto' },
  alignItems: 'center',
  columnGap: 1.5,
  rowGap: 0.8,
  '& > :nth-of-type(3)': { gridColumn: { xs: 2, sm: 'auto' }, justifySelf: 'start' },
} as const

export function providerRowSx(tone: MaintenanceProviderRatingTone | null): SxProps<Theme> {
  return {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 1.5,
    rowGap: 1,
    p: 1.5,
    border: '1px solid',
    borderColor: 'divider',
    borderLeft: tone === 'alert' ? `4px solid ${maintenanceColor.errorText}` : undefined,
    borderRadius: 1.5,
    bgcolor: 'background.paper',
  }
}

export const providerMainSx: SxProps<Theme> = {
  ...providerLayout,
  flex: '1 1 260px',
  minWidth: 0,
}

export const providerTextSx: SxProps<Theme> = { minWidth: 0, overflowWrap: 'anywhere' }

export const providerNameSx: SxProps<Theme> = { fontWeight: 700 }

export const providerActionsSx: SxProps<Theme> = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'flex-end',
  gap: 0.5,
  ml: 'auto',
}

export const optionSx: SxProps<Theme> = { ...providerLayout, columnGap: 1.2, width: 1 }

export const bestChipSx: SxProps<Theme> = { ml: 0.8, height: 20, fontSize: 11, fontWeight: 700 }
