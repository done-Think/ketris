import { tenantDomainKey } from '@shared/config/query-domains'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { keepPreviousInScope, useQueryScope } from '@shared/hooks/use-query-scope'

import { financialQueryKeys } from '../config/financial-query-keys'
import { financialService } from '../services/financial-service'
import type {
  ChargeFormValues,
  ChargeListRow,
  PaymentFormValues,
  ReasonFormValues,
  WaiveLateFeesFormValues,
} from '../types/charge'
import type { ApiCharge, ChargeListFilters, UpdateLateFeeSettingsPayload } from '../types/service'
import type {
  OwnerIncomeReportRequest,
  OwnerStatementExportRequest,
} from '../types/owner-statement'
import {
  buildCreateChargePayload,
  buildUpdateChargePayload,
  mapChargeFromApi,
  mapChargeListItemFromApi,
  mapHistoryEventFromApi,
} from '../utils/charge-adapter'
import { downloadFile } from '../utils/download-file'

function useFinancialScope() {
  const { scope, tenantId, role } = useQueryScope()

  return { tenantId: tenantId ?? '', scope, role, enabled: Boolean(tenantId) }
}

function useInvalidateFinancial() {
  const queryClient = useQueryClient()
  const { tenantId, scope } = useFinancialScope()

  return (charge?: ApiCharge) => {
    if (charge) {
      queryClient.setQueryData(financialQueryKeys.chargeDetail(tenantId, scope, charge.id), charge)
    }
    void queryClient.invalidateQueries({ queryKey: financialQueryKeys.tenant(tenantId) })
    void queryClient.invalidateQueries({ queryKey: tenantDomainKey('dashboard', tenantId) })
  }
}

export function useCharges(filters: ChargeListFilters) {
  const { tenantId, scope, enabled } = useFinancialScope()

  return useQuery({
    queryKey: financialQueryKeys.chargesList(tenantId, scope, filters),
    queryFn: () => financialService.listCharges(filters),
    enabled,
    meta: { scope },
    placeholderData: keepPreviousInScope(scope),
  })
}

export function useContractCharges(contractId: string) {
  const { tenantId, scope, enabled } = useFinancialScope()

  return useQuery({
    queryKey: financialQueryKeys.contractCharges(tenantId, scope, contractId),
    queryFn: () => financialService.listContractCharges(contractId),
    select: (items) => items.map(mapChargeListItemFromApi),
    enabled: enabled && Boolean(contractId),
  })
}

export function useCharge(chargeId: string) {
  const { tenantId, scope, enabled } = useFinancialScope()

  return useQuery({
    queryKey: financialQueryKeys.chargeDetail(tenantId, scope, chargeId),
    queryFn: () => financialService.getCharge(chargeId),
    select: mapChargeFromApi,
    enabled: enabled && Boolean(chargeId),
  })
}

export function useChargeHistory(chargeId: string) {
  const { tenantId, scope, role, enabled } = useFinancialScope()

  return useQuery({
    queryKey: financialQueryKeys.chargeHistory(tenantId, scope, chargeId),
    queryFn: () => financialService.getHistory(chargeId),
    select: (data) => data.events.map(mapHistoryEventFromApi),
    enabled: enabled && role === 'OWNER',
  })
}

export function useFinancialSummary(month?: string) {
  const { tenantId, scope, role, enabled } = useFinancialScope()

  return useQuery({
    queryKey: financialQueryKeys.summary(tenantId, scope, month ?? null),
    queryFn: () => financialService.getSummary(month),
    enabled: enabled && role === 'OWNER',
    meta: { scope },
    placeholderData: keepPreviousInScope(scope),
  })
}

export function useOwnerStatement(month: string) {
  const { tenantId, scope, enabled } = useFinancialScope()

  return useQuery({
    queryKey: financialQueryKeys.ownerStatement(tenantId, scope, month),
    queryFn: () => financialService.getOwnerStatement(month),
    enabled,
    meta: { scope },
    placeholderData: keepPreviousInScope(scope),
  })
}

export function useLateFeeSettings() {
  const { tenantId, enabled } = useFinancialScope()

  return useQuery({
    queryKey: financialQueryKeys.lateFeeSettings(tenantId),
    queryFn: () => financialService.getLateFeeSettings(),
    enabled,
  })
}

export function useUpdateLateFeeSettings() {
  const queryClient = useQueryClient()
  const { tenantId } = useFinancialScope()
  const invalidate = useInvalidateFinancial()

  return useMutation({
    mutationFn: (payload: UpdateLateFeeSettingsPayload) =>
      financialService.updateLateFeeSettings(payload),
    onSuccess: (settings) => {
      queryClient.setQueryData(financialQueryKeys.lateFeeSettings(tenantId), settings)
      invalidate()
    },
  })
}

export function useCreateCharge() {
  const invalidate = useInvalidateFinancial()

  return useMutation({
    mutationFn: (values: ChargeFormValues) =>
      financialService.createCharge(buildCreateChargePayload(values)),
    onSuccess: (charge) => invalidate(charge),
  })
}

export function useUpdateCharge() {
  const invalidate = useInvalidateFinancial()

  return useMutation({
    mutationFn: ({ charge, values }: { charge: ChargeListRow; values: ChargeFormValues }) =>
      financialService.updateCharge(charge.id, buildUpdateChargePayload(charge, values)),
    onSuccess: (charge) => invalidate(charge),
  })
}

export function useDeleteCharge() {
  const invalidate = useInvalidateFinancial()

  return useMutation({
    mutationFn: (chargeId: string) => financialService.deleteCharge(chargeId),
    onSuccess: () => invalidate(),
  })
}

export function useCancelCharge() {
  const invalidate = useInvalidateFinancial()

  return useMutation({
    mutationFn: ({ chargeId, values }: { chargeId: string; values: ReasonFormValues }) =>
      financialService.cancelCharge(chargeId, { reason: values.reason.trim() }),
    onSuccess: (charge) => invalidate(charge),
  })
}

export function useReverseChargePayment() {
  const invalidate = useInvalidateFinancial()

  return useMutation({
    mutationFn: ({ chargeId, values }: { chargeId: string; values: ReasonFormValues }) =>
      financialService.reversePayment(chargeId, { reason: values.reason.trim() }),
    onSuccess: (charge) => invalidate(charge),
  })
}

export function useWaiveChargeLateFees() {
  const invalidate = useInvalidateFinancial()

  return useMutation({
    mutationFn: ({ chargeId, values }: { chargeId: string; values: WaiveLateFeesFormValues }) =>
      financialService.waiveLateFees(chargeId, { ...values, reason: values.reason.trim() }),
    onSuccess: (charge) => invalidate(charge),
  })
}

export function useRegisterChargePayment() {
  const invalidate = useInvalidateFinancial()

  return useMutation({
    mutationFn: async ({ chargeId, values }: { chargeId: string; values: PaymentFormValues }) => {
      const receiptUploadToken = values.receipt
        ? await financialService.uploadReceipt(chargeId, values.receipt)
        : undefined

      return financialService.registerPayment(chargeId, {
        paidAt: values.paymentDate,
        paymentMethod: values.paymentMethod.trim(),
        ...(receiptUploadToken ? { receiptUploadToken } : {}),
      })
    },
    onSuccess: (charge) => invalidate(charge),
  })
}

export function useDownloadChargeReceipt(chargeId: string) {
  return useMutation({
    mutationFn: (receiptId: string) => financialService.downloadReceipt(chargeId, receiptId),
    onSuccess: ({ url }) => window.location.assign(url),
  })
}

export function useExportOwnerStatement() {
  return useMutation({
    mutationFn: (request: OwnerStatementExportRequest) =>
      financialService.exportOwnerStatement(request),
    onSuccess: (blob, { month, format }) =>
      downloadFile(blob, `extrato-proprietario-${month}.${format}`),
  })
}

export function useDownloadOwnerIncomeReport() {
  return useMutation({
    mutationFn: (request: OwnerIncomeReportRequest) =>
      financialService.downloadOwnerIncomeReport(request),
    onSuccess: (blob, { year }) => downloadFile(blob, `informe-rendimentos-${year}.pdf`),
  })
}

export function useExportCharges() {
  return useMutation({
    mutationFn: ({ month, locale }: { month: string; locale: string }) =>
      financialService.exportCharges(month, locale),
    onSuccess: (blob, { month }) => {
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `cobrancas-${month}.csv`
      link.click()
      URL.revokeObjectURL(url)
    },
  })
}
