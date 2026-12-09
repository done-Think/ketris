import { InspectionStateError, InspectionValidationError } from './errors'
import type {
  Inspection,
  InspectionDifference,
  InspectionItem,
  InspectionItemCondition,
  InspectionKind,
} from '../types/inspection'

export const MAX_PHOTOS_PER_ITEM = 6
export const MAX_ITEMS_PER_INSPECTION = 200

const conditionRank: Record<InspectionItemCondition, number> = {
  EXCELLENT: 4,
  GOOD: 3,
  FAIR: 2,
  POOR: 1,
  DAMAGED: 0,
}

type ContractStatus = string

const inspectableStatuses: ContractStatus[] = ['SIGNED', 'ACTIVE', 'CLOSED']

export function assertContractInspectable(status: ContractStatus, kind: InspectionKind) {
  const allowed = kind === 'EXIT' ? ['ACTIVE', 'CLOSED'] : inspectableStatuses
  if (!allowed.includes(status))
    throw new InspectionStateError(
      'INSPECTION_CONTRACT_STATUS',
      kind === 'EXIT'
        ? 'A vistoria de saída só pode ser feita em contratos ativos ou encerrados.'
        : 'A vistoria de entrada só pode ser feita em contratos assinados, ativos ou encerrados.',
    )
}

export function assertInspectionEditable(inspection: Pick<Inspection, 'status'>) {
  if (inspection.status === 'COMPLETED')
    throw new InspectionStateError(
      'INSPECTION_COMPLETED',
      'A vistoria já foi concluída e não pode mais ser alterada.',
    )
}

export function assertInspectionCompletable(inspection: Inspection) {
  assertInspectionEditable(inspection)
  if (inspection.items.length === 0)
    throw new InspectionValidationError(
      'INSPECTION_EMPTY',
      'Registre ao menos um item antes de concluir a vistoria.',
    )
  const unregistered = inspection.items.find(
    (item) =>
      item.condition !== 'EXCELLENT' && item.condition !== 'GOOD' && item.photos.length === 0,
  )
  if (unregistered)
    throw new InspectionValidationError(
      'INSPECTION_PHOTO_REQUIRED',
      `Adicione ao menos uma foto ao item "${unregistered.name}" (${unregistered.room}), que não está em bom estado.`,
    )
}

export function normalizeLabel(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().replace(/\s+/g, ' ').toLowerCase()
}

function itemKey(item: Pick<InspectionItem, 'room' | 'name'>): string {
  return `${normalizeLabel(item.room)}|${normalizeLabel(item.name)}`
}

/**
 * Compares the exit inspection with the entry one, matching items by room and name. Items whose
 * condition changed (or that exist in only one of the two) become differences, ordered with the
 * worst deterioration first, so the future settlement can read the damages from them.
 */
export function compareInspections(
  entry: Pick<Inspection, 'items'>,
  exit: Pick<Inspection, 'items'>,
): InspectionDifference[] {
  const entryByKey = new Map(entry.items.map((item) => [itemKey(item), item]))
  const differences: InspectionDifference[] = []
  const seen = new Set<string>()

  for (const item of exit.items) {
    const key = itemKey(item)
    seen.add(key)
    const before = entryByKey.get(key)
    if (!before) {
      differences.push(describe(null, item, 'NEW'))
      continue
    }
    const delta = conditionRank[item.condition] - conditionRank[before.condition]
    if (delta < 0) differences.push(describe(before, item, 'WORSENED'))
    else if (delta > 0) differences.push(describe(before, item, 'IMPROVED'))
  }
  for (const item of entry.items) {
    if (!seen.has(itemKey(item))) differences.push(describe(item, null, 'MISSING'))
  }

  const severity = (difference: InspectionDifference) => {
    if (difference.kind === 'MISSING') return 5
    if (difference.kind === 'IMPROVED') return -1
    if (!difference.exitCondition) return 0
    const entryRank = difference.entryCondition
      ? conditionRank[difference.entryCondition]
      : conditionRank.EXCELLENT
    return entryRank - conditionRank[difference.exitCondition]
  }
  return differences.sort((left, right) => severity(right) - severity(left))
}

function describe(
  entry: InspectionItem | null,
  exit: InspectionItem | null,
  kind: InspectionDifference['kind'],
): InspectionDifference {
  const reference = exit ?? entry
  return {
    room: reference?.room ?? '',
    name: reference?.name ?? '',
    kind,
    entryCondition: entry?.condition ?? null,
    exitCondition: exit?.condition ?? null,
    entryNotes: entry?.notes ?? null,
    exitNotes: exit?.notes ?? null,
  }
}

export function pendingAcknowledgementRoles(
  inspection: Pick<Inspection, 'acknowledgements'>,
  parties: { userId: string; role: 'LANDLORD' | 'RENTER' | 'GUARANTOR' }[],
): ('LANDLORD' | 'RENTER')[] {
  const acknowledged = new Set(inspection.acknowledgements.map((entry) => entry.userId))
  const roles = new Set<'LANDLORD' | 'RENTER'>()
  for (const party of parties) {
    if (party.role !== 'GUARANTOR' && !acknowledged.has(party.userId)) roles.add(party.role)
  }
  return [...roles]
}
