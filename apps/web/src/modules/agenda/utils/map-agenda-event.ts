import dayjs from 'dayjs'
import { agendaWallClock } from '@shared/lib/utils/agenda-scheduling'

import type {
  AgendaEvent,
  AgendaEventApi,
  AgendaEventReadApi,
  AgendaEventTone,
  AgendaPropertyOption,
  AgendaEventFormValues,
  CreateAgendaEventPayload,
} from '../types/agenda-event'

const kindByApiKind: Record<
  NonNullable<AgendaEventApi['kind']>,
  NonNullable<AgendaEvent['kind']>
> = {
  VISIT: 'visit',
  FOLLOW_UP: 'followUp',
  MEETING: 'meeting',
  INSPECTION: 'inspection',
  SIGNATURE: 'signature',
  OTHER: 'visit',
}

const toneByApiStatus: Record<AgendaEventApi['status'], AgendaEventTone> = {
  CONFIRMED: 'primary',
  PENDING: 'warning',
  RESCHEDULE: 'info',
  CANCELLED: 'info',
  COMPLETED: 'success',
  NO_SHOW: 'neutral',
}

export function toAgendaAudiencePayload(
  values: AgendaEventFormValues,
): Pick<
  CreateAgendaEventPayload,
  'audience' | 'internal' | 'responsibleId' | 'outsideBusinessHoursConfirmed'
> {
  const confirmation = values.outsideBusinessHoursConfirmed
    ? { outsideBusinessHoursConfirmed: true }
    : {}
  if (values.audience === 'SHARED_TEAM') return confirmation
  return {
    ...confirmation,
    audience: values.audience,
    internal: values.internal,
    ...(values.audience === 'ASSIGNED_AGENT' ? { responsibleId: values.responsibleId } : {}),
  }
}

export function toAgendaEvent(
  api: AgendaEventReadApi,
  propertiesById: Record<string, AgendaPropertyOption> = {},
): AgendaEvent {
  const start = dayjs(api.start)
  const wallClock = agendaWallClock(start.toDate())
  const linkedProperty = api.propertyId ? propertiesById[api.propertyId] : undefined

  return {
    id: api.id,
    readOnly: 'readOnly' in api ? api.readOnly : undefined,
    audience: 'audience' in api ? api.audience : undefined,
    internal: 'internal' in api ? api.internal : undefined,
    responsibleId: 'responsibleId' in api ? api.responsibleId : undefined,
    createdById: 'createdById' in api ? api.createdById : undefined,
    createdBy: 'createdBy' in api ? api.createdBy?.name : undefined,
    createdByRole: 'createdBy' in api ? api.createdBy?.role : undefined,
    scheduledDate: wallClock.date,
    time: wallClock.time,
    durationMinutes: dayjs(api.end).diff(start, 'minute'),
    title: api.title,
    property: api.propertyReference ?? api.propertyLabel ?? linkedProperty?.label ?? '',
    propertyHref:
      linkedProperty?.href ??
      (api.propertyId
        ? { pathname: '/dashboard/properties/[id]', params: { id: api.propertyId } }
        : '/dashboard/properties'),
    propertyId: api.propertyId,
    propertyAccessible: 'propertyAccessible' in api ? api.propertyAccessible : false,
    apiKind: api.kind,
    participant: 'participantName' in api ? api.participantName : api.responsibleName,
    phone: 'participantPhone' in api ? api.participantPhone : '',
    email: ('participantEmail' in api ? api.participantEmail : null) ?? '',
    notes: 'notes' in api ? (api.notes ?? '') : '',
    responsibleName: 'responsibleName' in api ? api.responsibleName : undefined,
    status: api.status,
    tone: toneByApiStatus[api.status],
    kind: api.kind ? kindByApiKind[api.kind] : undefined,
    outcomeRecordedAt: 'outcomeRecordedAt' in api ? api.outcomeRecordedAt : undefined,
    outcomeRecordedBy: 'outcomeRecordedBy' in api ? api.outcomeRecordedBy?.name : undefined,
    visitInterest: 'visitInterest' in api ? api.visitInterest : undefined,
    outcomeNotes: 'outcomeNotes' in api ? api.outcomeNotes : undefined,
  }
}
