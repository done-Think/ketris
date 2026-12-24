import { SubscriptionPayerIncompleteError, TenantNotFoundError } from '../domain/errors'
import { toDateOnly } from '../domain/access-charge-schedule'
import type {
  AccessChargeRequest,
  CompleteAccessPayer,
  CreatedAccessCharge,
} from '../types/tenant-access-plan'
import type { AccessPaymentGateway } from './ports/access-payment-gateway.port'
import type {
  AccessPayer,
  TenantAccessPaymentRepository,
} from './ports/tenant-access-payment-repository.port'

export function completeAccessPayer(payer: AccessPayer): CompleteAccessPayer | null {
  if (!payer.email || !payer.cpfCnpj) return null
  return { ...payer, email: payer.email, cpfCnpj: payer.cpfCnpj }
}

export async function requireAccessPayer(
  payments: TenantAccessPaymentRepository,
  tenantId: string,
): Promise<CompleteAccessPayer> {
  const payer = await payments.findPayer(tenantId)
  if (!payer) throw new TenantNotFoundError()
  const complete = completeAccessPayer(payer)
  if (!complete) throw new SubscriptionPayerIncompleteError()
  return complete
}

export async function createAccessCharge(
  payments: TenantAccessPaymentRepository,
  gateway: AccessPaymentGateway,
  request: AccessChargeRequest,
): Promise<CreatedAccessCharge> {
  const customerId = await gateway.findOrCreateCustomer(
    request.payer,
    await payments.findCustomerId(request.tenantId),
  )
  const created = await gateway.createPayment({
    customerId,
    value: request.value,
    dueDate: toDateOnly(request.dueDate),
    tenantId: request.tenantId,
  })
  const creation = await payments.create({
    gatewayPaymentId: created.paymentId,
    tenantId: request.tenantId,
    gatewayCustomerId: customerId,
    value: request.value,
    dueDate: request.dueDate,
  })
  if (creation === 'ALREADY_PENDING') await gateway.cancelPayment(created.paymentId)
  return { paymentId: created.paymentId, url: created.url, creation }
}
