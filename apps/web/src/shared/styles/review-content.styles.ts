import type { SxProps, Theme } from '@mui/material'
import { brand, radius, supportColor } from '@shared/theme/tokens'

export const reviewFlagsAlertSx = {
  alignItems: 'flex-start',
  bgcolor: supportColor.warningSoft,
  color: brand.semantic.warning,
  borderRadius: `${radius.sm}px`,
  fontSize: 13,
  lineHeight: 1.45,
  '& .MuiAlert-icon': { color: brand.semantic.warning },
} satisfies SxProps<Theme>

export const reviewFlagsTitleSx = { fontWeight: 700 } satisfies SxProps<Theme>

export const reviewRulesNoteSx = {
  color: brand.neutral[500],
  fontSize: 12,
  lineHeight: 1.5,
  overflowWrap: 'anywhere',
} satisfies SxProps<Theme>

export const reviewRulesLinkSx = {
  color: 'inherit',
  textDecorationColor: 'currentColor',
  '&:hover': { color: brand.magenta[500] },
} satisfies SxProps<Theme>

export const reviewPendingAlertSx = {
  borderRadius: `${radius.sm}px`,
  fontSize: 13,
} satisfies SxProps<Theme>
