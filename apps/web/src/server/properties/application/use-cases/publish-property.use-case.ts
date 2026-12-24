import type { PublishPropertyInput } from '../../types/use-case-inputs'

import { assertCanEditProperties, assertPropertyAccess } from '../authorization'
import {
  PropertyNotFoundError,
  PropertyPublishStatusNotAllowedError,
  PropertyPublishValidationError,
} from '../../domain/errors'
import { canPublishFromStatus, getPublishMissingFields } from '../../domain/property-publication'
import type { PropertyPlanCapacity } from '../ports/property-plan-capacity.port'
import type { PropertyRepository } from '../ports/property-repository.port'
import type { PropertySubscriptionAccess } from '../ports/property-subscription-access.port'

export class PublishPropertyUseCase {
  constructor(
    private readonly propertyRepository: PropertyRepository,
    private readonly planCapacity: PropertyPlanCapacity,
    private readonly subscriptionAccess: PropertySubscriptionAccess,
  ) {}

  async execute(input: PublishPropertyInput) {
    assertCanEditProperties(input.actorRole)

    const property = await this.propertyRepository.findByTenantAndId(input.actorTenantId, input.id)

    if (!property) {
      throw new PropertyNotFoundError()
    }

    assertPropertyAccess(property, input.actorId, input.actorRole)

    if (!canPublishFromStatus(property.status)) {
      throw new PropertyPublishStatusNotAllowedError()
    }

    const missingFields = getPublishMissingFields(property)

    if (missingFields.length > 0) {
      throw new PropertyPublishValidationError(missingFields)
    }

    if (property.status === 'INACTIVE') {
      await this.planCapacity.assertCanAddProperty(input.actorTenantId)
    } else {
      await this.planCapacity.assertCanPublishProperty(input.actorTenantId)
    }

    await this.subscriptionAccess.assertCanPublish(input.actorTenantId)

    const publishedProperty = await this.propertyRepository.setStatus(
      input.actorTenantId,
      input.id,
      'PUBLISHED',
      input.publishedAt ?? new Date(),
      input.actorId,
    )

    if (!publishedProperty) {
      throw new PropertyNotFoundError()
    }

    return publishedProperty
  }
}
