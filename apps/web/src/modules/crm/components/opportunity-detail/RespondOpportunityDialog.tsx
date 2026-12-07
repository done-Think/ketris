import {
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormControlLabel,
  FormLabel,
  Radio,
  RadioGroup,
  TextField,
  Typography,
} from '@mui/material'
import { canRespondWith } from '@shared/contracts/crm/opportunity-status'
import { opportunityResponseActions } from '@shared/config/opportunity-response-actions'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import * as crmStyles from '../../styles/status-change-dialog.styles'

import type { OpportunityResponseAction } from '../../types/opportunity'
import type { RespondOpportunityDialogProps } from '../../types/opportunity-detail'

const messageMaxLength = 2000

export function RespondOpportunityDialog({
  open,
  opportunity,
  isPending,
  onClose,
  onConfirm,
}: RespondOpportunityDialogProps) {
  const t = useTranslations('crm.opportunityDetail')
  const availableActions = opportunityResponseActions.filter((action) =>
    canRespondWith(opportunity.status, action),
  )
  const [action, setAction] = useState<OpportunityResponseAction | ''>('')
  const [message, setMessage] = useState('')
  const selected = availableActions.find((candidate) => candidate === action) ?? ''
  const trimmed = message.trim()
  const needsMessage = selected === 'REQUEST_INFORMATION'
  const canConfirm = Boolean(selected) && (!needsMessage || trimmed.length > 0)

  function handleClose() {
    if (isPending) return
    setAction('')
    setMessage('')
    onClose()
  }

  function handleConfirm() {
    if (!selected || !canConfirm) return
    onConfirm({ action: selected, message: trimmed || null })
  }

  return (
    <Dialog open={open} onClose={handleClose} fullWidth maxWidth="sm">
      <DialogTitle sx={crmStyles.dialogTitleSx}>{t('respond.title')}</DialogTitle>
      <DialogContent>
        <Typography color="text.secondary" sx={{ mb: 2 }}>
          {t('respond.description', { name: opportunity.leadName })}
        </Typography>
        <FormControl disabled={isPending} sx={{ mb: 2 }}>
          <FormLabel id="respond-opportunity-action">{t('respond.actionLabel')}</FormLabel>
          <RadioGroup
            aria-labelledby="respond-opportunity-action"
            value={selected}
            onChange={(event) => setAction(event.target.value as OpportunityResponseAction)}
          >
            {availableActions.map((candidate) => (
              <FormControlLabel
                key={candidate}
                value={candidate}
                control={<Radio />}
                label={t(`respond.actions.${candidate}`)}
              />
            ))}
          </RadioGroup>
        </FormControl>
        <TextField
          fullWidth
          multiline
          minRows={3}
          label={t('respond.messageLabel')}
          helperText={needsMessage ? t('respond.messageRequired') : t('respond.messageHint')}
          value={message}
          disabled={isPending}
          required={needsMessage}
          onChange={(event) => setMessage(event.target.value.slice(0, messageMaxLength))}
        />
      </DialogContent>
      <DialogActions>
        <Button disabled={isPending} onClick={handleClose}>
          {t('actions.cancel')}
        </Button>
        <Button variant="contained" disabled={isPending || !canConfirm} onClick={handleConfirm}>
          {isPending ? <CircularProgress size={20} /> : t('respond.confirm')}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
