import { createTheme, type Theme } from '@mui/material/styles'
import type {} from '@shared/types/mui-paper'

import type { TenantThemeOverride } from '@shared/types'

import { alpha, brand, radius, shadows, surface } from './tokens'

export function buildTheme(override: TenantThemeOverride = {}): Theme {
  const mode = override.mode ?? 'light'
  const isDark = mode === 'dark'

  return createTheme({
    palette: {
      mode,
      primary: {
        main: override.primaryColor ?? (isDark ? brand.magenta[400] : brand.magenta[500]),
        light: brand.magenta[400],
        dark: brand.magenta[700],
        contrastText: surface.lightText,
      },
      secondary: {
        main: override.secondaryColor ?? (isDark ? surface.lightText : brand.graphite[500]),
        light: brand.graphite[400],
        dark: brand.graphite[800],
        contrastText: isDark ? brand.graphite[900] : surface.lightText,
      },
      success: { main: brand.semantic.success },
      warning: { main: brand.semantic.warning },
      error: { main: brand.semantic.error },
      info: { main: brand.semantic.info },
      background: {
        default: isDark ? surface.darkDeep : surface.app,
        paper: isDark ? brand.graphite[700] : surface.paper,
      },
      text: {
        primary: isDark ? surface.darkModeText : brand.graphite[500],
        secondary: isDark ? brand.graphite[200] : brand.neutral[600],
        disabled: brand.neutral[400],
      },
      divider: isDark ? surface.darkDivider : brand.neutral[100],
    },
    shape: {
      borderRadius: radius.md,
    },
    typography: {
      fontFamily: 'var(--font-primary), system-ui, -apple-system, BlinkMacSystemFont, sans-serif',
      h1: {
        fontFamily: 'var(--font-primary), system-ui, -apple-system, BlinkMacSystemFont, sans-serif',
        fontSize: '2.5rem',
        fontWeight: 500,
        lineHeight: 1.15,
        letterSpacing: 0,
      },
      h2: {
        fontFamily: 'var(--font-primary), system-ui, -apple-system, BlinkMacSystemFont, sans-serif',
        fontSize: '2rem',
        fontWeight: 500,
        lineHeight: 1.2,
        letterSpacing: 0,
      },
      h3: {
        fontFamily: 'var(--font-primary), system-ui, -apple-system, BlinkMacSystemFont, sans-serif',
        fontSize: '1.625rem',
        fontWeight: 500,
        lineHeight: 1.25,
        letterSpacing: 0,
      },
      h4: { fontWeight: 500, fontSize: '1.3125rem', lineHeight: 1.3 },
      h5: { fontWeight: 500, fontSize: '1.125rem', lineHeight: 1.4 },
      h6: { fontWeight: 500, fontSize: '1rem', lineHeight: 1.4 },
      body1: { fontSize: '1rem', lineHeight: 1.6 },
      body2: { fontSize: '0.875rem', lineHeight: 1.55 },
      overline: { fontSize: '0.75rem', fontWeight: 500, letterSpacing: '0.06em' },
      button: { fontWeight: 500, textTransform: 'none' },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          'input::-ms-reveal': {
            display: 'none',
          },
          html: {
            WebkitFontSmoothing: 'antialiased',
            MozOsxFontSmoothing: 'grayscale',
            fontOpticalSizing: 'auto',
            fontSynthesis: 'none',
            overflowX: 'clip',
            textRendering: 'optimizeLegibility',
            width: '100%',
          },
          body: {
            WebkitFontSmoothing: 'antialiased',
            MozOsxFontSmoothing: 'grayscale',
            fontOpticalSizing: 'auto',
            fontSynthesis: 'none',
            overflowX: 'clip',
            textRendering: 'optimizeLegibility',
            width: '100%',
          },
          '*, *::before, *::after': {
            WebkitFontSmoothing: 'antialiased',
            MozOsxFontSmoothing: 'grayscale',
            fontOpticalSizing: 'auto',
            fontSynthesis: 'none',
            textRendering: 'geometricPrecision',
          },
        },
      },
      MuiTypography: {
        styleOverrides: {
          root: {
            WebkitFontSmoothing: 'antialiased',
            MozOsxFontSmoothing: 'grayscale',
            fontOpticalSizing: 'auto',
            fontSynthesis: 'none',
            textRendering: 'optimizeLegibility',
          },
        },
      },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: {
            WebkitFontSmoothing: 'antialiased',
            MozOsxFontSmoothing: 'grayscale',
            fontSynthesis: 'none',
            textRendering: 'geometricPrecision',
          },
        },
      },
      MuiLink: {
        styleOverrides: {
          root: {
            WebkitFontSmoothing: 'antialiased',
            MozOsxFontSmoothing: 'grayscale',
            fontSynthesis: 'none',
            textRendering: 'geometricPrecision',
          },
        },
      },
      MuiModal: {
        defaultProps: {
          disableScrollLock: true,
        },
      },
      MuiPopover: {
        defaultProps: {
          disableScrollLock: true,
        },
      },
      MuiDialog: {
        styleOverrides: { paper: { borderRadius: radius.sm } },
      },
      MuiDialogTitle: {
        styleOverrides: { root: { letterSpacing: 0 } },
      },
      MuiCard: {
        styleOverrides: { root: { borderRadius: radius.sm } },
      },
      MuiTablePagination: {
        styleOverrides: {
          toolbar: { minHeight: 58, paddingLeft: 16, paddingRight: 16 },
          spacer: { flex: 1 },
          selectLabel: { margin: 0, fontSize: 13, fontWeight: 500 },
          displayedRows: { margin: 0, fontSize: 13, fontWeight: 500 },
        },
      },
      MuiPaper: {
        variants: [
          {
            props: { variant: 'dashboard' },
            style: {
              backgroundColor: surface.paper,
              border: `1px solid ${alpha.graphite[6]}`,
              borderRadius: radius.sm,
              boxShadow: shadows.propertyCard,
            },
          },
        ],
      },
    },
  })
}

export const theme = buildTheme()
