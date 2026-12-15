import { CurrentUserProfilePage } from '@modules/auth/components/CurrentUserProfilePage'
import { InstagramConnectionCard } from '@modules/instagram'

export default function DashboardProfilePage() {
  return <CurrentUserProfilePage slots={{ integrations: <InstagramConnectionCard /> }} />
}
