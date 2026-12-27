import { createLocalizedMetadata } from '@/i18n/metadata'
import type { LocaleRoutePageProps } from '@/i18n/types/route.types'
import { RoleGuard } from '@shared/components/layout'
import { OwnerStatementPage } from '@modules/financial'
import { ContractReviewPrompts } from '@modules/contracts/review-prompt'

export const generateMetadata = async ({ params }: LocaleRoutePageProps) => {
  const { locale } = await params

  return createLocalizedMetadata('charges.ownerStatement.metadata', locale)
}

export default function DashboardOwnerStatementPage() {
  return (
    <RoleGuard allowedRoles={['OWNER', 'PROPERTY_OWNER']}>
      <OwnerStatementPage notice={<ContractReviewPrompts />} />
    </RoleGuard>
  )
}
