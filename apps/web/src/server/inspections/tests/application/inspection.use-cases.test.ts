import { describe, expect, it, vi } from 'vitest'
import { InspectionAccess } from '../../application/inspection-access'
import type { InspectionContractContext } from '../../application/ports/inspection-contract-gateway.port'
import type { InspectionRepository } from '../../application/ports/inspection.repository.port'
import {
  AcknowledgeInspectionUseCase,
  AddInspectionPhotoUseCase,
  CompleteInspectionUseCase,
  CreateInspectionUseCase,
} from '../../application/use-cases/inspection.use-cases'
import type { Inspection, InspectionActor } from '../../types/inspection'

const actor: InspectionActor = { actorTenantId: 't1', actorId: 'agent', actorRole: 'OWNER' }

const baseContext: InspectionContractContext = {
  id: 'c1',
  tenantId: 't1',
  code: 'CT-1',
  status: 'ACTIVE',
  propertyTitle: 'Apto 12',
  parties: [
    { userId: 'renter', role: 'RENTER' },
    { userId: 'owner', role: 'LANDLORD' },
  ],
  canManage: true,
}

function build(inspections: Inspection[], context = baseContext) {
  const repository = {
    listByContract: vi.fn(async () => inspections),
    findById: vi.fn(async (id: string) => inspections.find((entry) => entry.id === id) ?? null),
    create: vi.fn(async (input) => ({
      ...inspections[0],
      ...input,
      id: 'new',
      items: [],
      acknowledgements: [],
    })),
    addPhoto: vi.fn(async (_item: string, photo) => ({ id: 'photo1', ...photo })),
    complete: vi.fn(async () => undefined),
    acknowledge: vi.fn(async () => undefined),
  } as unknown as InspectionRepository
  const gateway = {
    context: vi.fn(async () => context),
    attachReport: vi.fn(async () => ({ id: 'doc1' })),
  }
  return { repository, gateway, access: new InspectionAccess(repository, gateway) }
}

function stored(partial: Partial<Inspection> = {}): Inspection {
  return {
    id: 'i1',
    tenantId: 't1',
    contractId: 'c1',
    kind: 'ENTRY',
    status: 'DRAFT',
    notes: null,
    completedAt: null,
    reportDocumentId: null,
    createdAt: new Date('2026-12-01'),
    items: [
      {
        id: 'it1',
        room: 'Sala',
        name: 'Piso',
        condition: 'GOOD',
        notes: null,
        position: 0,
        photos: [{ id: 'p1', objectKey: 'k1', contentType: 'image/jpeg', sizeBytes: 3 }],
      },
    ],
    acknowledgements: [],
    ...partial,
  }
}

describe('CreateInspectionUseCase', () => {
  it('blocks a second inspection of the same kind and users that cannot manage', async () => {
    const { repository, access } = build([stored()])
    const useCase = new CreateInspectionUseCase(repository, access)
    await expect(
      useCase.execute(actor, { contractId: 'c1', kind: 'ENTRY', notes: null }),
    ).rejects.toMatchObject({ code: 'INSPECTION_ALREADY_EXISTS' })
    await expect(
      useCase.execute(actor, { contractId: 'c1', kind: 'EXIT', notes: ' ok ' }),
    ).resolves.toBeDefined()

    const readOnly = build([], { ...baseContext, canManage: false })
    await expect(
      new CreateInspectionUseCase(readOnly.repository, readOnly.access).execute(actor, {
        contractId: 'c1',
        kind: 'ENTRY',
        notes: null,
      }),
    ).rejects.toMatchObject({ status: 403 })
  })
})

describe('AddInspectionPhotoUseCase', () => {
  it('sanitizes the photo before storing it and cleans up when saving fails', async () => {
    const { repository, access } = build([
      stored({ items: [{ ...stored().items[0], photos: [] }] }),
    ])
    const storage = { store: vi.fn(async () => undefined), remove: vi.fn(async () => undefined) }
    const images = {
      sanitize: vi.fn(async () => ({
        filename: 'foto.jpg',
        contentType: 'image/jpeg' as const,
        body: Buffer.from('clean'),
      })),
    }
    const useCase = new AddInspectionPhotoUseCase(repository, access, storage as never, images)
    const photo = await useCase.execute(actor, {
      inspectionId: 'i1',
      itemId: 'it1',
      filename: 'a.jpg',
      contentType: 'image/jpeg',
      body: Buffer.from('raw'),
    })
    expect(photo.id).toBe('photo1')
    expect(storage.store).toHaveBeenCalledWith(
      expect.stringMatching(/^inspections\/t1\/i1\//),
      Buffer.from('clean'),
      'image/jpeg',
    )

    vi.mocked(repository.addPhoto).mockRejectedValueOnce(new Error('db'))
    await expect(
      useCase.execute(actor, {
        inspectionId: 'i1',
        itemId: 'it1',
        filename: 'a.jpg',
        contentType: 'image/jpeg',
        body: Buffer.from('raw'),
      }),
    ).rejects.toThrow('db')
    expect(storage.remove).toHaveBeenCalledTimes(1)

    await expect(
      useCase.execute(actor, {
        inspectionId: 'i1',
        itemId: 'it1',
        filename: 'a.gif',
        contentType: 'image/gif',
        body: Buffer.from('raw'),
      }),
    ).rejects.toMatchObject({ code: 'INSPECTION_PHOTO_INVALID' })
  })
})

describe('CompleteInspectionUseCase', () => {
  it('requires the entry inspection to be completed before the exit one', async () => {
    const exit = stored({ id: 'i2', kind: 'EXIT' })
    const { repository, gateway, access } = build([stored(), exit])
    const renderer = { render: vi.fn(async () => new Uint8Array([1])) }
    const storage = { read: vi.fn(async () => new Uint8Array([1])) }
    const useCase = new CompleteInspectionUseCase(
      repository,
      access,
      gateway,
      storage as never,
      renderer,
      () => new Date('2026-12-10T12:00:00Z'),
    )
    await expect(useCase.execute(actor, 'i2')).rejects.toMatchObject({
      code: 'INSPECTION_ENTRY_REQUIRED',
    })
    expect(gateway.attachReport).not.toHaveBeenCalled()
  })

  it('renders the report with differences, attaches it and completes the inspection', async () => {
    const entry = stored({ status: 'COMPLETED' })
    const exit = stored({
      id: 'i2',
      kind: 'EXIT',
      items: [{ ...stored().items[0], condition: 'DAMAGED' }],
    })
    const { repository, gateway, access } = build([entry, exit])
    const renderer = { render: vi.fn(async () => new Uint8Array([1, 2])) }
    const storage = { read: vi.fn(async () => new Uint8Array([9])) }
    const useCase = new CompleteInspectionUseCase(
      repository,
      access,
      gateway,
      storage as never,
      renderer,
      () => new Date('2026-12-10T12:00:00Z'),
    )
    await expect(useCase.execute(actor, 'i2')).resolves.toEqual({ reportDocumentId: 'doc1' })
    expect(renderer.render).toHaveBeenCalledWith(
      expect.objectContaining({ differences: [expect.objectContaining({ kind: 'WORSENED' })] }),
    )
    expect(gateway.attachReport).toHaveBeenCalledWith(
      actor,
      'c1',
      'vistoria-saida-CT-1.pdf',
      new Uint8Array([1, 2]),
    )
    expect(repository.complete).toHaveBeenCalledWith('i2', 'doc1', new Date('2026-12-10T12:00:00Z'))
  })
})

describe('AcknowledgeInspectionUseCase', () => {
  const renter: InspectionActor = { ...actor, actorId: 'renter', actorRole: 'RENTER' }

  it('lets a renter acknowledge a completed inspection once, requiring a reason to disagree', async () => {
    const { repository, access } = build([stored({ status: 'COMPLETED' })])
    const useCase = new AcknowledgeInspectionUseCase(repository, access)
    await expect(
      useCase.execute(renter, { inspectionId: 'i1', agreed: false, comment: ' ' }),
    ).rejects.toMatchObject({ code: 'INSPECTION_COMMENT_REQUIRED' })
    await useCase.execute(renter, { inspectionId: 'i1', agreed: true, comment: null })
    expect(repository.acknowledge).toHaveBeenCalledWith('i1', {
      userId: 'renter',
      role: 'RENTER',
      agreed: true,
      comment: null,
    })
  })

  it('rejects people that are not parties and inspections still in draft', async () => {
    const { repository, access } = build([stored({ status: 'COMPLETED' })])
    const useCase = new AcknowledgeInspectionUseCase(repository, access)
    await expect(
      useCase.execute(actor, { inspectionId: 'i1', agreed: true, comment: null }),
    ).rejects.toMatchObject({ status: 403 })
    const draft = build([stored()])
    await expect(
      new AcknowledgeInspectionUseCase(draft.repository, draft.access).execute(renter, {
        inspectionId: 'i1',
        agreed: true,
        comment: null,
      }),
    ).rejects.toMatchObject({ code: 'INSPECTION_NOT_COMPLETED' })
  })
})
