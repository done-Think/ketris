import { findCrmContactIdByEmail } from '@server/crm/public/contact-import'
import { importProperty } from '@server/properties/public/property-import'
import type { PropertyImportGateway } from '../application/ports/property-import-gateway.port'
import { ImportOwnerContactNotFoundError } from '../domain/errors'
import type { PropertyImportRequest } from '../types/property-import'

export class ModulesPropertyImportGateway implements PropertyImportGateway {
  async importProperty({ property, ...actor }: PropertyImportRequest): Promise<string> {
    const ownerContactId = property.ownerEmail
      ? await findCrmContactIdByEmail({ ...actor, email: property.ownerEmail })
      : null
    if (property.ownerEmail && !ownerContactId) throw new ImportOwnerContactNotFoundError()
    return importProperty({
      actorTenantId: actor.actorTenantId,
      actorUserId: actor.actorId,
      actorRole: actor.actorRole,
      ownerContactId,
      title: property.title,
      description: property.description,
      purpose: property.purpose,
      type: property.type,
      bedrooms: property.bedrooms,
      bathrooms: property.bathrooms,
      parkingSpots: property.parkingSpots,
      areaSqm: property.areaSqm,
      price: property.price,
      rentalPrice: property.rentalPrice,
      condoFee: property.condoFee,
      propertyTax: property.propertyTax,
      address: {
        street: property.street,
        number: property.number,
        complement: property.complement,
        neighborhood: property.neighborhood,
        city: property.city,
        state: property.state,
        zipCode: property.zipCode,
        latitude: null,
        longitude: null,
      },
    })
  }
}
