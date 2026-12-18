import { BaseService } from '@shared/lib/api/base-service'
import { fetchAllPages, totalPagesOf } from '@shared/lib/api/fetch-all-pages'
import { HttpClient, httpClient } from '@shared/lib/api/http-client'
import { uploadToSignedUrl } from '@shared/lib/api/signed-upload'
import { sha256Hex } from '@shared/utils/sha256-hex'

import type {
  ApiCharge,
  ApiChargeListItem,
  ChargeHistoryResponse,
  ChargeListFilters,
  ChargeReasonPayload,
  ChargeReceiptDownload,
  ChargeReceiptUploadAuthorization,
  ChargeResponse,
  CreateChargePayload,
  ApiLateFeeSettings,
  ApiOwnerStatement,
  FinancialSummary,
  ListChargesResponse,
  RegisterChargePaymentPayload,
  UpdateChargePayload,
  UpdateLateFeeSettingsPayload,
  WaiveChargeLateFeesPayload,
} from '../types/service'
import type {
  OwnerIncomeReportRequest,
  OwnerStatementExportRequest,
} from '../types/owner-statement'

export class FinancialService extends BaseService {
  private readonly path = '/financial'

  constructor(
    client: HttpClient = httpClient,
    private readonly storage = new HttpClient(''),
  ) {
    super(client)
  }

  listCharges(filters: ChargeListFilters = {}): Promise<ListChargesResponse> {
    const params = Object.fromEntries(
      Object.entries(filters)
        .filter(([, value]) => value !== undefined && value !== '')
        .map(([key, value]) => [key, String(value)]),
    )

    return this.http.get<ListChargesResponse>(`${this.path}/charges`, { params })
  }

  listContractCharges(contractId: string): Promise<ApiChargeListItem[]> {
    return fetchAllPages((page) =>
      this.listCharges({ type: 'RECEIVABLE', contractId, page, pageSize: 100 }).then((result) => ({
        items: result.items,
        totalPages: totalPagesOf(result.totalCount, result.items.length),
      })),
    )
  }

  getCharge(id: string): Promise<ApiCharge> {
    return this.http.get<ChargeResponse>(`${this.path}/charges/${id}`).then((data) => data.charge)
  }

  createCharge(payload: CreateChargePayload): Promise<ApiCharge> {
    return this.http
      .post<ChargeResponse>(`${this.path}/charges`, payload)
      .then((data) => data.charge)
  }

  updateCharge(id: string, payload: UpdateChargePayload): Promise<ApiCharge> {
    return this.http
      .patch<ChargeResponse>(`${this.path}/charges/${id}`, payload)
      .then((data) => data.charge)
  }

  deleteCharge(id: string): Promise<void> {
    return this.http.delete<void>(`${this.path}/charges/${id}`)
  }

  cancelCharge(id: string, payload: ChargeReasonPayload): Promise<ApiCharge> {
    return this.http
      .post<ChargeResponse>(`${this.path}/charges/${id}/cancel`, payload)
      .then((data) => data.charge)
  }

  reversePayment(id: string, payload: ChargeReasonPayload): Promise<ApiCharge> {
    return this.http
      .post<ChargeResponse>(`${this.path}/charges/${id}/payment-reversal`, payload)
      .then((data) => data.charge)
  }

  waiveLateFees(id: string, payload: WaiveChargeLateFeesPayload): Promise<ApiCharge> {
    return this.http
      .post<ChargeResponse>(`${this.path}/charges/${id}/late-fee-waiver`, payload)
      .then((data) => data.charge)
  }

  async uploadReceipt(id: string, file: File): Promise<string> {
    const authorization = await this.http.post<ChargeReceiptUploadAuthorization>(
      `${this.path}/charges/${id}/receipt-uploads`,
      { name: file.name, contentType: file.type, size: file.size, sha256: await sha256Hex(file) },
    )
    await uploadToSignedUrl(
      this.storage,
      { url: authorization.uploadUrl, headers: authorization.headers },
      file,
    )

    return authorization.uploadToken
  }

  registerPayment(id: string, payload: RegisterChargePaymentPayload): Promise<ApiCharge> {
    return this.http
      .post<ChargeResponse>(`${this.path}/charges/${id}/payment`, payload)
      .then((data) => data.charge)
  }

  getHistory(id: string): Promise<ChargeHistoryResponse> {
    return this.http.get<ChargeHistoryResponse>(`${this.path}/charges/${id}/history`)
  }

  downloadReceipt(id: string, receiptId: string): Promise<ChargeReceiptDownload> {
    return this.http.get<ChargeReceiptDownload>(
      `${this.path}/charges/${id}/receipts/${receiptId}/download`,
    )
  }

  exportCharges(month: string, locale: string): Promise<Blob> {
    return this.http.get<Blob>(`${this.path}/charges/export`, {
      params: { month, locale },
      responseType: 'blob',
    })
  }

  exportOwnerStatement({ month, locale, format }: OwnerStatementExportRequest): Promise<Blob> {
    return this.http.get<Blob>(`${this.path}/owner-statement/export`, {
      params: { month, locale, format },
      responseType: 'blob',
    })
  }

  downloadOwnerIncomeReport({ year, locale }: OwnerIncomeReportRequest): Promise<Blob> {
    return this.http.get<Blob>(`${this.path}/owner-statement/income-report`, {
      params: { year: String(year), locale },
      responseType: 'blob',
    })
  }

  getSummary(month?: string): Promise<FinancialSummary> {
    return this.http.get<FinancialSummary>(`${this.path}/summary`, {
      params: month ? { month } : undefined,
    })
  }

  getOwnerStatement(month: string): Promise<ApiOwnerStatement> {
    return this.http.get<ApiOwnerStatement>(`${this.path}/owner-statement`, { params: { month } })
  }

  getLateFeeSettings(): Promise<ApiLateFeeSettings> {
    return this.http.get<ApiLateFeeSettings>(`${this.path}/late-fee-settings`)
  }

  updateLateFeeSettings(payload: UpdateLateFeeSettingsPayload): Promise<ApiLateFeeSettings> {
    return this.http.put<ApiLateFeeSettings>(`${this.path}/late-fee-settings`, payload)
  }
}

export const financialService = new FinancialService()
