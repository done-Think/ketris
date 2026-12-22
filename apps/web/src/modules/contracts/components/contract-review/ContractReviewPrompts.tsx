'use client'

import * as reviewStyles from '../../styles/contract-review.styles'

import { Box } from '@mui/material'
import { useState } from 'react'

import { useContractReviewPrompts } from '../../hooks/use-contract-review'
import type { ContractReviewDialogState } from '../../types/contract-review'
import { ContractReviewInvite } from './ContractReviewInvite'
import { ContractReviewPromptDialog } from './ContractReviewPromptDialog'

export function ContractReviewPrompts() {
  const [dialog, setDialog] = useState<ContractReviewDialogState | null>(null)
  const { data: prompts = [] } = useContractReviewPrompts()
  if (prompts.length === 0 && !dialog) return null

  return (
    <Box sx={reviewStyles.promptsSx}>
      {prompts.map((prompt) => (
        <Box key={`${prompt.contractId}-${prompt.period}`} sx={reviewStyles.promptCardSx}>
          <ContractReviewInvite
            agencyName={prompt.agencyName}
            moment={prompt.moment}
            reviewableUntil={prompt.reviewableUntil}
            testId={`contract-review-prompt-${prompt.contractId}`}
            onStart={(initialScore) =>
              setDialog({
                target: {
                  contractId: prompt.contractId,
                  contractCode: prompt.contractCode,
                  agencyName: prompt.agencyName,
                },
                initialScore,
              })
            }
          />
        </Box>
      ))}
      {dialog && (
        <ContractReviewPromptDialog
          key={dialog.target.contractId}
          target={dialog.target}
          initialScore={dialog.initialScore}
          onClose={() => setDialog(null)}
        />
      )}
    </Box>
  )
}
