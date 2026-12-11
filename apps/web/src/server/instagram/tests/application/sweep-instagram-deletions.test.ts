import { describe, expect, it } from 'vitest'
import { SweepInstagramDeletionsUseCase } from '../../application/use-cases/sweep-instagram-deletions.use-case'
import { instagramDeletionsPerRun } from '../../domain/deletion-policy'
import { InstagramError } from '../../domain/errors'
import { deletionRequest, dependencies } from '../fixtures/instagram'

function sweep(d: ReturnType<typeof dependencies>, now = () => 0) {
  return new SweepInstagramDeletionsUseCase(d.repository, d.media, d.failures, now)
}

describe('Instagram deletion sweep', () => {
  it('repeats every step for a due request and completes it only at the end', async () => {
    const d = dependencies()
    const request = deletionRequest()
    d.repository.claimDeletion.mockResolvedValueOnce(request).mockResolvedValue(null)

    expect(await sweep(d).execute(30_000)).toEqual({ completed: 1, failed: 0 })

    expect(d.repository.fenceDeletion).toHaveBeenCalledWith('456')
    expect(d.media.remove).toHaveBeenCalledWith(request.preparedKeys, 30_000)
    expect(d.media.removePrefix.mock.calls).toEqual(
      request.prefixes.map((prefix) => [prefix, 30_000]),
    )
    expect(d.repository.deleteByOAuthUser).toHaveBeenCalledWith('456')
    const order = [
      d.repository.fenceDeletion.mock.invocationCallOrder[0],
      d.media.remove.mock.invocationCallOrder[0],
      ...d.media.removePrefix.mock.invocationCallOrder,
      d.repository.deleteByOAuthUser.mock.invocationCallOrder[0],
      d.repository.completeDeletion.mock.invocationCallOrder[0],
    ]
    expect(order).toEqual([...order].sort((a, b) => a - b))
    expect(d.repository.completeDeletion).toHaveBeenCalledWith(request)
    expect(d.repository.purgeCompletedDeletions).toHaveBeenCalledOnce()
  })

  it('keeps a failed request pending with the failure recorded and reported', async () => {
    const d = dependencies()
    const request = deletionRequest()
    d.repository.claimDeletion.mockResolvedValueOnce(request).mockResolvedValue(null)
    d.media.removePrefix.mockRejectedValueOnce(
      new InstagramError('INSTAGRAM_MEDIA_DELETION_FAILED', undefined, 503),
    )

    expect(await sweep(d).execute(30_000)).toEqual({ completed: 0, failed: 1 })

    expect(d.repository.completeDeletion).not.toHaveBeenCalled()
    expect(d.repository.failDeletion).toHaveBeenCalledWith(
      request,
      'INSTAGRAM_MEDIA_DELETION_FAILED',
    )
    expect(d.failures.report).toHaveBeenCalledWith(
      expect.objectContaining({ module: 'instagram', operation: 'deletion_sweep' }),
    )
  })

  it('does not complete while rows still remain in the database', async () => {
    const d = dependencies()
    d.repository.claimDeletion.mockResolvedValueOnce(deletionRequest()).mockResolvedValue(null)
    d.repository.completeDeletion.mockRejectedValueOnce(
      new InstagramError('INSTAGRAM_DELETION_INCOMPLETE', undefined, 503),
    )

    expect(await sweep(d).execute(30_000)).toEqual({ completed: 0, failed: 1 })
    expect(d.repository.failDeletion).toHaveBeenCalledWith(
      expect.anything(),
      'INSTAGRAM_DELETION_INCOMPLETE',
    )
  })

  it('releases the request without counting a failure when the budget runs out mid-step', async () => {
    const d = dependencies()
    let now = 0
    d.repository.claimDeletion.mockResolvedValue(deletionRequest())
    d.media.removePrefix.mockImplementation(async () => {
      now = 30_000
      throw new DOMException('The operation was aborted.', 'TimeoutError')
    })

    expect(await sweep(d, () => now).execute(30_000)).toEqual({ completed: 0, failed: 0 })

    expect(d.repository.claimDeletion).toHaveBeenCalledOnce()
    expect(d.repository.releaseDeletion).toHaveBeenCalledOnce()
    expect(d.repository.failDeletion).not.toHaveBeenCalled()
    expect(d.failures.report).not.toHaveBeenCalled()
  })

  it('releases a request that a new Meta call changed during the sweep', async () => {
    const d = dependencies()
    d.repository.claimDeletion.mockResolvedValueOnce(deletionRequest()).mockResolvedValue(null)
    d.repository.completeDeletion.mockRejectedValueOnce(
      new InstagramError('INSTAGRAM_LEASE_LOST', undefined, 409),
    )

    expect(await sweep(d).execute(30_000)).toEqual({ completed: 0, failed: 0 })
    expect(d.repository.releaseDeletion).toHaveBeenCalledOnce()
    expect(d.failures.report).not.toHaveBeenCalled()
  })

  it('stops at the request limit and before claiming once the budget is spent', async () => {
    const d = dependencies()
    d.repository.claimDeletion.mockResolvedValue(deletionRequest())
    expect(await sweep(d).execute(30_000)).toEqual({
      completed: instagramDeletionsPerRun,
      failed: 0,
    })
    expect(d.repository.claimDeletion).toHaveBeenCalledTimes(instagramDeletionsPerRun)

    const spent = dependencies()
    expect(await sweep(spent, () => 30_000).execute(30_000)).toEqual({ completed: 0, failed: 0 })
    expect(spent.repository.claimDeletion).not.toHaveBeenCalled()
    expect(spent.repository.purgeCompletedDeletions).toHaveBeenCalledOnce()
  })
})
