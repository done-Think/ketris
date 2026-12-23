import { beforeEach, describe, expect, it, vi } from 'vitest'

import { NotificationService } from '../application/notification-service'
import type { NotificationRepository } from '../application/ports/notification-repository.port'

function setup(
  preferences: Record<string, { inApp: boolean; email: boolean }> = {},
  locales: Record<string, string | null> = {},
) {
  const repository = {
    findRecipients: vi.fn(async (_tenant: string, ids: string[]) =>
      ids.map((id) => ({
        id,
        name: `User ${id}`,
        email: `${id}@example.com`,
        locale: locales[id] ?? null,
      })),
    ),
    findPreferences: vi.fn(async () => new Map(Object.entries(preferences))),
    createMany: vi.fn(async () => undefined),
  }
  const mailer = { send: vi.fn(async () => undefined) }
  const failures = { report: vi.fn() }
  const service = new NotificationService(
    repository as unknown as NotificationRepository,
    mailer as never,
    failures as never,
  )
  return { service, repository, mailer, failures }
}

const base = {
  tenantId: 't1',
  kind: 'PROPOSAL_RECEIVED' as const,
  params: { property: 'Casa', contact: 'Ana' },
  href: '/dashboard/proposals?proposalId=p1',
}

describe('NotificationService', () => {
  beforeEach(() => {
    vi.stubEnv('NEXTAUTH_URL', 'https://app.ketris.test')
  })

  it('creates a bell entry and an e-mail for each recipient', async () => {
    const { service, repository, mailer } = setup()
    await service.notify({ ...base, recipientIds: ['a', 'b'] })
    expect(repository.createMany).toHaveBeenCalledWith(
      't1',
      expect.arrayContaining([expect.objectContaining({ userId: 'a' })]),
    )
    expect(mailer.send).toHaveBeenCalledTimes(2)
  })

  it('skips the person who caused the event and duplicates', async () => {
    const { service, mailer } = setup()
    await service.notify({ ...base, recipientIds: ['a', 'a', 'b'], actorId: 'b' })
    expect(mailer.send).toHaveBeenCalledTimes(1)
  })

  it('respects the channels a person turned off', async () => {
    const { service, repository, mailer } = setup({ a: { inApp: false, email: true } })
    await service.notify({ ...base, recipientIds: ['a'] })
    expect(repository.createMany).not.toHaveBeenCalled()
    expect(mailer.send).toHaveBeenCalledTimes(1)

    const off = setup({ a: { inApp: true, email: false } })
    await off.service.notify({ ...base, recipientIds: ['a'] })
    expect(off.mailer.send).not.toHaveBeenCalled()
  })

  it('e-mails external recipients without a bell entry', async () => {
    const { service, repository, mailer } = setup()
    await service.notify({
      ...base,
      recipientIds: [],
      externalRecipients: [{ name: 'Visitor', email: 'v@example.com' }],
    })
    expect(repository.createMany).not.toHaveBeenCalled()
    expect(mailer.send).toHaveBeenCalledWith(expect.objectContaining({ to: 'v@example.com' }))
  })

  it.each([
    ['en-US', 'New proposal received', 'Hello, User a!'],
    ['es-ES', 'Nueva propuesta recibida', '¡Hola, User a!'],
    [null, 'Nova proposta recebida', 'Olá, User a!'],
    ['fr-FR', 'Nova proposta recebida', 'Olá, User a!'],
  ])(
    'writes the e-mail in the stored locale %s of the recipient',
    async (locale, subject, greeting) => {
      const { service, mailer } = setup({}, { a: locale })
      await service.notify({ ...base, recipientIds: ['a'] })
      expect(mailer.send).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'a@example.com',
          subject,
          text: expect.stringContaining(greeting),
        }),
      )
    },
  )

  it('writes each e-mail in the locale of its own recipient', async () => {
    const { service, mailer } = setup({}, { a: 'en-US', b: 'es-ES' })
    await service.notify({ ...base, recipientIds: ['a', 'b'] })
    expect(mailer.send).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'a@example.com', subject: 'New proposal received' }),
    )
    expect(mailer.send).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'b@example.com', subject: 'Nueva propuesta recibida' }),
    )
  })

  it('writes the e-mail of an external recipient in pt-BR', async () => {
    const { service, mailer } = setup()
    await service.notify({
      ...base,
      recipientIds: [],
      externalRecipients: [{ name: 'Visitor', email: 'v@example.com' }],
    })
    expect(mailer.send).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'v@example.com', subject: 'Nova proposta recebida' }),
    )
  })

  it('never throws when something fails', async () => {
    const { service, repository, failures } = setup()
    repository.findRecipients.mockRejectedValueOnce(new Error('db down'))
    await expect(service.notify({ ...base, recipientIds: ['a'] })).resolves.toBeUndefined()
    expect(failures.report).toHaveBeenCalled()
  })
})
