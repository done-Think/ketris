import LogoutIcon from '@mui/icons-material/Logout'
import { createRef, useRef, useState } from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { ProfileModal } from '../../../components/layout/ProfileModal'

vi.mock('next/navigation', async () => ({
  ...(await vi.importActual<typeof import('next/navigation')>('next/navigation')),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
}))

function renderModal(role?: 'OWNER' | 'AGENT' | 'RENTER' | 'PROPERTY_OWNER') {
  const anchorRef = createRef<HTMLButtonElement>()

  return render(
    <ProfileModal
      open
      anchorRef={anchorRef}
      userProfile={{ name: 'Ana Silva', email: 'ana@ketris.dev', role }}
      actions={[]}
      onClose={vi.fn()}
    />,
  )
}

describe('ProfileModal', () => {
  it('mostra o papel do usuário logado (AGENT)', () => {
    renderModal('AGENT')

    expect(screen.getByText('Corretor parceiro')).toBeInTheDocument()
  })

  it('mostra o papel correto para cada tipo de conta (não fica fixo em "Corretor parceiro")', () => {
    const { rerender } = renderModal('RENTER')
    expect(screen.getByText('Locatário')).toBeInTheDocument()

    rerender(
      <ProfileModal
        open
        anchorRef={createRef<HTMLButtonElement>()}
        userProfile={{ name: 'Ana Silva', email: 'ana@ketris.dev', role: 'OWNER' }}
        actions={[]}
        onClose={vi.fn()}
      />,
    )
    expect(screen.getByText('Dono da imobiliária')).toBeInTheDocument()
    expect(screen.queryByText('Corretor parceiro')).not.toBeInTheDocument()

    rerender(
      <ProfileModal
        open
        anchorRef={createRef<HTMLButtonElement>()}
        userProfile={{ name: 'Ana Silva', email: 'ana@ketris.dev', role: 'PROPERTY_OWNER' }}
        actions={[]}
        onClose={vi.fn()}
      />,
    )
    expect(screen.getByText('Proprietário do imóvel')).toBeInTheDocument()
  })

  it('não quebra quando o papel não é informado', () => {
    renderModal(undefined)

    expect(screen.getByText('Ana Silva')).toBeInTheDocument()
  })
})

function ProfileMenuHarness({ onClose = vi.fn() }: { onClose?: () => void }) {
  const anchorRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)

  return (
    <>
      <button ref={anchorRef} type="button" onClick={() => setOpen(true)}>
        Abrir perfil
      </button>
      <ProfileModal
        open={open}
        anchorRef={anchorRef}
        userProfile={{ name: 'Ana Silva', email: 'ana@ketris.dev', role: 'OWNER' }}
        actions={[{ label: 'Sair', icon: LogoutIcon, onClick: vi.fn() }]}
        onClose={() => {
          onClose()
          setOpen(false)
        }}
      />
    </>
  )
}

describe('ProfileModal acessibilidade', () => {
  it('mantém o foco dentro do painel ao navegar com Tab', async () => {
    const user = userEvent.setup()
    render(<ProfileMenuHarness />)

    await user.click(screen.getByRole('button', { name: 'Abrir perfil' }))
    const dialog = await screen.findByRole('dialog', { name: 'Perfil do usuário' })
    await waitFor(() => expect(dialog).toContainElement(document.activeElement as HTMLElement))

    for (let press = 0; press < 8; press += 1) {
      await user.tab()
      expect(dialog).toContainElement(document.activeElement as HTMLElement)
    }
  })

  it('fecha com Esc e devolve o foco ao botão que abriu', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<ProfileMenuHarness onClose={onClose} />)
    const opener = screen.getByRole('button', { name: 'Abrir perfil' })

    await user.click(opener)
    await screen.findByRole('dialog', { name: 'Perfil do usuário' })
    await user.keyboard('{Escape}')

    expect(onClose).toHaveBeenCalledTimes(1)
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Perfil do usuário' })).not.toBeInTheDocument(),
    )
    expect(opener).toHaveFocus()
  })
})
