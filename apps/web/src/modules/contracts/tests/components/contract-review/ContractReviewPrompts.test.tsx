import { render, screen, within } from '@testing-library/react'
import { setupUser } from '@/test/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ContractReviewPrompts } from '../../../components/contract-review/ContractReviewPrompts'
import {
  useContractReview,
  useContractReviewPrompts,
  useSaveContractReview,
} from '../../../hooks/use-contract-review'
import type { ContractReviewPrompt } from '../../../types/contract-review'

vi.mock('notistack', () => ({ useSnackbar: () => ({ enqueueSnackbar: vi.fn() }) }))
vi.mock('../../../hooks/use-contract-review', () => ({
  useContractReview: vi.fn(),
  useContractReviewPrompts: vi.fn(),
  useSaveContractReview: vi.fn(),
}))

const prompt: ContractReviewPrompt = {
  contractId: 'contract-1',
  contractCode: 'CTR-2026-0019',
  propertyTitle: 'Studio',
  agencyName: 'Morada Prime',
  period: 'END',
  moment: 'CLOSING',
  reviewableUntil: '2027-01-15T03:00:00.000Z',
}

function mockPrompts(prompts: ContractReviewPrompt[] | undefined) {
  vi.mocked(useContractReviewPrompts).mockReturnValue({ data: prompts } as ReturnType<
    typeof useContractReviewPrompts
  >)
}

describe('ContractReviewPrompts', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-22T12:00:00.000Z'))
    vi.mocked(useSaveContractReview).mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
    } as unknown as ReturnType<typeof useSaveContractReview>)
    vi.mocked(useContractReview).mockReturnValue({
      data: {
        criteria: ['OVERALL'],
        optionalCriteria: ['SERVICE', 'MAINTENANCE_SPEED', 'BILLING_CLARITY'],
        reviewableUntil: prompt.reviewableUntil,
        canReview: true,
        period: { key: 'END', moment: 'CLOSING' },
        reviewerType: 'RENTER',
        review: null,
      },
    } as ReturnType<typeof useContractReview>)
  })

  afterEach(() => vi.useRealTimers())

  it('shows nothing without open invites', () => {
    mockPrompts(undefined)
    const { container, rerender } = render(<ContractReviewPrompts />)
    expect(container).toBeEmptyDOMElement()
    mockPrompts([])
    rerender(<ContractReviewPrompts />)
    expect(container).toBeEmptyDOMElement()
  })

  it('shows one card per open invite and opens the dialog of that contract', async () => {
    mockPrompts([
      prompt,
      {
        ...prompt,
        contractId: 'contract-2',
        agencyName: 'Lar Imóveis',
        moment: 'PERIODIC',
        period: 'S2',
      },
    ])
    render(<ContractReviewPrompts />)
    expect(screen.getByTestId('contract-review-prompt-contract-1')).toHaveTextContent(
      'Como está sendo a Morada Prime?',
    )
    expect(screen.getByTestId('contract-review-prompt-contract-2')).toHaveTextContent(
      'Como está sendo a Lar Imóveis?',
    )

    await setupUser().click(
      within(screen.getByTestId('contract-review-prompt-contract-1')).getByRole('button', {
        name: 'Avaliar imobiliária',
      }),
    )
    expect(useContractReview).toHaveBeenCalledWith('contract-1')
    expect(
      within(screen.getByRole('dialog')).getByText('Contrato #0019 · avaliação do encerramento'),
    ).toBeInTheDocument()
  })
})
