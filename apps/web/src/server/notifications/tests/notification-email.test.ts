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

  it('o convite para avaliar a imobiliária fala do semestre ou do encerramento', async () => {
    const periodic = await buildNotificationEmail({
      locale: 'pt-BR',
      kind: 'CONTRACT_REVIEW_OPEN',
      params: { agency: 'Morada Prime', property: 'Studio', moment: 'periodic' },
      recipientName: 'João',
      link: 'https://app.ketris.com.br/pt/dashboard/contracts/c1',
    })
    const closing = await buildNotificationEmail({
      locale: 'pt-BR',
      kind: 'CONTRACT_REVIEW_OPEN',
      params: { agency: 'Morada Prime', property: 'Studio', moment: 'closing' },
      recipientName: 'Carla',
      link: 'https://app.ketris.com.br/pt/dashboard/contracts/c2',
    })

    expect(periodic.subject).toBe('Hora de avaliar a Morada Prime')
    expect(periodic.text).not.toEqual(closing.text)
    expect(closing.text).toContain('https://app.ketris.com.br/pt/dashboard/contracts/c2')
  })

  it.each(['pt-BR', 'en-US', 'es-ES'] as const)(
    'the review moderation notices are written in %s',
    async (locale) => {
      const received = await buildNotificationEmail({
        locale,
        kind: 'REVIEW_RECEIVED',
        params: { score: '4.5', reviewerType: 'visitor', subject: 'broker' },
        recipientName: 'Rafael',
        link: 'https://app.ketris.com.br/pt/dashboard/public-profile',
      })
      const decided = await buildNotificationEmail({
        locale,
        kind: 'REVIEW_DISPUTE_DECIDED',
        params: { outcome: 'rejected', subject: 'agency' },
        recipientName: 'Ana',
        link: 'https://app.ketris.com.br/pt/dashboard/public-profile/agency',
      })
      const moderated = await buildNotificationEmail({
        locale,
        kind: 'REVIEW_MODERATED',
        params: { outcome: 'commentHidden', subject: 'agency', target: 'Morada Prime' },
        recipientName: 'Lia',
        link: 'https://app.ketris.com.br/pt/dashboard',
      })

      expect(received.text).toContain('4.5')
      expect(moderated.text).toContain('Morada Prime')
      for (const email of [received, decided, moderated]) {
        expect(email.subject).not.toMatch(/[{}]/)
        expect(email.text).not.toMatch(/[{}]/)
      }
    },
  )
})
