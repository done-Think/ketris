import BarChartOutlinedIcon from '@mui/icons-material/BarChartOutlined'
import CalendarTodayOutlinedIcon from '@mui/icons-material/CalendarTodayOutlined'
import DescriptionOutlinedIcon from '@mui/icons-material/DescriptionOutlined'
import HomeWorkOutlinedIcon from '@mui/icons-material/HomeWorkOutlined'
import InsertChartOutlinedRoundedIcon from '@mui/icons-material/InsertChartOutlinedRounded'
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined'
import BuildOutlinedIcon from '@mui/icons-material/BuildOutlined'
import PaletteOutlinedIcon from '@mui/icons-material/PaletteOutlined'
import PeopleAltOutlinedIcon from '@mui/icons-material/PeopleAltOutlined'
import PeopleOutlineIcon from '@mui/icons-material/PeopleOutline'
import ViewKanbanOutlinedIcon from '@mui/icons-material/ViewKanbanOutlined'
import FaceRetouchingNaturalOutlinedIcon from '@mui/icons-material/FaceRetouchingNaturalOutlined'
import FormatListBulletedRoundedIcon from '@mui/icons-material/FormatListBulletedRounded'
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined'
import FactCheckOutlinedIcon from '@mui/icons-material/FactCheckOutlined'
import UploadFileOutlinedIcon from '@mui/icons-material/UploadFileOutlined'
import WorkspacePremiumOutlinedIcon from '@mui/icons-material/WorkspacePremiumOutlined'
import AccountBalanceWalletOutlinedIcon from '@mui/icons-material/AccountBalanceWalletOutlined'

import type { AppShellNavItem } from '@shared/types/app-shell'

export const appShellNavigationItems: readonly AppShellNavItem[] = [
  {
    labelKey: 'dashboard',
    href: '/dashboard',
    icon: BarChartOutlinedIcon,
  },
  { labelKey: 'pipeline', href: '/crm', icon: ViewKanbanOutlinedIcon },
  {
    labelKey: 'contacts',
    href: '/crm/contacts',
    icon: PeopleOutlineIcon,
  },
  {
    labelKey: 'leads',
    href: '/dashboard/leads',
    icon: PeopleAltOutlinedIcon,
  },
  {
    labelKey: 'team',
    href: '/dashboard/team',
    icon: PeopleAltOutlinedIcon,
  },
  { labelKey: 'properties', href: '/dashboard/properties', icon: HomeWorkOutlinedIcon },
  {
    labelKey: 'contracts',
    profileLabelKeys: { RENTER: 'myRental' },
    href: '/dashboard/contracts',
    icon: DescriptionOutlinedIcon,
  },
  {
    labelKey: 'faceCheck',
    href: '/dashboard/face_check',
    icon: FaceRetouchingNaturalOutlinedIcon,
    children: [
      {
        labelKey: 'faceCheckSessions',
        href: '/dashboard/face_check/sessions',
        icon: FormatListBulletedRoundedIcon,
      },
      {
        labelKey: 'faceCheckSettings',
        href: '/dashboard/face_check/settings',
        icon: SettingsOutlinedIcon,
      },
    ],
  },
  {
    labelKey: 'faceCheckMyVerifications',
    href: '/dashboard/face_check/my-verifications',
    icon: FactCheckOutlinedIcon,
  },
  {
    labelKey: 'publicProfile',
    href: '/dashboard/public-profile',
    icon: PaletteOutlinedIcon,
  },
  {
    labelKey: 'agencyPublicProfile',
    href: '/dashboard/public-profile/agency',
    icon: PaletteOutlinedIcon,
  },
  { labelKey: 'agenda', href: '/dashboard/agenda', icon: CalendarTodayOutlinedIcon },
  {
    labelKey: 'maintenance',
    href: '/dashboard/maintenance',
    icon: BuildOutlinedIcon,
  },
  {
    labelKey: 'ownerStatement',
    href: '/dashboard/owner-statement',
    icon: AccountBalanceWalletOutlinedIcon,
  },
  {
    labelKey: 'finance',
    href: '/dashboard/finance',
    icon: InsertChartOutlinedRoundedIcon,
  },
  {
    labelKey: 'charges',
    href: '/dashboard/finance/charges',
    icon: ReceiptLongOutlinedIcon,
  },
  { labelKey: 'dataImport', href: '/dashboard/import', icon: UploadFileOutlinedIcon },
  { labelKey: 'plan', href: '/dashboard/plan', icon: WorkspacePremiumOutlinedIcon },
]
