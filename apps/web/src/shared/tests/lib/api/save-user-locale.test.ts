import { describe, expect, it, vi } from 'vitest'

import { HttpClient } from '@shared/lib/api/http-client'
import { saveUserLocale } from '@shared/lib/api/save-user-locale'

describe('saveUserLocale', () => {
  it('sends the picked language to the signed-in user profile', async () => {
    const client = new HttpClient('/api')
    const put = vi.spyOn(client, 'put').mockResolvedValue(undefined)

    await saveUserLocale('es-ES', client)

    expect(put).toHaveBeenCalledWith('/auth/me/locale', { locale: 'es-ES' })
  })

  it('does not fail when the language cannot be saved', async () => {
    const client = new HttpClient('/api')
    vi.spyOn(client, 'put').mockRejectedValue(new Error('offline'))

    await expect(saveUserLocale('en-US', client)).resolves.toBeUndefined()
  })
})
