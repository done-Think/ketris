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
