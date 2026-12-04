import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { useCurrentMonth } from '../../hooks/use-current-month'

const lastEveningOfNovemberInSaoPaulo = new Date('2026-12-01T02:30:00.000Z')
const firstMinuteOfDecemberInSaoPaulo = new Date('2026-12-01T03:00:00.000Z')

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('useCurrentMonth', () => {
  it('returns the month in São Paulo, not the UTC one', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(lastEveningOfNovemberInSaoPaulo)

    const { result } = renderHook(() => useCurrentMonth())

    expect(result.current).toBe('2026-11')
  })

  it('turns to the new month on its own while the tab stays open', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    vi.setSystemTime(lastEveningOfNovemberInSaoPaulo)
    const { result } = renderHook(() => useCurrentMonth())

    vi.setSystemTime(firstMinuteOfDecemberInSaoPaulo)
    act(() => {
      vi.advanceTimersByTime(60_000)
    })

    expect(result.current).toBe('2026-12')
  })

  it.each([
    ['the window gets focus', () => window.dispatchEvent(new Event('focus'))],
    ['the tab becomes visible', () => document.dispatchEvent(new Event('visibilitychange'))],
  ])('turns to the new month as soon as %s', (_label, comeBack) => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(lastEveningOfNovemberInSaoPaulo)
    const { result } = renderHook(() => useCurrentMonth())

    vi.setSystemTime(firstMinuteOfDecemberInSaoPaulo)
    act(comeBack)

    expect(result.current).toBe('2026-12')
  })

  it('renders again only when the month changes', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    vi.setSystemTime(new Date('2026-11-15T12:00:00.000Z'))
    let renders = 0
    renderHook(() => {
      renders += 1
      return useCurrentMonth()
    })

    act(() => {
      vi.advanceTimersByTime(10 * 60_000)
      window.dispatchEvent(new Event('focus'))
    })

    expect(renders).toBe(1)
  })

  it('stops checking after the page unmounts', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    const removeWindowListener = vi.spyOn(window, 'removeEventListener')
    const removeDocumentListener = vi.spyOn(document, 'removeEventListener')
    const { unmount } = renderHook(() => useCurrentMonth())
    expect(vi.getTimerCount()).toBe(1)

    unmount()

    expect(vi.getTimerCount()).toBe(0)
    expect(removeWindowListener).toHaveBeenCalledWith('focus', expect.any(Function))
    expect(removeDocumentListener).toHaveBeenCalledWith('visibilitychange', expect.any(Function))
  })
})
