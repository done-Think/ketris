import 'server-only'

import { BcryptPasswordHasher } from '@server/auth/public/password-hasher'
import { PrismaUserRepository } from '@server/auth/public/user-repository'
import { RateLimitCodeAttemptLimiter } from '@server/auth/public/code-attempt-limiter'

import { CreatePlatformAdminUseCase } from './application/use-cases/create-platform-admin.use-case'
import { CreateTenantAdminUseCase } from './application/use-cases/create-tenant-admin.use-case'
import { CreateTenantUseCase } from './application/use-cases/create-tenant.use-case'
import { DeactivatePlatformAdminUseCase } from './application/use-cases/deactivate-platform-admin.use-case'
import { GetPlatformAdminUseCase } from './application/use-cases/get-platform-admin.use-case'
import { GetPlatformFinanceUseCase } from './application/use-cases/get-platform-finance.use-case'
import { GetPlatformOverviewUseCase } from './application/use-cases/get-platform-overview.use-case'
import { GetSystemHealthUseCase } from './application/use-cases/get-system-health.use-case'
import { ListPlatformAdminsUseCase } from './application/use-cases/list-platform-admins.use-case'
import { ListTenantUsersUseCase } from './application/use-cases/list-tenant-users.use-case'
import { ListPlatformPlansUseCase } from './application/use-cases/list-platform-plans.use-case'
import { ListTenantsUseCase } from './application/use-cases/list-tenants.use-case'
import { GetPlatformTenantUseCase } from './application/use-cases/get-platform-tenant.use-case'
import { LoginPlatformAdminUseCase } from './application/use-cases/login-platform-admin.use-case'
import { LogoutPlatformAdminUseCase } from './application/use-cases/logout-platform-admin.use-case'
import { ValidatePlatformSessionTokensUseCase } from './application/use-cases/validate-platform-session-tokens.use-case'
import { RefreshPlatformAdminTokenUseCase } from './application/use-cases/refresh-platform-admin-token.use-case'
import { UpdatePlatformAdminUseCase } from './application/use-cases/update-platform-admin.use-case'
import { UpdatePlatformPlanUseCase } from './application/use-cases/update-platform-plan.use-case'
import { UpdateTenantAccountUseCase } from './application/use-cases/update-tenant-account.use-case'
import { PlanCapacityGuard } from './application/plan-capacity-guard'
import { SubscriptionAccessGuard } from './application/subscription-access-guard'
import { GetTenantPlanUseCase } from './application/use-cases/get-tenant-plan.use-case'
import { GetTenantAccessUseCase } from './application/use-cases/get-tenant-access.use-case'
import { RunAccessBillingUseCase } from './application/use-cases/run-access-billing.use-case'
import { MarkPlatformInvoicePaidUseCase } from './application/use-cases/mark-platform-invoice-paid.use-case'
import { ListTenantInvoicesUseCase } from './application/use-cases/list-tenant-invoices.use-case'
import { JosePlatformTokenService } from './infrastructure/jose-platform-token.service'
import { PrismaDatabaseHealthProbe } from './infrastructure/prisma-database-health.probe'
import { PrismaPlatformAdminRepository } from './infrastructure/prisma-platform-admin.repository'
import { PrismaPlatformOverviewRepository } from './infrastructure/prisma-platform-overview.repository'
import { PrismaPlatformRefreshTokenRepository } from './infrastructure/prisma-platform-refresh-token.repository'
import { PrismaPlatformPlanRepository } from './infrastructure/prisma-platform-plan.repository'
import { PrismaPlatformSubscriptionRepository } from './infrastructure/prisma-platform-subscription.repository'
import { PrismaPlatformTenantRepository } from './infrastructure/prisma-platform-tenant.repository'
import { PrismaTenantRepository } from './infrastructure/prisma-tenant.repository'
import { PrismaTenantTrialRepository } from './infrastructure/prisma-tenant-trial.repository'
import { SentryErrorTrackingProvider } from './infrastructure/sentry-error-tracking.provider'
import { userDeactivationHooks } from '@server/composition/user-deactivation-hooks'
import { SesMailer } from '@server/shared/email/ses-mailer'
import { failureReporter } from '@server/shared/observability/sentry-failure-reporter'
import { asaasPaymentAvailable, getAsaasConfig } from './config/asaas'
import { GetTenantAccessPlanUseCase } from './application/use-cases/get-tenant-access-plan.use-case'
import { ListTenantPlanOptionsUseCase } from './application/use-cases/list-tenant-plan-options.use-case'
import { ReceiveAccessPaymentWebhookUseCase } from './application/use-cases/receive-access-payment-webhook.use-case'
import { StartAccessPaymentUseCase } from './application/use-cases/start-access-payment.use-case'
import { AsaasAccessPaymentGateway } from './infrastructure/asaas-access-payment-gateway'
import { PrismaTenantAccessPaymentRepository } from './infrastructure/prisma-tenant-access-payment.repository'

const platformAdminRepository = new PrismaPlatformAdminRepository()
const passwordHasher = new BcryptPasswordHasher()
const tokenService = new JosePlatformTokenService()
const refreshTokenRepository = new PrismaPlatformRefreshTokenRepository()
const tenantRepository = new PrismaTenantRepository()
const platformTenantRepository = new PrismaPlatformTenantRepository()
const platformPlanRepository = new PrismaPlatformPlanRepository()
const tenantTrialRepository = new PrismaTenantTrialRepository()
const userRepository = new PrismaUserRepository(userDeactivationHooks)
const platformOverviewRepository = new PrismaPlatformOverviewRepository()
const tenantAccessPaymentRepository = new PrismaTenantAccessPaymentRepository()
const platformSubscriptionRepository = new PrismaPlatformSubscriptionRepository()
const accessPaymentGateway = new AsaasAccessPaymentGateway(getAsaasConfig, failureReporter)

export const platformContainer = {
  tokenService,
  platformAdminRepository,
  logoutPlatformAdminUseCase: new LogoutPlatformAdminUseCase(refreshTokenRepository),
  validatePlatformSessionTokensUseCase: new ValidatePlatformSessionTokensUseCase(
    tokenService,
    platformAdminRepository,
    refreshTokenRepository,
  ),
  loginPlatformAdminUseCase: new LoginPlatformAdminUseCase(
    platformAdminRepository,
    passwordHasher,
    tokenService,
    refreshTokenRepository,
    new RateLimitCodeAttemptLimiter(),
  ),
  refreshPlatformAdminTokenUseCase: new RefreshPlatformAdminTokenUseCase(
    platformAdminRepository,
    tokenService,
    refreshTokenRepository,
  ),
  createPlatformAdminUseCase: new CreatePlatformAdminUseCase(
    platformAdminRepository,
    passwordHasher,
  ),
  listPlatformAdminsUseCase: new ListPlatformAdminsUseCase(platformAdminRepository),
  getPlatformAdminUseCase: new GetPlatformAdminUseCase(platformAdminRepository),
  updatePlatformAdminUseCase: new UpdatePlatformAdminUseCase(platformAdminRepository),
  deactivatePlatformAdminUseCase: new DeactivatePlatformAdminUseCase(platformAdminRepository),
  listTenantsUseCase: new ListTenantsUseCase(platformTenantRepository, platformPlanRepository),
  getPlatformTenantUseCase: new GetPlatformTenantUseCase(
    platformTenantRepository,
    platformPlanRepository,
  ),
  listPlatformPlansUseCase: new ListPlatformPlansUseCase(
    platformPlanRepository,
    platformTenantRepository,
  ),
  updatePlatformPlanUseCase: new UpdatePlatformPlanUseCase(platformPlanRepository),
  getPlatformFinanceUseCase: new GetPlatformFinanceUseCase(
    platformTenantRepository,
    platformPlanRepository,
    platformSubscriptionRepository,
  ),
  updateTenantAccountUseCase: new UpdateTenantAccountUseCase(platformTenantRepository),
  planCapacityGuard: new PlanCapacityGuard(
    platformTenantRepository,
    platformPlanRepository,
    tenantTrialRepository,
  ),
  getTenantAccessUseCase: new GetTenantAccessUseCase(tenantTrialRepository),
  subscriptionAccessGuard: new SubscriptionAccessGuard(tenantTrialRepository),
  listTenantPlanOptionsUseCase: new ListTenantPlanOptionsUseCase(
    platformTenantRepository,
    platformPlanRepository,
  ),
  getTenantAccessPlanUseCase: new GetTenantAccessPlanUseCase(
    platformTenantRepository,
    platformPlanRepository,
    tenantAccessPaymentRepository,
    asaasPaymentAvailable,
  ),
  startAccessPaymentUseCase: new StartAccessPaymentUseCase(
    platformTenantRepository,
    platformPlanRepository,
    tenantAccessPaymentRepository,
    accessPaymentGateway,
    asaasPaymentAvailable,
  ),
  receiveAccessPaymentWebhookUseCase: new ReceiveAccessPaymentWebhookUseCase(
    tenantAccessPaymentRepository,
    failureReporter,
  ),
  getTenantPlanUseCase: new GetTenantPlanUseCase(platformTenantRepository, platformPlanRepository),
  runAccessBillingUseCase: new RunAccessBillingUseCase(
    platformPlanRepository,
    tenantAccessPaymentRepository,
    accessPaymentGateway,
    new SesMailer(),
    failureReporter,
    asaasPaymentAvailable,
  ),
  markPlatformInvoicePaidUseCase: new MarkPlatformInvoicePaidUseCase(
    platformTenantRepository,
    platformSubscriptionRepository,
  ),
  listTenantInvoicesUseCase: new ListTenantInvoicesUseCase(
    platformTenantRepository,
    platformSubscriptionRepository,
  ),
  createTenantUseCase: new CreateTenantUseCase(tenantRepository),
  listTenantUsersUseCase: new ListTenantUsersUseCase(tenantRepository, userRepository),
  createTenantAdminUseCase: new CreateTenantAdminUseCase(
    tenantRepository,
    userRepository,
    passwordHasher,
  ),
  getPlatformOverviewUseCase: new GetPlatformOverviewUseCase(
    platformOverviewRepository,
    platformTenantRepository,
    platformPlanRepository,
  ),
  getSystemHealthUseCase: new GetSystemHealthUseCase(
    new PrismaDatabaseHealthProbe(),
    new SentryErrorTrackingProvider(),
  ),
}
