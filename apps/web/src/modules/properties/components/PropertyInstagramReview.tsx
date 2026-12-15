import { useController, useWatch } from 'react-hook-form'
import { useFormatter } from 'next-intl'
import { formatCurrency } from '@shared/lib/utils/format'
import type { PropertyInstagramReviewProps } from '../types/dashboard-property'
import { createPropertyPublishingOptions } from '../config/dashboard-property-ui'

export function PropertyInstagramReview({
  control,
  renderInstagramReview,
}: PropertyInstagramReviewProps) {
  const formatter = useFormatter()
  const enabled = useController({ control, name: 'instagramEnabled' })
  const caption = useController({ control, name: 'instagramCaption' })
  const images = useController({ control, name: 'instagramImageUrls' })
  const crops = useController({ control, name: 'instagramImageCrops' })
  const values = useWatch({ control })
  const availableImages = [
    ...new Set(
      (values.media ?? []).map((item) => item.url).filter((url): url is string => Boolean(url)),
    ),
  ]
  return renderInstagramReview({
    enabled: Boolean(enabled.field.value),
    onEnabledChange: enabled.field.onChange,
    caption: caption.field.value ?? '',
    onCaptionChange: caption.field.onChange,
    selected: images.field.value ?? [],
    onSelectionChange: images.field.onChange,
    crops: crops.field.value ?? [],
    onCropsChange: crops.field.onChange,
    images: availableImages,
    defaultCaption:
      `${values.title ?? ''}\n${values.neighborhood ?? ''}, ${values.city ?? ''}\n${formatCurrency(values.mainValue ?? 0, formatter.number)}\n\n${values.description ?? ''}`.slice(
        0,
        2200,
      ),
    websiteSelected: Boolean(
      values.publishingOptions?.includes(createPropertyPublishingOptions[0]),
    ),
    photosError: Boolean(images.fieldState.error),
  })
}
