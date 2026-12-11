import { randomUUID } from 'node:crypto'
import {
  unsupportedImageFormatMessage,
  uploadedImageMaxBytes,
  uploadedImageTooLargeMessage,
} from '@server/shared/config/uploaded-images'
import type { ImageSanitizer } from '@server/shared/images/image-sanitizer.port'
import { isUploadedImageContentType } from '@server/shared/images/uploaded-image-content-type'
import { sanitizeUploadFilename } from '@server/shared/storage/sanitize-filename'
import {
  InspectionForbiddenError,
  InspectionNotFoundError,
  InspectionStateError,
  InspectionValidationError,
} from '../../domain/errors'
import {
  MAX_ITEMS_PER_INSPECTION,
  MAX_PHOTOS_PER_ITEM,
  assertContractInspectable,
  assertInspectionCompletable,
  assertInspectionEditable,
  compareInspections,
  pendingAcknowledgementRoles,
} from '../../domain/inspection-rules'
import type {
  Inspection,
  InspectionActor,
  InspectionItemData,
  InspectionKind,
} from '../../types/inspection'
import { InspectionAccess } from '../inspection-access'
import type { InspectionContractGateway } from '../ports/inspection-contract-gateway.port'
import type { InspectionPhotoStorage } from '../ports/inspection-photo-storage.port'
import type { InspectionReportRenderer } from '../ports/inspection-report-renderer.port'
import type { InspectionRepository } from '../ports/inspection.repository.port'

function clean(data: InspectionItemData): InspectionItemData {
  const room = data.room.trim()
  const name = data.name.trim()
  if (!room || !name)
    throw new InspectionValidationError('INSPECTION_ITEM_INVALID', 'Informe o cômodo e o item.')
  return { ...data, room, name, notes: data.notes?.trim() || null }
}

function findItem(inspection: Inspection, itemId: string) {
  const item = inspection.items.find((entry) => entry.id === itemId)
  if (!item) throw new InspectionNotFoundError()
  return item
}

export interface InspectionOverview {
  inspections: Inspection[]
  differences: ReturnType<typeof compareInspections> | null
  canManage: boolean
  /** Roles of the parties that still have to acknowledge the completed exit/entry inspection. */
  pendingAcknowledgements: Record<string, ('LANDLORD' | 'RENTER')[]>
  viewerParticipates: boolean
  /** Completed inspections that the viewer, as a party, has not acknowledged yet. */
  viewerCanAcknowledge: string[]
}

export class ListContractInspectionsUseCase {
  constructor(
    private readonly repository: InspectionRepository,
    private readonly access: InspectionAccess,
  ) {}

  async execute(actor: InspectionActor, contractId: string): Promise<InspectionOverview> {
    const contract = await this.access.contractFor(actor, contractId)
    const inspections = await this.repository.listByContract(contractId)
    const entry = inspections.find((inspection) => inspection.kind === 'ENTRY')
    const exit = inspections.find((inspection) => inspection.kind === 'EXIT')
    const differences =
      entry?.status === 'COMPLETED' && exit?.status === 'COMPLETED'
        ? compareInspections(entry, exit)
        : null
    const viewerParty = contract.parties.find(
      (party) => party.userId === actor.actorId && party.role !== 'GUARANTOR',
    )
    return {
      inspections,
      differences,
      canManage: contract.canManage,
      pendingAcknowledgements: Object.fromEntries(
        inspections
          .filter((inspection) => inspection.status === 'COMPLETED')
          .map((inspection) => [
            inspection.id,
            pendingAcknowledgementRoles(inspection, contract.parties),
          ]),
      ),
      viewerParticipates: viewerParty !== undefined,
      viewerCanAcknowledge: viewerParty
        ? inspections
            .filter(
              (inspection) =>
                inspection.status === 'COMPLETED' &&
                !inspection.acknowledgements.some((entry) => entry.userId === actor.actorId),
            )
            .map((inspection) => inspection.id)
        : [],
    }
  }
}

export class CreateInspectionUseCase {
  constructor(
    private readonly repository: InspectionRepository,
    private readonly access: InspectionAccess,
  ) {}

  async execute(
    actor: InspectionActor,
    input: { contractId: string; kind: InspectionKind; notes: string | null },
  ) {
    const contract = await this.access.contractFor(actor, input.contractId)
    if (!contract.canManage) throw new InspectionForbiddenError()
    assertContractInspectable(contract.status, input.kind)
    const existing = await this.repository.listByContract(input.contractId)
    if (existing.some((inspection) => inspection.kind === input.kind))
      throw new InspectionStateError(
        'INSPECTION_ALREADY_EXISTS',
        input.kind === 'ENTRY'
          ? 'Este contrato já tem vistoria de entrada.'
          : 'Este contrato já tem vistoria de saída.',
      )
    return this.repository.create({
      tenantId: contract.tenantId,
      contractId: input.contractId,
      kind: input.kind,
      notes: input.notes?.trim() || null,
      createdById: actor.actorId,
    })
  }
}

export class UpdateInspectionNotesUseCase {
  constructor(
    private readonly repository: InspectionRepository,
    private readonly access: InspectionAccess,
  ) {}

  async execute(actor: InspectionActor, inspectionId: string, notes: string | null) {
    const { inspection } = await this.access.load(actor, inspectionId, { manage: true })
    assertInspectionEditable(inspection)
    await this.repository.updateNotes(inspectionId, notes?.trim() || null)
  }
}

export class AddInspectionItemUseCase {
  constructor(
    private readonly repository: InspectionRepository,
    private readonly access: InspectionAccess,
  ) {}

  async execute(actor: InspectionActor, inspectionId: string, data: InspectionItemData) {
    const { inspection } = await this.access.load(actor, inspectionId, { manage: true })
    assertInspectionEditable(inspection)
    if (inspection.items.length >= MAX_ITEMS_PER_INSPECTION)
      throw new InspectionValidationError(
        'INSPECTION_TOO_MANY_ITEMS',
        `Uma vistoria aceita até ${MAX_ITEMS_PER_INSPECTION} itens.`,
      )
    return this.repository.addItem(inspectionId, clean(data))
  }
}

export class UpdateInspectionItemUseCase {
  constructor(
    private readonly repository: InspectionRepository,
    private readonly access: InspectionAccess,
  ) {}

  async execute(
    actor: InspectionActor,
    input: { inspectionId: string; itemId: string; data: InspectionItemData },
  ) {
    const { inspection } = await this.access.load(actor, input.inspectionId, { manage: true })
    assertInspectionEditable(inspection)
    findItem(inspection, input.itemId)
    await this.repository.updateItem(input.itemId, clean(input.data))
  }
}

export class RemoveInspectionItemUseCase {
  constructor(
    private readonly repository: InspectionRepository,
    private readonly access: InspectionAccess,
    private readonly storage: InspectionPhotoStorage,
  ) {}

  async execute(actor: InspectionActor, input: { inspectionId: string; itemId: string }) {
    const { inspection } = await this.access.load(actor, input.inspectionId, { manage: true })
    assertInspectionEditable(inspection)
    const item = findItem(inspection, input.itemId)
    await this.repository.removeItem(item.id)
    await Promise.allSettled(item.photos.map((photo) => this.storage.remove(photo.objectKey)))
  }
}

export class AddInspectionPhotoUseCase {
  constructor(
    private readonly repository: InspectionRepository,
    private readonly access: InspectionAccess,
    private readonly storage: InspectionPhotoStorage,
    private readonly images: ImageSanitizer,
  ) {}

  async execute(
    actor: InspectionActor,
    input: {
      inspectionId: string
      itemId: string
      filename: string
      contentType: string
      body: Uint8Array
    },
  ) {
    const { inspection } = await this.access.load(actor, input.inspectionId, { manage: true })
    assertInspectionEditable(inspection)
    const item = findItem(inspection, input.itemId)
    if (item.photos.length >= MAX_PHOTOS_PER_ITEM)
      throw new InspectionValidationError(
        'INSPECTION_TOO_MANY_PHOTOS',
        `Cada item aceita até ${MAX_PHOTOS_PER_ITEM} fotos.`,
      )
    if (input.body.byteLength === 0)
      throw new InspectionValidationError('INSPECTION_PHOTO_INVALID', 'Arquivo vazio.')
    if (input.body.byteLength > uploadedImageMaxBytes)
      throw new InspectionValidationError(
        'INSPECTION_PHOTO_TOO_LARGE',
        uploadedImageTooLargeMessage,
      )
    if (!isUploadedImageContentType(input.contentType))
      throw new InspectionValidationError('INSPECTION_PHOTO_INVALID', unsupportedImageFormatMessage)
    const image = await this.images.sanitize({ filename: input.filename, body: input.body })
    if (!image)
      throw new InspectionValidationError('INSPECTION_PHOTO_INVALID', unsupportedImageFormatMessage)

    const objectKey = `inspections/${inspection.tenantId}/${inspection.id}/${randomUUID()}-${sanitizeUploadFilename(image.filename)}`
    await this.storage.store(objectKey, image.body, image.contentType)
    try {
      return await this.repository.addPhoto(item.id, {
        objectKey,
        contentType: image.contentType,
        sizeBytes: image.body.byteLength,
      })
    } catch (error) {
      await this.storage.remove(objectKey).catch(() => undefined)
      throw error
    }
  }
}

export class RemoveInspectionPhotoUseCase {
  constructor(
    private readonly repository: InspectionRepository,
    private readonly access: InspectionAccess,
    private readonly storage: InspectionPhotoStorage,
  ) {}

  async execute(
    actor: InspectionActor,
    input: { inspectionId: string; itemId: string; photoId: string },
  ) {
    const { inspection } = await this.access.load(actor, input.inspectionId, { manage: true })
    assertInspectionEditable(inspection)
    const photo = findItem(inspection, input.itemId).photos.find(
      (entry) => entry.id === input.photoId,
    )
    if (!photo) throw new InspectionNotFoundError()
    await this.repository.removePhoto(photo.id)
    await this.storage.remove(photo.objectKey).catch(() => undefined)
  }
}

export class CompleteInspectionUseCase {
  constructor(
    private readonly repository: InspectionRepository,
    private readonly access: InspectionAccess,
    private readonly contracts: InspectionContractGateway,
    private readonly storage: InspectionPhotoStorage,
    private readonly renderer: InspectionReportRenderer,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /**
   * Completes the inspection and attaches the PDF report (with the photos and, for the exit
   * inspection, the differences from the entry one) to the contract documents.
   */
  async execute(actor: InspectionActor, inspectionId: string) {
    const { inspection, contract } = await this.access.load(actor, inspectionId, { manage: true })
    assertInspectionCompletable(inspection)

    let differences = null
    if (inspection.kind === 'EXIT') {
      const entry = (await this.repository.listByContract(inspection.contractId)).find(
        (candidate) => candidate.kind === 'ENTRY',
      )
      if (!entry || entry.status !== 'COMPLETED')
        throw new InspectionStateError(
          'INSPECTION_ENTRY_REQUIRED',
          'Conclua a vistoria de entrada antes de concluir a de saída.',
        )
      differences = compareInspections(entry, inspection)
    }

    const photos = new Map<string, Uint8Array>()
    for (const item of inspection.items) {
      for (const photo of item.photos) {
        const body = await this.storage.read(photo.objectKey)
        if (body) photos.set(photo.id, body)
      }
    }
    const generatedAt = this.now()
    const bytes = await this.renderer.render({
      contractCode: contract.code,
      propertyTitle: contract.propertyTitle,
      inspection,
      differences,
      photos,
      generatedAt,
    })
    const name = `vistoria-${inspection.kind === 'ENTRY' ? 'entrada' : 'saida'}-${contract.code}.pdf`
    const document = await this.contracts.attachReport(actor, inspection.contractId, name, bytes)
    await this.repository.complete(inspection.id, document.id, generatedAt)
    return { reportDocumentId: document.id }
  }
}

export class AcknowledgeInspectionUseCase {
  constructor(
    private readonly repository: InspectionRepository,
    private readonly access: InspectionAccess,
  ) {}

  async execute(
    actor: InspectionActor,
    input: { inspectionId: string; agreed: boolean; comment: string | null },
  ) {
    const { inspection, contract } = await this.access.load(actor, input.inspectionId, {
      manage: false,
    })
    if (inspection.status !== 'COMPLETED')
      throw new InspectionStateError(
        'INSPECTION_NOT_COMPLETED',
        'A vistoria ainda não foi concluída.',
      )
    const party = contract.parties.find(
      (entry) => entry.userId === actor.actorId && entry.role !== 'GUARANTOR',
    )
    if (!party)
      throw new InspectionForbiddenError(
        'Somente o locatário e o proprietário do contrato podem registrar ciência.',
      )
    if (inspection.acknowledgements.some((entry) => entry.userId === actor.actorId))
      throw new InspectionStateError(
        'INSPECTION_ALREADY_ACKNOWLEDGED',
        'Você já registrou ciência desta vistoria.',
      )
    const comment = input.comment?.trim() || null
    if (!input.agreed && !comment)
      throw new InspectionValidationError(
        'INSPECTION_COMMENT_REQUIRED',
        'Explique o motivo da discordância.',
      )
    await this.repository.acknowledge(inspection.id, {
      userId: actor.actorId,
      role: party.role as 'LANDLORD' | 'RENTER',
      agreed: input.agreed,
      comment,
    })
  }
}

export class ListInspectionPhotoUrlsUseCase {
  constructor(private readonly storage: InspectionPhotoStorage) {}

  async execute(inspections: Inspection[]): Promise<Map<string, string>> {
    const urls = new Map<string, string>()
    await Promise.all(
      inspections.flatMap((inspection) =>
        inspection.items.flatMap((item) =>
          item.photos.map(async (photo) => {
            const url = await this.storage.signedUrl(photo.objectKey).catch(() => null)
            if (url) urls.set(photo.id, url)
          }),
        ),
      ),
    )
    return urls
  }
}
