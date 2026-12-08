import type { SxProps, Theme } from '@mui/material'
import { iconSize } from '@shared/theme/tokens'
import { leadDialogContentSx, leadDialogEyebrowSx } from './lead-dialog.styles'
import { mediumHeadingSx } from '@shared/styles/heading.styles'
import { dialogTitlePaddingSx } from '@shared/styles/dialog.styles'

export const dialogTitleSx: SxProps<Theme> = dialogTitlePaddingSx

export const boxSx: SxProps<Theme> = { minWidth: 0 }

export const typographySx: SxProps<Theme> = leadDialogEyebrowSx

export const typographySx2: SxProps<Theme> = mediumHeadingSx

export const closeRoundedIconSx: SxProps<Theme> = { fontSize: iconSize.lg }

export const dialogContentSx: SxProps<Theme> = { px: { xs: 2, md: 2.8 }, pb: 2 }

export const dialogActionsSx: SxProps<Theme> = leadDialogContentSx
