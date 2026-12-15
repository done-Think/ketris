import type { CreateDashboardPropertyFormOutput } from '../types/dashboard-property'
import type { PropertyInstagramPost } from '../types/instagram'

export function toPropertyInstagramPost(
  values: CreateDashboardPropertyFormOutput,
): PropertyInstagramPost | null {
  if (!values.instagramEnabled) return null
  return {
    caption: values.instagramCaption,
    imageUrls: values.instagramImageUrls,
    imageCrops: values.instagramImageCrops.filter((crop) =>
      values.instagramImageUrls.includes(crop.url),
    ),
  }
}
