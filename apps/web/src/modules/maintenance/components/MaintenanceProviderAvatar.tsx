'use client'

import * as ratingStyles from '../styles/maintenance-provider-rating.styles'

import { Avatar } from '@mui/material'
import { getInitials } from '@shared/utils/get-initials'
import type { MaintenanceProviderAvatarProps } from '../types/maintenance-provider'
import { providerRatingTone } from '../utils/maintenance-review'

export function MaintenanceProviderAvatar({
  name,
  rating,
  small = false,
}: MaintenanceProviderAvatarProps) {
  return (
    <Avatar sx={ratingStyles.avatarSx(providerRatingTone(rating), small)} aria-hidden>
      {getInitials(name)}
    </Avatar>
  )
}
