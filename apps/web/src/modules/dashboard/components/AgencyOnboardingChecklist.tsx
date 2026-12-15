'use client'

import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded'
import { Box, Button, Chip, LinearProgress, Stack, Typography } from '@mui/material'
import { useTranslations } from 'next-intl'

import { Link } from '@/i18n/navigation'
import { DashboardPanel } from '@shared/components/ui/DashboardPanel'

import { agencyOnboardingStepConfig } from '../config/agency-onboarding-steps'
import type { AgencyOnboardingChecklistProps } from '../types/agency-onboarding'
import { getAgencyOnboardingProgress } from '../utils/agency-onboarding'
import { getStepIconStyles, styles } from '../styles/agency-onboarding-checklist.styles'

export function AgencyOnboardingChecklist({
  onboarding,
  dismissing,
  onDismiss,
}: AgencyOnboardingChecklistProps) {
  const t = useTranslations('dashboard.agencyOverview.onboarding')
  const progress = getAgencyOnboardingProgress(onboarding)

  return (
    <Box component="section" aria-labelledby="agency-onboarding-title">
      <DashboardPanel>
        <Box sx={styles.panel}>
          <Stack direction="row" spacing={1.5} sx={styles.header}>
            <Box sx={styles.heading}>
              <Typography id="agency-onboarding-title" component="h2" sx={styles.title}>
                {t('title')}
              </Typography>
              <Typography sx={styles.subtitle}>{t('subtitle')}</Typography>
            </Box>
            <Button
              variant="text"
              color="inherit"
              onClick={onDismiss}
              disabled={dismissing}
              sx={styles.dismiss}
            >
              {t('dismiss')}
            </Button>
          </Stack>

          <Box sx={styles.progress}>
            <Typography sx={styles.progressText}>
              {t('progress', { completed: progress.completed, total: progress.total })}
            </Typography>
            <LinearProgress
              variant="determinate"
              value={progress.percentage}
              aria-label={t('progressLabel')}
              sx={styles.progressBar}
            />
          </Box>

          <Stack component="ol" sx={styles.list}>
            {onboarding.steps.map((step) => {
              const config = agencyOnboardingStepConfig[step.key]
              const StepIcon = step.completed ? CheckCircleRoundedIcon : config.icon

              return (
                <Stack component="li" key={step.key} sx={styles.item}>
                  <Box sx={getStepIconStyles(step.completed)}>
                    <StepIcon />
                  </Box>
                  <Box sx={styles.stepText}>
                    <Typography component="h3" sx={styles.stepTitle}>
                      {t(`steps.${config.translationKey}.title`)}
                    </Typography>
                    <Typography sx={styles.stepDescription}>
                      {t(`steps.${config.translationKey}.description`)}
                    </Typography>
                  </Box>
                  {step.completed ? (
                    <Chip label={t('completed')} size="small" sx={styles.completedChip} />
                  ) : (
                    <Button
                      component={Link}
                      href={config.href}
                      variant="outlined"
                      size="small"
                      sx={styles.action}
                    >
                      {t(`steps.${config.translationKey}.action`)}
                    </Button>
                  )}
                </Stack>
              )
            })}
          </Stack>
        </Box>
      </DashboardPanel>
    </Box>
  )
}
