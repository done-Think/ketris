import { describe, expect, it } from 'vitest'

import { buildNotificationEmail } from '../application/notification-email'

const link = 'https://app.ketris.com.br/pt/visit-review/tok_en-1'

describe('buildNotificationEmail', () => {
  it('o convite de avaliação traz as 5 estrelas que já abrem a página com a nota', async () => {
    const email = await buildNotificationEmail({
      locale: 'pt-BR',
      kind: 'REVIEW_INVITATION',
      params: { broker: 'Rafael <Lima>', agency: 'Morada Prime' },
      recipientName: 'Lia',
      link,
      ratingInvite: true,
    })

    for (const score of [1, 2, 3, 4, 5]) expect(email.html).toContain(`${link}?score=${score}`)
    expect(email.html).toContain('Rafael &lt;Lima&gt;')
    expect(email.html).not.toContain('Rafael <Lima>')
    expect(email.text).toContain(link)
    expect(email.subject).toBe('Como foi a sua visita?')
  })

  it('os outros avisos continuam sem estrelas', async () => {
    const email = await buildNotificationEmail({
      locale: 'en-US',
      kind: 'MAINTENANCE_PROVIDER_LOW_RATINGS',
      params: { provider: 'Hidro', count: '2' },
      recipientName: 'Ana',
      link: 'https://app.ketris.com.br/en/dashboard/maintenance',
    })

    expect(email.html).not.toContain('score=')
  })
})
