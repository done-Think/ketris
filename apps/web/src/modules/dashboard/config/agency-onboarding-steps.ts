import GroupAddOutlinedIcon from '@mui/icons-material/GroupAddOutlined'
import HomeWorkOutlinedIcon from '@mui/icons-material/HomeWorkOutlined'
import PostAddOutlinedIcon from '@mui/icons-material/PostAddOutlined'
import StorefrontOutlinedIcon from '@mui/icons-material/StorefrontOutlined'

import type {
  AgencyOnboardingStepConfig,
  AgencyOnboardingStepKey,
} from '../types/agency-onboarding'

export const agencyOnboardingStepConfig = {
  PUBLISH_PROFILE: {
    translationKey: 'publishProfile',
    href: '/dashboard/public-profile/agency',
    icon: StorefrontOutlinedIcon,
  },
  INVITE_TEAM: {
    translationKey: 'inviteTeam',
    href: '/dashboard/team',
    icon: GroupAddOutlinedIcon,
  },
  ADD_PROPERTY: {
    translationKey: 'addProperty',
    href: '/dashboard/properties/new',
    icon: HomeWorkOutlinedIcon,
  },
  CREATE_CONTRACT: {
    translationKey: 'createContract',
    href: '/dashboard/contracts/new',
    icon: PostAddOutlinedIcon,
  },
} as const satisfies Record<AgencyOnboardingStepKey, AgencyOnboardingStepConfig>
