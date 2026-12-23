import { describe, expect, it } from 'vitest'

import { buildAccessChargeEmail } from '../../application/access-charge-email'

const input = {
  locale: 'pt-BR' as const,
  name: 'Conta <A>',
  value: 99.9,
  dueDate: new Date('2027-04-10T00:00:00.000Z'),
  planUrl: 'https://app.ketris.test/pt/dashboard/plan',
}

const normalize = (value: string) => value.replace(/\u00a0/g, ' ')

describe('buildAccessChargeEmail', () => {
  it('subject and body show "Seu plano: R$ X, vence em dd/mm/aaaa"', async () => {
    const email = await buildAccessChargeEmail(input)

    expect(normalize(email.subject)).toContain('Seu plano: R$ 99,90, vence em 10/04/2027')
    expect(normalize(email.html)).toContain('Seu plano: R$ 99,90, vence em 10/04/2027')
    expect(normalize(email.text)).toContain('Seu plano: R$ 99,90, vence em 10/04/2027')
  })

  it('the "Pagar agora" button opens the Ketris plan page', async () => {
    const email = await buildAccessChargeEmail(input)

    expect(email.html).toMatch(
      /<a href="https:\/\/app\.ketris\.test\/pt\/dashboard\/plan"[^>]*>Pagar agora<\/a>/,
    )
    expect(email.html).not.toContain('asaas.com')
    expect(email.text).toContain('Pagar agora: https://app.ketris.test/pt/dashboard/plan')
  })

  it.each(['pt-BR', 'en-US', 'es-ES'] as const)('does not mention boleto (%s)', async (locale) => {
    const email = await buildAccessChargeEmail({ ...input, locale })

    expect(email.text.toLowerCase()).not.toContain('boleto')
    expect(email.html.toLowerCase()).not.toContain('boleto')
  })

  it('escapes the account name in the HTML', async () => {
    const email = await buildAccessChargeEmail(input)

    expect(email.html).toContain('Conta &lt;A&gt;')
    expect(email.html).not.toContain('Conta <A>')
  })

  it('uses the owner locale', async () => {
    const english = await buildAccessChargeEmail({
      ...input,
      locale: 'en-US',
      planUrl: 'https://app.ketris.test/en/dashboard/plan',
    })
    const spanish = await buildAccessChargeEmail({ ...input, locale: 'es-ES' })

    expect(normalize(english.subject)).toContain('Your plan: R$99.90, due on 04/10/2027')
    expect(english.html).toContain('<html lang="en-US">')
    expect(english.html).toContain('Pay now')
    expect(normalize(spanish.subject)).toContain('Tu plan: 99,90 BRL, vence el 10/04/2027')
    expect(spanish.html).toContain('Pagar ahora')
  })
})
