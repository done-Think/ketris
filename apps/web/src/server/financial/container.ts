import 'server-only'
import { randomUUID } from 'node:crypto'

import { CancelChargeUseCase } from './application/use-cases/cancel-charge.use-case'
import { WaiveChargeLateFeesUseCase } from './application/use-cases/waive-charge-late-fees.use-case'
import { CreateChargeUseCase } from './application/use-cases/create-charge.use-case'
import { DeleteChargeUseCase } from './application/use-cases/delete-charge.use-case'
import { DownloadChargeReceiptUseCase } from './application/use-cases/download-charge-receipt.use-case'
import { ExportChargesUseCase } from './application/use-cases/export-charges.use-case'
import { ExportOwnerIncomeReportUseCase } from './application/use-cases/export-owner-income-report.use-case'
import { ExportOwnerStatementUseCase } from './application/use-cases/export-owner-statement.use-case'
import { GetChargeUseCase } from './application/use-cases/get-charge.use-case'
import { GetFinancialSummaryUseCase } from './application/use-cases/get-financial-summary.use-case'
import { GetLateFeeSettingsUseCase } from './application/use-cases/get-late-fee-settings.use-case'
import { GetOwnerStatementUseCase } from './application/use-cases/get-owner-statement.use-case'
import { InitChargeReceiptUploadUseCase } from './application/use-cases/init-charge-receipt-upload.use-case'
import { ListChargeHistoryUseCase } from './application/use-cases/list-charge-history.use-case'
import { ListChargesUseCase } from './application/use-cases/list-charges.use-case'
import { RegisterChargePaymentUseCase } from './application/use-cases/register-charge-payment.use-case'
import { ReverseChargePaymentUseCase } from './application/use-cases/reverse-charge-payment.use-case'
import { UpdateChargeUseCase } from './application/use-cases/update-charge.use-case'
import { UpdateLateFeeSettingsUseCase } from './application/use-cases/update-late-fee-settings.use-case'
import { JoseChargeReceiptUploadTickets } from './infrastructure/jose-charge-receipt-upload-tickets'
import { PdfLibOwnerIncomeReportRenderer } from './infrastructure/pdf-lib-owner-income-report-renderer'
import { PdfLibOwnerStatementRenderer } from './infrastructure/pdf-lib-owner-statement-renderer'
import { PrismaChargeRepository } from './infrastructure/prisma-charge.repository'
import { PrismaLateFeeSettingsRepository } from './infrastructure/prisma-late-fee-settings.repository'
import { PrismaOwnerStatementRepository } from './infrastructure/prisma-owner-statement.repository'
import { S3ChargeReceiptStorage } from './infrastructure/s3-charge-receipt-storage'

const chargeRepository = new PrismaChargeRepository()
const receiptStorage = new S3ChargeReceiptStorage()
const receiptTickets = new JoseChargeReceiptUploadTickets()
const lateFeeSettingsRepository = new PrismaLateFeeSettingsRepository()
const ownerStatementRepository = new PrismaOwnerStatementRepository()

export const financialContainer = {
  createChargeUseCase: new CreateChargeUseCase(chargeRepository),
  listChargesUseCase: new ListChargesUseCase(chargeRepository),
  getChargeUseCase: new GetChargeUseCase(chargeRepository),
  updateChargeUseCase: new UpdateChargeUseCase(chargeRepository),
  deleteChargeUseCase: new DeleteChargeUseCase(chargeRepository),
  cancelChargeUseCase: new CancelChargeUseCase(chargeRepository),
  waiveChargeLateFeesUseCase: new WaiveChargeLateFeesUseCase(chargeRepository),
  reverseChargePaymentUseCase: new ReverseChargePaymentUseCase(chargeRepository),
  listChargeHistoryUseCase: new ListChargeHistoryUseCase(chargeRepository),
  registerChargePaymentUseCase: new RegisterChargePaymentUseCase(
    chargeRepository,
    receiptStorage,
    receiptTickets,
  ),
  initChargeReceiptUploadUseCase: new InitChargeReceiptUploadUseCase(
    chargeRepository,
    receiptStorage,
    receiptTickets,
    { generate: randomUUID },
  ),
  downloadChargeReceiptUseCase: new DownloadChargeReceiptUseCase(chargeRepository, receiptStorage),
  getFinancialSummaryUseCase: new GetFinancialSummaryUseCase(chargeRepository),
  exportChargesUseCase: new ExportChargesUseCase(chargeRepository),
  getLateFeeSettingsUseCase: new GetLateFeeSettingsUseCase(lateFeeSettingsRepository),
  updateLateFeeSettingsUseCase: new UpdateLateFeeSettingsUseCase(lateFeeSettingsRepository),
  getOwnerStatementUseCase: new GetOwnerStatementUseCase(ownerStatementRepository),
  exportOwnerStatementUseCase: new ExportOwnerStatementUseCase(
    ownerStatementRepository,
    new PdfLibOwnerStatementRenderer(),
  ),
  exportOwnerIncomeReportUseCase: new ExportOwnerIncomeReportUseCase(
    ownerStatementRepository,
    new PdfLibOwnerIncomeReportRenderer(),
  ),
}
