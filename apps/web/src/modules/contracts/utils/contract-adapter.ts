import { parseRateText } from '@shared/schemas/late-fee-rate-schema'

import type { ContractPresentation } from '../types/presentation'
import type { ApiContract, ApiContractListItem, CreateContractPayload } from '../types/service'
import type { ContractListItem, CreateContractFormValues } from '../types/contract'
import {
  adjustmentIndexSchema,
  contractTypeSchema,
  guaranteeTypeSchema,
} from '../schemas/create-contract-schema'

export function mapContractListItemFromApi(
  item: ApiContractListItem,
  presentation: ContractPresentation,
  viewerTenantId?: string,
): ContractListItem {
  return {
    canEdit: item.canEdit,
    managedBy: viewerTenantId && item.tenantId !== viewerTenantId ? item.agencyName : null,
    id: item.id,
    code: item.code,
    title: item.propertyTitle,
    property: item.propertyTitle,
    propertyAddress: item.propertyAddress,
    propertyId: item.propertyId,
    owner: item.ownerName ?? '',
    tenant: item.tenantName ?? '',
    status: item.status,
    type: item.type,
    startDate: presentation.date(item.startDate),
    endDate: presentation.date(item.endDate),
    amount: presentation.money(item.amount),
    adjustment: '',
    paymentDay: '',
    guarantee: '',
    lateFeeRate: '',
    monthlyInterestRate: '',
    notes: '',
    updatedAt: presentation.date(item.updatedAt),
  }
}

export function mapContractFromApi(
  contract: ApiContract,
  presentation: ContractPresentation,
): ContractListItem {
  const owner = contract.parties.find((party) => party.role === 'LANDLORD')
  const tenant = contract.parties.find((party) => party.role === 'RENTER')

  return {
    managedBy: null,
    canEdit:
      ['DRAFT', 'IN_REVIEW', 'AWAITING_SIGNATURE'].includes(contract.status) &&
      !contract.parties.some((party) => party.signatureStatus === 'SIGNED'),
    id: contract.id,
    code: contract.code,
    title: contract.property.title ?? contract.propertyId,
    property: contract.property.title ?? contract.propertyId,
    propertyAddress: contract.property.address ?? '',
    propertyId: contract.propertyId,
    owner: owner?.name ?? '',
    tenant: tenant?.name ?? '',
    status: contract.status,
    type: contract.type,
    startDate: presentation.date(contract.startDate),
    endDate: presentation.date(contract.endDate),
    amount: presentation.money(contract.amount),
    adjustment: presentation.adjustment(contract.adjustmentIndex),
    paymentDay: presentation.paymentDay(contract.dueDay),
    guarantee: presentation.guarantee(contract.guaranteeType),
    lateFeeRate: presentation.lateFeeRate(contract.lateFeeRate),
    monthlyInterestRate: presentation.monthlyInterestRate(contract.monthlyInterestRate),
    notes: contract.notes ?? '',
    updatedAt: presentation.date(contract.updatedAt),
  }
}

function parseBrDate(value: string): string {
  const [day, month, year] = value.split('/')
  return `${year}-${month}-${day}`
}

export function buildCreateContractPayload(
  values: CreateContractFormValues,
): CreateContractPayload {
  const hasGuarantor = values.hasGuarantor || values.guaranteeType === 'GUARANTOR'

  return {
    opportunityId: values.opportunityId,
    amount: values.amount,
    type: contractTypeSchema.parse(values.contractType),
    dueDay: Number(values.dueDay),
    startDate: parseBrDate(values.startDate),
    endDate: parseBrDate(values.endDate),
    adjustmentIndex: adjustmentIndexSchema.parse(values.adjustmentIndex),
    guaranteeType: guaranteeTypeSchema.parse(values.guaranteeType),
    notes: values.notes.trim() || null,
    lateFeeRate: parseRateText(values.lateFeeRate) ?? undefined,
    monthlyInterestRate: parseRateText(values.monthlyInterestRate) ?? undefined,
    owner: {
      name: values.ownerName,
      cpf: values.ownerCpf,
      email: values.ownerEmail,
      phone: values.ownerPhone.trim(),
    },
    tenant: {
      name: values.tenantName,
      cpf: values.tenantCpf,
      email: values.tenantEmail,
      phone: values.tenantPhone.trim(),
    },
    guarantor: hasGuarantor
      ? {
          name: values.guarantorName,
          cpf: values.guarantorCpf,
          email: values.guarantorEmail,
          phone: values.guarantorPhone.trim(),
        }
      : null,
  }
}
