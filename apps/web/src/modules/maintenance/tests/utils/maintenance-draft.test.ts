import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { maintenanceDraftSchema } from '../../schemas/maintenance-draft-schema'
import type { MaintenanceTicketFormValues } from '../../types/maintenance'
import { createMaintenanceDraftWriter, readMaintenanceDraft } from '../../utils/maintenance-draft'

const key = 'maintenance-draft:v1:tenant-1:user-1'
const values = (title: string): MaintenanceTicketFormValues => ({
  contractId: 'c1',
  category: 'PLUMBING',
  priority: 'normal',
  title,
  description: 'Vazamento na pia',
})

describe('createMaintenanceDraftWriter', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('writes only the last values once the 300 ms pause ends', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    const writer = createMaintenanceDraftWriter(key)
    writer.schedule(values('V'))
    vi.advanceTimersByTime(100)
    writer.schedule(values('Va'))
    vi.advanceTimersByTime(100)
    writer.schedule(values('Vaz'))
    vi.advanceTimersByTime(299)
    expect(setItem).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(setItem).toHaveBeenCalledOnce()
    expect(readMaintenanceDraft(key)?.title).toBe('Vaz')
  })

  it('writes the pending values at once when flushed and nothing when there is none', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    const writer = createMaintenanceDraftWriter(key)
    writer.flush()
    expect(setItem).not.toHaveBeenCalled()
    writer.schedule(values('Vazamento'))
    writer.flush()
    expect(readMaintenanceDraft(key)?.title).toBe('Vazamento')
    vi.advanceTimersByTime(300)
    expect(setItem).toHaveBeenCalledOnce()
  })

  it('drops the pending values when cancelled', () => {
    const writer = createMaintenanceDraftWriter(key)
    writer.schedule(values('Vazamento'))
    writer.cancel()
    vi.advanceTimersByTime(300)
    writer.flush()
    expect(localStorage.getItem(key)).toBeNull()
  })

  it('checks the typed values only when it is time to write them', () => {
    const safeParse = vi.spyOn(maintenanceDraftSchema, 'safeParse')
    const writer = createMaintenanceDraftWriter(key)
    for (const title of ['V', 'Va', 'Vaz']) writer.schedule(values(title))
    expect(safeParse).not.toHaveBeenCalled()
    vi.advanceTimersByTime(300)
    expect(safeParse).toHaveBeenCalledOnce()
  })

  it('removes the stored draft when the typed values are not a valid draft', () => {
    localStorage.setItem(key, JSON.stringify(values('Antigo')))
    const writer = createMaintenanceDraftWriter(key)
    writer.schedule({ title: 'Sem prioridade' })
    vi.advanceTimersByTime(300)
    expect(localStorage.getItem(key)).toBeNull()
  })

  it('removes the stored draft when the scheduled value is empty', () => {
    localStorage.setItem(key, JSON.stringify(values('Antigo')))
    const writer = createMaintenanceDraftWriter(key)
    writer.schedule(null)
    vi.advanceTimersByTime(300)
    expect(localStorage.getItem(key)).toBeNull()
  })
})
