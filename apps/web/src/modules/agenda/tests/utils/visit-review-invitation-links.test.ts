import { describe, expect, it } from 'vitest'

import { visitReviewWhatsAppUrl } from '../../utils/visit-review-invitation-links'

describe('visitReviewWhatsAppUrl', () => {
  it('adds the Brazil code to a mobile or landline number and encodes the message', () => {
    expect(visitReviewWhatsAppUrl('(11) 98888-7777', 'Olá & até já')).toBe(
      'https://wa.me/5511988887777?text=Ol%C3%A1%20%26%20at%C3%A9%20j%C3%A1',
    )
    expect(visitReviewWhatsAppUrl('(11) 3888-7777', 'Oi')).toBe(
      'https://wa.me/551138887777?text=Oi',
    )
  })

  it('keeps a number that already has the country code', () => {
    expect(visitReviewWhatsAppUrl('+55 11 98888-7777', 'Oi')).toBe(
      'https://wa.me/5511988887777?text=Oi',
    )
  })

  it('gives no link for a phone too short to reach anyone', () => {
    expect(visitReviewWhatsAppUrl('98888-777', 'Oi')).toBeNull()
    expect(visitReviewWhatsAppUrl('', 'Oi')).toBeNull()
  })
})
