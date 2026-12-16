import AddHomeOutlinedIcon from '@mui/icons-material/AddHomeOutlined'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { EmptyStatePanel } from '@shared/components/ui'

describe('EmptyStatePanel', () => {
  it('shows the title, the explanation and the action', () => {
    const onAction = vi.fn()
    render(
      <EmptyStatePanel
        icon={<AddHomeOutlinedIcon />}
        title="Nada por aqui"
        description="Explica o que fazer."
        actionLabel="Criar"
        onAction={onAction}
      />,
    )

    expect(screen.getByRole('heading', { name: 'Nada por aqui' })).toBeVisible()
    expect(screen.getByText('Explica o que fazer.')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Criar' }))
    expect(onAction).toHaveBeenCalledTimes(1)
  })

  it('hides the button without an action', () => {
    render(
      <EmptyStatePanel
        icon={<AddHomeOutlinedIcon />}
        title="Nada por aqui"
        description="Explica o que fazer."
        actionLabel="Criar"
      />,
    )

    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})
