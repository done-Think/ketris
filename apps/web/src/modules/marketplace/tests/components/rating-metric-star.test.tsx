import { ThemeProvider } from '@mui/material'
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined'
import StarRoundedIcon from '@mui/icons-material/StarRounded'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { theme } from '@shared/theme/theme'

import { DirectoryCardMetrics } from '../../components/directory/DirectoryCardMetrics'
import { PublicProfileMetrics } from '../../components/profile/PublicProfileMetrics'

const gold = 'rgb(255, 193, 7)'

describe('rating metric star', () => {
  it('paints only the rating star gold on directory cards', () => {
    render(
      <ThemeProvider theme={theme}>
        <DirectoryCardMetrics
          gridTemplateColumns="repeat(2, 1fr)"
          labelFontWeight={700}
          valueFontWeight={700}
          metrics={[
            { label: 'Equipe', value: 18, icon: GroupsOutlinedIcon },
            { label: 'Nota', value: '4,3', icon: StarRoundedIcon, rating: true },
          ]}
        />
      </ThemeProvider>,
    )

    expect(screen.getByTestId('StarRoundedIcon')).toHaveStyle({ color: gold })
    expect(screen.getByTestId('GroupsOutlinedIcon')).not.toHaveStyle({ color: gold })
  })

  it('paints the rating star gold and keeps the agency color on the other profile metrics', () => {
    render(
      <ThemeProvider theme={theme}>
        <PublicProfileMetrics
          accentColor="#1D5FD1"
          metrics={[
            { label: 'Equipe', value: 18, icon: GroupsOutlinedIcon },
            { label: 'Nota', value: '4,3', icon: StarRoundedIcon, rating: true },
          ]}
        />
      </ThemeProvider>,
    )

    expect(screen.getByTestId('StarRoundedIcon')).toHaveStyle({ color: gold })
    expect(screen.getByTestId('GroupsOutlinedIcon')).toHaveStyle({ color: 'rgb(29, 95, 209)' })
  })
})
