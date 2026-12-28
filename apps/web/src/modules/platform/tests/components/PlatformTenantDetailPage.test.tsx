import { ThemeProvider } from '@mui/material'
import { render, screen, within } from '@testing-library/react'
import { setupUser } from '@/test/user-event'
import { AxiosError, type AxiosResponse } from 'axios'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { theme } from '@shared/theme/theme'

import { PlatformTenantDetailPage } from '../../components/PlatformTenantDetailPage'
import type { PlatformTenant, TenantUser } from '../../types/tenant'

const { useTenant, useTenantUsers, createAdmin, updateAccount, enqueueSnackbar, actor } =
  vi.hoisted(() => ({
    useTenant: vi.fn(),
    updateAccount: vi.fn(),
    actor: { key: ['admin-1', 'ADMIN'], enabled: true, canManage: true, canReadBilling: true },
    useTenantUsers: vi.fn(),
    createAdmin: vi.fn(),
    enqueueSnackbar: vi.fn(),
  }))
vi.mock('../../hooks/use-platform-actor', () => ({ usePlatformActor: () => actor }))
vi.mock('../../hooks/use-tenants', () => ({
  useTenant,
  useTenantUsers,
  useCreateTenantAdmin: () => ({ mutateAsync: createAdmin, isError: false, error: null }),
  useUpdateTenantAccount: () => ({ mutateAsync: updateAccount, isPending: false }),
  useTenantInvoices: () => ({ isPending: false, isError: false, data: [] }),
  useMarkInvoicePaid: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))
vi.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar }) }))

const tenant: PlatformTenant = {
  id: 'roberto',
  name: 'Roberto Lima Corretor',
  slug: 'corretor-autonomo-roberto-lima',
  accountType: 'BROKER',
  status: 'ACTIVE',
  canceledAt: null,
  accessUntil: '2027-04-10',
  billingExempt: false,
  createdAt: '2026-10-09T12:00:00.000Z',
  monthlyCharge: {
    usageUnit: 'PROPERTIES',
    usage: 12,
    includedUnits: 10,
    extraUnits: 2,
    basePrice: 99.99,
    extraAmount: 19.98,
    total: 119.97,
  },
}

const user = (overrides: Partial<TenantUser>): TenantUser => ({
  id: 'u1',
  tenantId: 'roberto',
  name: 'Roberto Lima',
  email: 'roberto@ketris.dev',
  cpf: null,
  tenantCnpj: null,
  document: null,
  avatarUrl: null,
  phone: null,
  creci: null,
  role: 'OWNER',
  active: true,
  pendingApproval: false,
  ...overrides,
})

function renderPage(tenantId = 'roberto') {
  return render(
    <ThemeProvider theme={theme}>
      <PlatformTenantDetailPage tenantId={tenantId} />
    </ThemeProvider>,
  )
}

function usersPage(users: TenantUser[]) {
  return { users, totalCount: users.length, page: 1, pageSize: 20 }
}

describe('PlatformTenantDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    actor.canManage = true
    actor.canReadBilling = true
    vi.mocked(useTenant).mockReturnValue({
      data: tenant,
      isPending: false,
      isError: false,
      error: null,
    })
    vi.mocked(useTenantUsers).mockReturnValue({
      data: usersPage([]),
      isPending: false,
      isError: false,
    })
  })

  it('shows whose page it is: name, identifier, type and status', () => {
    renderPage()

    expect(screen.getByRole('heading', { name: 'Roberto Lima Corretor', level: 1 })).toBeVisible()
    expect(screen.getByText('corretor-autonomo-roberto-lima')).toBeVisible()
    expect(screen.getByText('RL')).toBeVisible()
    expect(screen.getByRole('link', { name: 'Voltar para Tenants' })).toHaveAttribute(
      'href',
      '/platform/tenants',
    )
  })

  it('shows the date until which the account has paid access', () => {
    renderPage()

    expect(screen.getByText('Acesso até')).toBeVisible()
    expect(screen.getByText('10/04/2027')).toBeVisible()
  })

  it('shows a dash when the account has no access date', () => {
    vi.mocked(useTenant).mockReturnValue({
      data: { ...tenant, accessUntil: null },
      isPending: false,
      isError: false,
      error: null,
    })
    renderPage()

    expect(screen.getByText('Acesso até').nextElementSibling).toHaveTextContent('—')
  })

  it('offers neither account editing nor admin creation in the renters system tenant', () => {
    vi.mocked(useTenant).mockReturnValue({
      data: { ...tenant, id: 'locatarios', name: 'Locatários', slug: 'locatarios' },
      isPending: false,
      isError: false,
      error: null,
    })
    renderPage('locatarios')

    expect(screen.getByRole('heading', { name: 'Locatários', level: 1 })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Editar conta' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: /administrador/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Cadastrar|Criar/ })).not.toBeInTheDocument()
  })

  it('keeps account editing in a regular agency', () => {
    renderPage()

    expect(screen.getByRole('button', { name: 'Editar conta' })).toBeVisible()
  })

  it('summarizes the account with monthly fee, extras and plan usage', () => {
    renderPage()

    const account = screen.getByRole('region', { name: 'Conta' })
    expect(within(account).getByText('Corretor')).toBeVisible()
    expect(within(account).getByText('Ativa')).toBeVisible()
    expect(within(account).getByText(/^R\$\s*119,97$/)).toBeVisible()
    expect(within(account).getByText(/R\$\s*99,99 \+ 2 imóveis extras/)).toBeVisible()
    expect(within(account).getByText('12 de 10 imóveis')).toBeVisible()
  })

  it('explains the next step when there are no users yet', () => {
    renderPage()

    const users = screen.getByRole('region', { name: /Usuários/ })
    expect(within(users).getByText('Nenhum usuário ainda')).toBeVisible()
    expect(within(users).getByText(/Cadastre o administrador ao lado/)).toBeVisible()
  })

  it('lists the users with the translated role and who is waiting for approval', () => {
    vi.mocked(useTenantUsers).mockReturnValue({
      data: usersPage([
        user({ id: 'u1', name: 'Roberto Lima', role: 'OWNER' }),
        user({
          id: 'u2',
          name: 'Ana Souza',
          email: 'ana@ketris.dev',
          role: 'AGENT',
          pendingApproval: true,
        }),
      ]),
      isPending: false,
      isError: false,
    })
    renderPage()

    const users = screen.getByRole('region', { name: /Usuários/ })
    expect(within(users).getByText('2')).toBeVisible()
    const roberto = within(users).getByRole('row', { name: /Roberto Lima/ })
    expect(within(roberto).getByText('Dono da imobiliária')).toBeVisible()
    expect(within(roberto).getByText('Ativo')).toBeVisible()
    const ana = within(users).getByRole('row', { name: /Ana Souza/ })
    expect(within(ana).getByText('Corretor')).toBeVisible()
    expect(within(ana).getByText('Aguardando aprovação')).toBeVisible()
  })

  it('keeps the user table inside the card with a long name and e-mail', () => {
    const email = 'maria.aparecida.dores.conceicao.albuquerque@ketris.dev'
    vi.mocked(useTenantUsers).mockReturnValue({
      data: usersPage([
        user({ id: 'u1', name: 'Maria Aparecida das Dores Conceição de Albuquerque', email }),
      ]),
      isPending: false,
      isError: false,
    })
    renderPage()

    const users = screen.getByRole('region', { name: /Usuários/ })
    expect(within(users).getByRole('table')).toHaveStyle({ tableLayout: 'fixed' })
    const emailCell = within(users).getByText(email)
    expect(emailCell).toHaveAttribute('title', email)
    expect(emailCell).toHaveStyle({ textOverflow: 'ellipsis', whiteSpace: 'nowrap' })
  })

  it('opens the account edit from the header', async () => {
    const userEvents = setupUser()
    renderPage()

    await userEvents.click(screen.getByRole('button', { name: 'Editar conta' }))

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Conta e cobrança')).toBeVisible()
    expect(within(dialog).getByRole('combobox', { name: 'Tipo de conta' })).toHaveTextContent(
      'Corretor',
    )
  })

  it('marks the account as billing exempt from the account edit', async () => {
    updateAccount.mockResolvedValue({ tenant: { ...tenant, billingExempt: true } })
    const userEvents = setupUser()
    renderPage()

    await userEvents.click(screen.getByRole('button', { name: 'Editar conta' }))
    const dialog = screen.getByRole('dialog')
    const exempt = within(dialog).getByRole('checkbox', {
      name: /Conta isenta de cobrança e bloqueio/,
    })
    expect(exempt).not.toBeChecked()
    await userEvents.click(exempt)
    await userEvents.click(within(dialog).getByRole('button', { name: 'Salvar' }))

    expect(updateAccount).toHaveBeenCalledWith({
      tenantId: 'roberto',
      accountType: 'BROKER',
      status: 'ACTIVE',
      billingExempt: true,
    })
  })

  it('locks Atrasada and Bloqueada while the account is exempt', async () => {
    vi.mocked(useTenant).mockReturnValue({
      data: { ...tenant, billingExempt: true, monthlyCharge: null },
      isPending: false,
      isError: false,
      error: null,
    })
    const userEvents = setupUser()
    renderPage()

    await userEvents.click(screen.getByRole('button', { name: 'Editar conta' }))
    const dialog = screen.getByRole('dialog')
    expect(
      within(dialog).getByText('Uma conta isenta não pode ficar Atrasada nem Bloqueada.'),
    ).toBeVisible()
    await userEvents.click(within(dialog).getByRole('combobox', { name: 'Situação' }))

    expect(screen.getByRole('option', { name: 'Atrasada' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
    expect(screen.getByRole('option', { name: 'Bloqueada' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
    expect(screen.getByRole('option', { name: 'Cancelada' })).not.toHaveAttribute('aria-disabled')
  })

  it.each(['SUSPENDED', 'BLOCKED'] as const)(
    'does not let a %s account become exempt',
    async (status) => {
      vi.mocked(useTenant).mockReturnValue({
        data: { ...tenant, status },
        isPending: false,
        isError: false,
        error: null,
      })
      const userEvents = setupUser()
      renderPage()

      await userEvents.click(screen.getByRole('button', { name: 'Editar conta' }))
      const dialog = screen.getByRole('dialog')

      expect(
        within(dialog).getByRole('checkbox', { name: /Conta isenta de cobrança e bloqueio/ }),
      ).toBeDisabled()
      expect(
        within(dialog).getByText('Uma conta isenta não pode ficar Atrasada nem Bloqueada.'),
      ).toBeVisible()
    },
  )

  it('shows the exempt badge and no monthly fee for an exempt account', () => {
    vi.mocked(useTenant).mockReturnValue({
      data: { ...tenant, billingExempt: true, monthlyCharge: null },
      isPending: false,
      isError: false,
      error: null,
    })
    renderPage()

    expect(screen.getAllByText('Isenta')).toHaveLength(2)
    expect(screen.queryByText('R$ 119,97')).not.toBeInTheDocument()
  })

  it('creates the administrator with the password visible on demand', async () => {
    const userEvents = setupUser()
    createAdmin.mockResolvedValue({ email: 'admin@ketris.dev' })
    renderPage()
    const form = screen.getByRole('region', { name: 'Novo administrador' })

    expect(within(form).getByText('Mínimo de 8 caracteres.')).toBeVisible()
    const password = within(form).getByLabelText('Senha')
    expect(password).toHaveAttribute('type', 'password')
    await userEvents.click(within(form).getByRole('button', { name: 'Mostrar senha' }))
    expect(password).toHaveAttribute('type', 'text')

    await userEvents.type(within(form).getByLabelText('Nome'), 'Admin Roberto')
    await userEvents.type(within(form).getByLabelText('E-mail'), 'admin@ketris.dev')
    await userEvents.type(password, 'senha-segura')
    await userEvents.type(within(form).getByLabelText('Confirmar senha'), 'senha-segura')
    await userEvents.click(within(form).getByRole('button', { name: 'Criar administrador' }))

    expect(createAdmin).toHaveBeenCalledWith({
      tenantId: 'roberto',
      name: 'Admin Roberto',
      email: 'admin@ketris.dev',
      password: 'senha-segura',
    })
    expect(enqueueSnackbar).toHaveBeenCalledWith(
      'Administrador admin@ketris.dev criado com sucesso.',
      {
        variant: 'success',
      },
    )
  })

  it('reports when the account does not exist', () => {
    vi.mocked(useTenant).mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      error: new AxiosError('Not found', '404', undefined, undefined, {
        status: 404,
      } as AxiosResponse),
    })
    renderPage('inexistente')

    expect(screen.getByRole('heading', { name: 'Conta não encontrada.' })).toBeVisible()
  })

  it('shows a loading error when the fetch fails for another reason', () => {
    vi.mocked(useTenant).mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      error: new Error('offline'),
    })
    renderPage()

    expect(screen.getByRole('heading', { name: /Não foi possível/ })).toBeVisible()
  })

  it('hides account editing and admin creation from users who are not ADMIN', () => {
    actor.canManage = false
    renderPage()

    expect(screen.queryByRole('button', { name: 'Editar conta' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: /Novo administrador/ })).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: /Usuários/ })).toBeVisible()
  })

  it('paginates the users by the server total', () => {
    vi.mocked(useTenantUsers).mockReturnValue({
      data: {
        ...usersPage([user({ id: 'u1', name: 'Roberto Lima', role: 'OWNER' })]),
        totalCount: 45,
      },
      isPending: false,
      isError: false,
    })
    renderPage()

    const users = screen.getByRole('region', { name: /Usuários/ })
    expect(within(users).getByText('45')).toBeVisible()
    expect(within(users).getByText('1-20 de 45')).toBeVisible()
  })

  it('shows the invoices only to users who can see billing amounts', () => {
    const { unmount } = renderPage()
    expect(screen.getByRole('heading', { name: 'Faturas' })).toBeVisible()
    unmount()

    actor.canReadBilling = false
    renderPage()
    expect(screen.queryByRole('heading', { name: 'Faturas' })).not.toBeInTheDocument()
  })
})
