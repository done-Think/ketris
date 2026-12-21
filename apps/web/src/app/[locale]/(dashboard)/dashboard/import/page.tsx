import { createLocalizedMetadata } from '@/i18n/metadata'
import type { LocaleRoutePageProps } from '@/i18n/types/route.types'
import { DataImportPage } from '@modules/data-import'

export const generateMetadata = async ({ params }: LocaleRoutePageProps) => {
  const { locale } = await params

  return createLocalizedMetadata('imports.metadata', locale)
}

export default function DashboardImportPage() {
  return <DataImportPage />
}
