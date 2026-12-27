import { describe, expect, it, vi } from 'vitest'
import type { HttpClient } from '@shared/lib/api/http-client'
import { ContractsService } from '../../services/contracts-service'

describe('ContractsService', () => {
  it('forwards the filters and the page without sending missing values', async () => {
    const result = { items: [], totalCount: 31 }
    const get = vi.fn().mockResolvedValue(result)
    const service = new ContractsService({ get } as unknown as HttpClient)
    expect(
      await service.list({
        search: 'Apartamento',
        status: 'ACTIVE',
        type: 'RESIDENTIAL',
        page: 2,
        pageSize: 10,
      }),
    ).toBe(result)
    expect(get).toHaveBeenCalledWith('/contracts', {
      params: {
        search: 'Apartamento',
        status: 'ACTIVE',
        type: 'RESIDENTIAL',
        page: '2',
        pageSize: '10',
      },
    })
  })

  it('keeps network failures so the screen decides how to show the error', async () => {
    const error = new Error('Rede indisponível')
    const get = vi.fn().mockRejectedValue(error)
    const service = new ContractsService({ get } as unknown as HttpClient)
    await expect(service.get('contract-1')).rejects.toBe(error)
    expect(get).toHaveBeenCalledWith('/contracts/contract-1')
  })

  it('reads, sends and edits the contract review and lists the open prompts', async () => {
    const review = { id: 'review-1' }
    const prompts = [{ contractId: 'contract-1' }]
    const get = vi
      .fn()
      .mockResolvedValueOnce({ canReview: true })
      .mockResolvedValueOnce({ prompts })
    const post = vi.fn().mockResolvedValue({ review })
    const patch = vi.fn().mockResolvedValue({ review })
    const service = new ContractsService({ get, post, patch } as unknown as HttpClient)
    const payload = { scores: [{ criterion: 'OVERALL' as const, score: 5 }], comment: null }

    expect(await service.getReview('contract-1')).toEqual({ canReview: true })
    expect(await service.reviewPrompts()).toBe(prompts)
    expect(await service.rateContract('contract-1', payload)).toBe(review)
    expect(await service.updateReview('contract-1', payload)).toBe(review)
    expect(get).toHaveBeenNthCalledWith(1, '/contracts/contract-1/review')
    expect(get).toHaveBeenNthCalledWith(2, '/contracts/review-prompts')
    expect(post).toHaveBeenCalledWith('/contracts/contract-1/review', payload)
    expect(patch).toHaveBeenCalledWith('/contracts/contract-1/review', payload)
  })
})
