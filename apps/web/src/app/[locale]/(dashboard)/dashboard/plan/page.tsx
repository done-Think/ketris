import { createLocalizedMetadata } from '@/i18n/metadata'
import type { LocaleRoutePageProps } from '@/i18n/types/route.types'
import { RoleGuard } from '@shared/components/layout'
import { TenantPlanPage } from '@modules/dashboard'

export const generateMetadata = async ({ params }: LocaleRoutePageProps) => {
  const { locale } = await params

  return createLocalizedMetadata('dashboard.metadata.plan', locale)
}

export default function DashboardPlanPage() {
  return (
    <RoleGuard allowedRoles={['OWNER']}>
      <TenantPlanPage />
    </RoleGuard>
  )
}
