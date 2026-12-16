import type { BuildTenantPlanFieldsParams, TenantPlanField } from '../types/tenant-plan'

export function buildTenantPlanFields({
  plan,
  t,
  money,
}: BuildTenantPlanFieldsParams): TenantPlanField[] {
  const { capacity } = plan

  return [
    {
      label: t('fields.accountType'),
      value: t('accountTypeValue', { accountType: plan.accountType }),
    },
    { label: t('fields.monthlyPrice'), value: money(plan.monthlyPrice) },
    {
      label: t('fields.usage'),
      value: t('usageValue', {
        unit: capacity.usageUnit,
        used: capacity.used,
        included: capacity.includedUnits,
      }),
    },
    {
      label: t('fields.extraUnitPrice'),
      value: capacity.blocksOverage
        ? t('noOverage')
        : t('extraUnitPriceValue', { unit: capacity.usageUnit, price: money(plan.extraUnitPrice) }),
    },
    {
      label: t('fields.estimatedCharge'),
      value: money(plan.monthlyCharge?.total ?? plan.monthlyPrice),
    },
  ]
}
