import type { Mailer } from '@server/shared/email/mailer.port'
import { describeFailure } from '@server/shared/observability/describe-failure'
import type { FailureReporter } from '@server/shared/observability/failure-reporter.port'
import { normalizeEmail } from '@server/shared/normalize-email'
import type { AppLocale } from '@/i18n/types/locale.types'
import type { Contract } from '../domain/contract.entity'
import type { ContractRentAdjustment } from '../types/workflow'
import { buildContractRentAdjustmentEmail } from './contract-rent-adjustment-email'

/**
 * Tells every party the contract changed. The adjustment is already saved, so a delivery failure
 * is reported and counted but never undoes it. Returns how many e-mails could not be sent.
 */
export async function notifyRentAdjustment(
  mailer: Mailer,
  failures: FailureReporter,
  input: {
    contract: Contract
    previousAmount: number
    adjustment: ContractRentAdjustment
    locale: AppLocale
  },
): Promise<number> {
  const recipients = new Map<string, string>()
  for (const party of input.contract.parties) {
    const email = normalizeEmail(party.email)
    if (email && !recipients.has(email)) recipients.set(email, party.name)
  }
  let failed = 0
  for (const [email, partyName] of recipients) {
    try {
      await mailer.send({
        to: email,
        ...(await buildContractRentAdjustmentEmail({
          locale: input.locale,
          partyName,
          contractCode: input.contract.code,
          propertyTitle: input.contract.property.title,
          previousAmount: input.previousAmount,
          newAmount: input.adjustment.amount,
          effectiveFrom: input.adjustment.effectiveFrom,
          reason: input.adjustment.reason,
        })),
      })
    } catch (error) {
      failed += 1
      console.error('[contracts] Rent adjustment email delivery failed.', describeFailure(error))
      failures.report({ module: 'contracts', operation: 'rent_adjustment_email', error })
    }
  }
  return failed
}
