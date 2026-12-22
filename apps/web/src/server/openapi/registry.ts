import { OpenAPIRegistry, OpenApiGeneratorV3 } from '@asteasolutions/zod-to-openapi'
import { API_CONTRACT_VERSION, requiresApiContract } from '@shared/config/api-contract'

import { registerAgencyDashboardOpenApi } from '@server/agency-dashboard/openapi'
import { registerAgendaOpenApi } from '@server/agenda/openapi'
import { registerAuthOpenApi } from '@server/auth/openapi'
import { registerContractsOpenApi } from '@server/contracts/openapi'
import { registerCrmOpenApi } from '@server/crm/openapi'
import { registerDashboardOpenApi } from '@server/dashboard/openapi'
import { registerDataImportOpenApi } from '@server/data-import/openapi'
import { registerInspectionsOpenApi } from '@server/inspections/openapi'
import { registerFinancialOpenApi } from '@server/financial/openapi'
import { registerMaintenanceOpenApi } from '@server/maintenance/openapi'
import { registerMarketplaceOpenApi } from '@server/marketplace/openapi'
import { registerNotificationsOpenApi } from '@server/notifications/openapi'
import { registerPlatformOpenApi } from '@server/platform/openapi'
import { registerPropertiesOpenApi } from '@server/properties/openapi'
import { registerRegistrationOpenApi } from '@server/registration/openapi'
import { registerReviewsOpenApi } from '@server/reviews/openapi'
import { registerInstagramOpenApi } from '@server/instagram/openapi'
import { registerTeamOpenApi } from '@server/team/openapi'
import { registerFaceCheckOpenApi } from '@server/face_check/openapi'
import './zod-extend'
import { registerContractComponents } from './contract-components'
import { standardizeOpenApiDocument } from './standardize'

export const registry = new OpenAPIRegistry()

registry.registerComponent('securitySchemes', 'bearerAuth', {
  type: 'http',
  scheme: 'bearer',
  bearerFormat: 'JWT',
})

registerAuthOpenApi(registry)
registerPlatformOpenApi(registry)
registerMarketplaceOpenApi(registry)
registerReviewsOpenApi(registry)
registerPropertiesOpenApi(registry)
registerCrmOpenApi(registry)
registerRegistrationOpenApi(registry)
registerInstagramOpenApi(registry)
registerAgendaOpenApi(registry)
registerContractsOpenApi(registry)
registerFinancialOpenApi(registry)
registerInspectionsOpenApi(registry)
registerMaintenanceOpenApi(registry)
registerAgencyDashboardOpenApi(registry)
registerDashboardOpenApi(registry)
registerTeamOpenApi(registry)
registerFaceCheckOpenApi(registry)
registerNotificationsOpenApi(registry)
registerDataImportOpenApi(registry)
registerContractComponents(registry)

export function generateOpenApiDocument() {
  const generator = new OpenApiGeneratorV3(registry.definitions)

  const document = generator.generateDocument({
    openapi: '3.0.0',
    info: {
      title: 'Ketris BFF API',
      version: API_CONTRACT_VERSION + '.0.0',
      description: [
        'API interna do BFF do Ketris (Next.js Route Handlers). Ver docs/adr/0001-bff-banco-orm.md e ' +
          'docs/adr/0002-arquitetura-interna-bff.md.',
        '',
        '**Autenticação:** rotas com cadeado exigem `Authorization: Bearer <accessToken>`. Tenants ' +
          'obtêm o token em `POST /auth/login`; a administração da plataforma, em `POST /platform/login`. ' +
          'Os dois tokens não são intercambiáveis.',
        '',
        `**Versão do contrato:** quase todas as rotas exigem o cabeçalho \`X-Ketris-Api-Version: ${API_CONTRACT_VERSION}\`. ` +
          'Sem ele, ou com versão antiga, a resposta é 409 `CLIENT_UPDATE_REQUIRED`.',
        '',
        '**Erros:** respostas de erro JSON seguem `ErrorResponse` (`error.code`, `error.message` e, em ' +
          'validações, `error.issues`).',
      ].join('\n'),
    },
    servers: [{ url: '/api' }],
  })
  return standardizeOpenApiDocument(document, requiresApiContract)
}
