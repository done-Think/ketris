import { renderToString } from 'react-dom/server'
import { act, render, screen } from '@testing-library/react'
import { hydrateRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'

import { useHydrated } from '@shared/hooks/use-hydrated'

function Probe() {
  const hydrated = useHydrated()
  return <input aria-label="field" readOnly={!hydrated} />
}

describe('useHydrated', () => {
  it('renders the server markup as not hydrated, so early typing cannot be lost', () => {
    expect(renderToString(<Probe />)).toContain('readonly=""')
  })

  it('becomes hydrated as soon as React takes over the server markup', async () => {
    const container = document.createElement('div')
    container.innerHTML = renderToString(<Probe />)
    document.body.append(container)
    expect(container.querySelector('input')?.readOnly).toBe(true)
    await act(async () => {
      hydrateRoot(container, <Probe />)
    })
    expect(container.querySelector('input')?.readOnly).toBe(false)
    container.remove()
  })

  it('is hydrated on a plain client render', () => {
    render(<Probe />)
    expect(screen.getByLabelText('field')).not.toHaveAttribute('readonly')
  })
})
