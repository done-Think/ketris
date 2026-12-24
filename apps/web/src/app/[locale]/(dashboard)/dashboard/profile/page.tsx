import { CurrentUserProfilePage } from '@modules/auth/components/CurrentUserProfilePage'
import { HiddenWhileOverdue, TenantPlanSummaryCard } from '@modules/dashboard'
import { InstagramConnectionCard } from '@modules/instagram'

export default function DashboardProfilePage() {
  return (
    <CurrentUserProfilePage
      slots={{
        plan: <TenantPlanSummaryCard />,
        integrations: (
          <HiddenWhileOverdue>
            <InstagramConnectionCard />
          </HiddenWhileOverdue>
        ),
      }}
    />
  )
}
