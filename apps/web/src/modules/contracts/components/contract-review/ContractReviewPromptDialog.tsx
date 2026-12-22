'use client'

import { useContractReview } from '../../hooks/use-contract-review'
import type { ContractReviewPromptDialogProps } from '../../types/contract-review'
import { ContractReviewDialog } from './ContractReviewDialog'

export function ContractReviewPromptDialog({
  target,
  initialScore,
  onClose,
}: ContractReviewPromptDialogProps) {
  const { data: status } = useContractReview(target.contractId)
  if (!status) return null

  return (
    <ContractReviewDialog
      target={target}
      status={status}
      initialScore={initialScore}
      onClose={onClose}
    />
  )
}
