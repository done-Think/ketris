import { beforeEach, describe, expect, it, vi } from 'vitest'

import { NotificationService } from '../application/notification-service'
import type { NotificationRepository } from '../application/ports/notification-repository.port'

function setup(preferences: Record<string, { inApp: boolean; email: boolean }> = {}) {
  const repository = {
    findRecipients: vi.fn(async (_tenant: string, ids: string[]) =>
      ids.map((id) => ({ id, name: `User ${id}`, email: `${id}@example.com` })),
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

  it('never throws when something fails', async () => {
    const { service, repository, failures } = setup()
    repository.findRecipients.mockRejectedValueOnce(new Error('db down'))
    await expect(service.notify({ ...base, recipientIds: ['a'] })).resolves.toBeUndefined()
    expect(failures.report).toHaveBeenCalled()
  })
})
