import type { MaintenanceTicketActivity } from '@prisma/client'
import { describe, expect, it } from 'vitest'

import { toActivity } from '../../infrastructure/maintenance-ticket-mapper'

function activityRow(details: MaintenanceTicketActivity['details']): MaintenanceTicketActivity {
  return {
    id: 'activity-1',
    ticketId: 'ticket-1',
    type: 'NOTE',
    message: 'Prestador confirmou a visita',
    systemAction: null,
    authorId: null,
    authorName: null,
    details,
    createdAt: new Date('2026-12-07T12:00:00.000Z'),
  }
}

describe('toActivity', () => {
  it('keeps object details and empty details', () => {
    expect(toActivity(activityRow({ before: { status: 'OPEN' } })).details).toEqual({
      before: { status: 'OPEN' },
    })
    expect(toActivity(activityRow(null)).details).toBeNull()
  })

  it.each([['texto'], [42], [['a', 'b']]])(
    'refuses details that are not an object: %o',
    (details) => {
      expect(() => toActivity(activityRow(details))).toThrow()
    },
  )
})
