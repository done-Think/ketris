'use client'

import { useState } from 'react'
import { useSession } from 'next-auth/react'

import { styles } from '../styles/property-form-page.styles'

import { useForm, useWatch } from 'react-hook-form'
import { Alert, Button, Divider } from '@mui/material'
import { useTranslations } from 'next-intl'
import { useSnackbar } from 'notistack'

import { useRouter } from '@/i18n/navigation'

import { createPropertyPublishingOptions } from '../config/dashboard-property-ui'

import { usePropertyFormWizard } from '../hooks/use-property-form-wizard'
import { usePropertyMediaUploadsPending } from '../hooks/use-properties'
import { useCreateAndPublishProperty } from '../hooks/use-create-and-publish-property'
import { useDashboardPropertyResolver } from '../hooks/use-dashboard-property-schema'
import { createDashboardPropertyDefaultValues } from '../schemas/create-dashboard-property-schema'
import type {
  CreateDashboardPropertyFormOutput,
  CreatePropertyDashboardPageProps,
  CreateDashboardPropertyFormValues,
} from '../types/dashboard-property'
import { extractErrorMessage } from '@shared/utils/error-message'
import { toPropertyPayload } from '../utils/to-property-payload'
import { toPropertyInstagramPost } from '../utils/to-property-instagram-post'
import { addressLocationNotice } from '../utils/property-adapter'
import { CreatePropertyActions } from './CreatePropertyActions'
import { CreatePropertyStepFields } from './CreatePropertyStepFields'
import { SubscriptionRequiredDialog } from './SubscriptionRequiredDialog'
import { PropertyFormLayout } from './PropertyFormLayout'
import { isSubscriptionRequired } from '../utils/is-subscription-required'

export function CreatePropertyDashboardPage({
  renderInstagramReview,
  queueInstagramPublication,
  renderSubscriptionActivation,
}: CreatePropertyDashboardPageProps = {}) {
  const t = useTranslations('properties.create')
  const { enqueueSnackbar } = useSnackbar()
  const router = useRouter()
  const { data: session } = useSession()
  const canChooseOwner = session?.role === 'OWNER' || session?.role === 'AGENT'
  const createAndPublish = useCreateAndPublishProperty(queueInstagramPublication)
  const [subscriptionPropertyId, setSubscriptionPropertyId] = useState<string | null>(null)
  const { resumableProperty } = createAndPublish
  const isUploading = usePropertyMediaUploadsPending()
  const instagramT = useTranslations('properties.instagram')
  const propertyResolver = useDashboardPropertyResolver()
  const { control, handleSubmit, trigger, setValue, getValues } = useForm<
    CreateDashboardPropertyFormValues,
    unknown,
    CreateDashboardPropertyFormOutput
  >({
    defaultValues: createDashboardPropertyDefaultValues,
    resolver: propertyResolver,
  })
  const wizard = usePropertyFormWizard({ trigger, isUploading })
  const {
    activeStepIndex,
    maxVisitedStepIndex,
    activeStep,
    firstStep,
    lastStep,
    goToPreviousStep,
    goToNextStep,
  } = wizard
  const propertyPurpose = useWatch({ control, name: 'purpose' })
  const publishingOptions = useWatch({ control, name: 'publishingOptions' })
  const openProperty = (id: string) =>
    router.push({ pathname: '/dashboard/properties/[id]', params: { id } })
  const handleCreateSubmit = async (values: CreateDashboardPropertyFormOutput) => {
    if (isUploading) return
    const publish = values.publishingOptions.includes(createPropertyPublishingOptions[0])
    try {
      const result = await createAndPublish.submit({
        property: toPropertyPayload(values, {
          canChooseOwner,
          canManageBrokers: session?.role === 'OWNER',
        }),
        publish,
        instagram: publish ? toPropertyInstagramPost(values) : null,
      })
      if (!result) return
      if (result.website === 'failed' && isSubscriptionRequired(result.websiteErrorCode)) {
        setSubscriptionPropertyId(result.property.id)
        return
      }
      if (result.website === 'failed') {
        enqueueSnackbar(instagramT('sitePublishFailed'), { variant: 'warning' })
        openProperty(result.property.id)
        return
      }
      if (result.instagram === 'retryable') {
        enqueueSnackbar(instagramT('sitePublishedInstagramRetry'), { variant: 'warning' })
        return
      }
      if (result.instagram === 'failed')
        enqueueSnackbar(instagramT('sitePublishedInstagramFailed'), { variant: 'warning' })
      if (result.instagram === 'queued') enqueueSnackbar(instagramT('queued'), { variant: 'info' })
      enqueueSnackbar(t('createSuccess'), { variant: 'success' })
      const locationNotice = addressLocationNotice(result.property)
      if (locationNotice) enqueueSnackbar(t(locationNotice), { variant: 'warning' })
      openProperty(result.property.id)
    } catch (error) {
      enqueueSnackbar(
        extractErrorMessage(error, t('createError'), {
          PLAN_LIMIT_REACHED: t('planLimitReached'),
        }),
        { variant: 'error' },
      )
    }
  }

  return (
    <PropertyFormLayout
      title={t('title')}
      mobileTitle={t('mobileTitle')}
      activeStepIndex={activeStepIndex}
      maxVisitedStepIndex={maxVisitedStepIndex}
      isUploading={isUploading}
      onStepSelect={resumableProperty ? () => undefined : wizard.selectStep}
      onSubmit={(event) => handleSubmit(handleCreateSubmit, wizard.showErrors)(event)}
    >
      <CreatePropertyStepFields
        getValues={getValues}
        setValue={setValue}
        control={control}
        activeStepKey={activeStep.key}
        activeStepLabel={t(`steps.${activeStep.key}`)}
        propertyPurpose={propertyPurpose}
        renderInstagramReview={renderInstagramReview}
      />

      <Divider sx={styles.divider} />

      {resumableProperty ? (
        <Alert
          severity="warning"
          sx={styles.resumeAlert}
          action={
            <Button color="inherit" size="small" onClick={() => openProperty(resumableProperty.id)}>
              {t('openProperty')}
            </Button>
          }
        >
          {t('resumeNotice')}
        </Alert>
      ) : null}

      <CreatePropertyActions
        firstStep={firstStep || Boolean(resumableProperty)}
        lastStep={lastStep}
        isSubmitting={createAndPublish.isPending}
        isUploading={isUploading}
        onPreviousStep={goToPreviousStep}
        onNextStep={goToNextStep}
        submitLabel={
          resumableProperty
            ? t('resumePublish')
            : publishingOptions?.includes(createPropertyPublishingOptions[0])
              ? t('publish')
              : t('saveDraft')
        }
      />
      <SubscriptionRequiredDialog
        propertyId={subscriptionPropertyId}
        onClose={() => {
          if (subscriptionPropertyId) openProperty(subscriptionPropertyId)
          setSubscriptionPropertyId(null)
        }}
        renderSubscriptionActivation={renderSubscriptionActivation}
      />
    </PropertyFormLayout>
  )
}
