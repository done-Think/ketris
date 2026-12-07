import type { PublicProfileStatus } from './public-profile-status'

export type UserWithProfileRow = {
  id: string
  tenantId: string
  name: string
  email: string
  avatarUrl: string | null
  tenant: { name: string }
  publicProfile: {
    displayName: string
    headline: string | null
    summary: string | null
    creci: string | null
    phone: string | null
    region: string | null
    coverage: string[]
    segments: string[]
    availability: string | null
    primaryColor: string | null
    secondaryColor: string | null
    backgroundColor: string | null
    avatarUrl: string | null
    bannerUrl: string | null
    status: PublicProfileStatus
    publishedAt: Date | null
  } | null
}
