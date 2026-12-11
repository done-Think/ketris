'use client'

import { useState } from 'react'
import { Button, MenuItem, Stack, TextField } from '@mui/material'
import { useTranslations } from 'next-intl'
import type { InspectionItemCondition, InspectionItemPayload } from '../../../types/inspection'
import { inspectionConditions } from './inspection-conditions'

interface InspectionItemFormProps {
  rooms: string[]
  pending: boolean
  onSubmit: (payload: InspectionItemPayload) => Promise<unknown>
}

export function InspectionItemForm({ rooms, pending, onSubmit }: InspectionItemFormProps) {
  const t = useTranslations('contracts.inspections.form')
  const conditions = useTranslations('contracts.inspections.conditions')
  const [room, setRoom] = useState(rooms.at(-1) ?? '')
  const [name, setName] = useState('')
  const [condition, setCondition] = useState<InspectionItemCondition>('GOOD')
  const [notes, setNotes] = useState('')
  const ready = room.trim() !== '' && name.trim() !== ''

  const submit = async () => {
    await onSubmit({ room, name, condition, notes: notes.trim() || null })
    setName('')
    setNotes('')
  }

  return (
    <Stack spacing={1.5}>
      <TextField
        label={t('room')}
        value={room}
        onChange={(event) => setRoom(event.target.value)}
        size="small"
        slotProps={{ htmlInput: { list: 'inspection-rooms', maxLength: 80 } }}
      />
      <datalist id="inspection-rooms">
        {rooms.map((entry) => (
          <option key={entry} value={entry} />
        ))}
      </datalist>
      <TextField
        label={t('name')}
        value={name}
        onChange={(event) => setName(event.target.value)}
        size="small"
        slotProps={{ htmlInput: { maxLength: 120 } }}
      />
      <TextField
        select
        label={t('condition')}
        value={condition}
        onChange={(event) => setCondition(event.target.value as InspectionItemCondition)}
        size="small"
      >
        {inspectionConditions.map((value) => (
          <MenuItem key={value} value={value}>
            {conditions(value)}
          </MenuItem>
        ))}
      </TextField>
      <TextField
        label={t('notes')}
        value={notes}
        onChange={(event) => setNotes(event.target.value)}
        size="small"
        multiline
        minRows={2}
        slotProps={{ htmlInput: { maxLength: 1000 } }}
      />
      <Button variant="outlined" disabled={!ready || pending} onClick={submit}>
        {t('add')}
      </Button>
    </Stack>
  )
}
