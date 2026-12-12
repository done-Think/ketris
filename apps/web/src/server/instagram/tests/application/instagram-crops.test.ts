import { describe, expect, it } from 'vitest'
import { QueueInstagramPublicationUseCase } from '../../application/use-cases/queue-instagram-publication.use-case'
import { ProcessInstagramPublicationUseCase } from '../../application/use-cases/process-instagram-publication.use-case'
import { instagramPublicationSchema } from '../../schemas/publication.schema'
import { actor, dependencies, publication, requestId } from '../fixtures/instagram'

const url = publication().imageUrls[0]
const crop = { url, x: 1, y: 0.25, zoom: 2, aspectRatio: 1.5 }

describe('Reviewed Instagram photo crops', () => {
  it('queues the exact crop chosen for a photo', async () => {
    const d = dependencies()
    await new QueueInstagramPublicationUseCase(d.repository, d.vault, d.api).execute(
      actor,
      'property-a',
      { caption: 'Caption', imageUrls: [url], imageCrops: [crop], requestId },
    )
    expect(d.repository.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ imageUrls: [url], imageCrops: [crop] }),
    )
  })
  it.each([
    [{ ...crop, x: -0.1 }],
    [{ ...crop, y: 1.1 }],
    [{ ...crop, zoom: 4 }],
    [{ ...crop, zoom: Infinity }],
    [{ ...crop, aspectRatio: 0.75 }],
    [{ ...crop, aspectRatio: 2 }],
    [{ ...crop, aspectRatio: NaN }],
    [{ ...crop, url: '/another-photo' }],
    [crop, crop],
  ])('rejects invalid, unrelated or duplicate crops: %j', async (...crops) => {
    const d = dependencies()
    await expect(
      new QueueInstagramPublicationUseCase(d.repository, d.vault, d.api).execute(
        actor,
        'property-a',
        { caption: 'Caption', imageUrls: [url], imageCrops: crops, requestId },
      ),
    ).rejects.toMatchObject({ code: 'INSTAGRAM_INVALID_MEDIA' })
    expect(d.repository.enqueue).not.toHaveBeenCalled()
  })
  it('accepts existing clients without crops and validates incoming crop ranges', () => {
    expect(
      instagramPublicationSchema.parse({ caption: '', imageUrls: [url], requestId }).imageCrops,
    ).toEqual([])
    expect(
      instagramPublicationSchema.safeParse({
        caption: '',
        imageUrls: [url],
        requestId,
        imageCrops: [{ ...crop, x: -1 }],
      }).success,
    ).toBe(false)
  })
  it('uses the saved crop when the background worker prepares the photo', async () => {
    const d = dependencies()
    d.repository.claim.mockResolvedValue({ ...publication(), imageCrops: [crop] })
    await new ProcessInstagramPublicationUseCase(
      d.repository,
      d.api,
      d.vault,
      d.media,
      d.failures,
    ).execute()
    expect(d.media.prepare).toHaveBeenCalledWith(
      'tenant-a',
      'job-1',
      [url],
      [crop],
      expect.any(Function),
    )
    const holdsLease = d.media.prepare.mock.calls[0][4]
    d.repository.holdsLease.mockResolvedValueOnce(false)
    await expect(holdsLease()).resolves.toBe(false)
    expect(d.repository.holdsLease).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'job-1', leaseToken: 'lease' }),
    )
  })
  it.each([
    [{ ...crop }, { ...crop, url: '/second', aspectRatio: 0.8 }],
    [{ ...crop }],
    [{ url: '/second', x: 0.5, y: 0.5, zoom: 1, aspectRatio: 1.5 }],
  ])('rejects incomplete or inconsistent carousel proportions: %j', async (...crops) => {
    const d = dependencies()
    await expect(
      new QueueInstagramPublicationUseCase(d.repository, d.vault, d.api).execute(
        actor,
        'property-a',
        { caption: 'Caption', imageUrls: [url, '/second'], imageCrops: crops, requestId },
      ),
    ).rejects.toMatchObject({ code: 'INSTAGRAM_INVALID_MEDIA' })
    expect(d.repository.enqueue).not.toHaveBeenCalled()
  })
})
