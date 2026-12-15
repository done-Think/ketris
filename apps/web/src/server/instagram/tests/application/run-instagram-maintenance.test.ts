import { describe, expect, it, vi } from 'vitest'
import { InstagramError } from '../../domain/errors'
import { RunInstagramMaintenanceUseCase } from '../../application/use-cases/run-instagram-maintenance.use-case'
import type { ProcessInstagramPublicationUseCase } from '../../application/use-cases/process-instagram-publication.use-case'
import { connection, dependencies } from '../fixtures/instagram'

function processStub() {
  return {
    execute: vi.fn<ProcessInstagramPublicationUseCase['execute']>().mockResolvedValue(false),
    refresh: vi
      .fn<ProcessInstagramPublicationUseCase['refresh']>()
      .mockResolvedValue('new-private-token'),
  }
}

describe('Instagram maintenance run', () => {
  it('drains due jobs, renews every expiring token and cleans OAuth states', async () => {
    const d = dependencies()
    const publications = processStub()
    publications.execute.mockResolvedValueOnce(true).mockResolvedValueOnce(true)
    d.repository.expiringConnections.mockResolvedValue([connection(), connection()])

    const result = await new RunInstagramMaintenanceUseCase(
      d.repository,
      publications,
      d.failures,
    ).execute()

    expect(result).toEqual({ processed: 2, refreshed: 2, refreshFailures: 0 })
    expect(publications.execute).toHaveBeenCalledTimes(3)
    expect(d.repository.recordRefreshAttempt).toHaveBeenCalledTimes(2)
    expect(d.repository.recordRefreshAttempt.mock.invocationCallOrder[0]).toBeLessThan(
      publications.refresh.mock.invocationCallOrder[0],
    )
    expect(d.repository.cleanupStates).toHaveBeenCalledOnce()
    expect(d.failures.report).not.toHaveBeenCalled()
  })

  it('counts and reports a failed renewal without the token and keeps renewing the others', async () => {
    const d = dependencies()
    const publications = processStub()
    const failing = { ...connection(), accountId: 'failing-account' }
    publications.refresh.mockImplementation(async (current) => {
      if (current.accountId === 'failing-account')
        throw new InstagramError('INSTAGRAM_PROVIDER_ERROR', undefined, 502, {
          status: 400,
          type: 'OAuthException',
          code: 190,
        })
      return 'new-private-token'
    })
    d.repository.expiringConnections.mockResolvedValue([failing, connection()])

    const result = await new RunInstagramMaintenanceUseCase(
      d.repository,
      publications,
      d.failures,
    ).execute()

    expect(result).toEqual({ processed: 0, refreshed: 1, refreshFailures: 1 })
    expect(publications.refresh).toHaveBeenCalledTimes(2)
    expect(d.failures.report).toHaveBeenCalledOnce()
    expect(d.failures.report).toHaveBeenCalledWith({
      module: 'instagram',
      operation: 'token_refresh',
      error: expect.any(InstagramError),
      details: { providerStatus: 400, providerType: 'OAuthException', providerCode: 190 },
    })
    const report = JSON.stringify(d.failures.report.mock.calls[0][0].details)
    expect(report).not.toContain('private-token')
    expect(report).not.toContain(failing.encryptedToken)
    expect(d.repository.cleanupStates).toHaveBeenCalledOnce()
  })

  it.each([
    [
      'needs reconnection',
      new InstagramError('INSTAGRAM_RECONNECT_REQUIRED', undefined, 502, {
        status: 400,
        code: 190,
      }),
    ],
    [
      'the next run retries',
      new InstagramError('INSTAGRAM_PROVIDER_ERROR', undefined, 502, {
        status: 500,
        code: 2,
        transient: true,
      }),
    ],
  ])('counts a renewal that %s without reporting it', async (_, error) => {
    const d = dependencies()
    const publications = processStub()
    publications.refresh.mockRejectedValueOnce(error)
    d.repository.expiringConnections.mockResolvedValue([connection(), connection()])

    const result = await new RunInstagramMaintenanceUseCase(
      d.repository,
      publications,
      d.failures,
    ).execute()

    expect(result).toEqual({ processed: 0, refreshed: 1, refreshFailures: 1 })
    expect(d.failures.report).not.toHaveBeenCalled()
  })

  it('stops draining jobs when the job budget is spent and still renews tokens', async () => {
    const d = dependencies()
    const publications = processStub()
    let now = 0
    publications.execute.mockImplementation(async () => {
      now += 10_000
      return true
    })
    d.repository.expiringConnections.mockResolvedValue([connection()])

    const result = await new RunInstagramMaintenanceUseCase(
      d.repository,
      publications,
      d.failures,
      () => now,
    ).execute()

    expect(result).toEqual({ processed: 5, refreshed: 1, refreshFailures: 0 })
    expect(publications.execute).toHaveBeenCalledTimes(5)
  })

  it('stops renewing when the run exceeds its time budget', async () => {
    const d = dependencies()
    const publications = processStub()
    let now = 0
    publications.refresh.mockImplementation(async () => {
      now += 91_000
      return 'new-private-token'
    })
    d.repository.expiringConnections.mockResolvedValue([connection(), connection()])

    const result = await new RunInstagramMaintenanceUseCase(
      d.repository,
      publications,
      d.failures,
      () => now,
    ).execute()

    expect(result).toEqual({ processed: 0, refreshed: 1, refreshFailures: 0 })
    expect(publications.refresh).toHaveBeenCalledOnce()
  })
})
