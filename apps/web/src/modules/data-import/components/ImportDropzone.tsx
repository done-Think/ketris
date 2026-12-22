'use client'

import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined'
import { Box, CircularProgress, Stack, Typography } from '@mui/material'
import { useTranslations } from 'next-intl'
import { useDropzone } from 'react-dropzone'

import {
  spreadsheetMaxBytes,
  spreadsheetMaxRows,
} from '@shared/contracts/imports/spreadsheet-limits'
import { dropzonePromptStyles, getDropzoneStyles } from '@shared/styles/dropzone.styles'
import { iconSize } from '@shared/theme/tokens'

import { importSpreadsheetAccept, importSpreadsheetMaxMb } from '../config/import-steps'
import type { ImportDropzoneProps } from '../types/data-import'

export function ImportDropzone({ disabled, onFile }: ImportDropzoneProps) {
  const t = useTranslations('imports.page')
  const dropzone = useDropzone({
    disabled,
    accept: importSpreadsheetAccept,
    maxSize: spreadsheetMaxBytes,
    multiple: false,
    onDropAccepted: ([file]) => onFile(file),
  })
  const rejected = dropzone.fileRejections.length > 0 || dropzone.isDragReject

  return (
    <Box {...dropzone.getRootProps()} sx={getDropzoneStyles(dropzone.isDragActive, rejected)}>
      <input {...dropzone.getInputProps()} />
      <Stack spacing={0.8} alignItems="center">
        {disabled ? (
          <CircularProgress size={iconSize.xl} />
        ) : (
          <CloudUploadOutlinedIcon sx={dropzonePromptStyles.icon} />
        )}
        <Typography sx={rejected ? dropzonePromptStyles.rejectText : dropzonePromptStyles.text}>
          {disabled
            ? t('reading')
            : rejected
              ? t('dropzoneReject', { maxMb: importSpreadsheetMaxMb })
              : t('dropzone')}
        </Typography>
        <Typography sx={dropzonePromptStyles.hint}>
          {t('dropzoneHint', { maxMb: importSpreadsheetMaxMb, maxRows: spreadsheetMaxRows })}
        </Typography>
      </Stack>
    </Box>
  )
}
