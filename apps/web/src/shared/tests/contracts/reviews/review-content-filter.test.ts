import { describe, expect, it } from 'vitest'

import { detectReviewContentFlags } from '../../../contracts/reviews/review-content-filter'

describe('detectReviewContentFlags', () => {
  it('returns no flag for empty or clean text', () => {
    expect(detectReviewContentFlags(null)).toEqual([])
    expect(detectReviewContentFlags('   ')).toEqual([])
    expect(
      detectReviewContentFlags('Atendimento ótimo, nota 10. Aluguel de R$ 1.500,00 em 2025-2026.'),
    ).toEqual([])
  })

  it.each([
    'Me liga no (11) 98765-4321',
    'whats 11987654321',
    'fone 11 3456-7890',
    '+55 11 98765-4321',
    'celular 98765-4321',
  ])('flags a phone number in "%s"', (text) => {
    expect(detectReviewContentFlags(text)).toEqual(['PHONE'])
  })

  it.each(['CEP 01310-100', 'apto 1203 bloco 2', 'entre 2.500 e 3.000', 'protocolo 12345678'])(
    'does not flag "%s" as a phone',
    (text) => {
      expect(detectReviewContentFlags(text)).toEqual([])
    },
  )

  it('flags a valid CPF with or without punctuation and ignores an invalid one', () => {
    expect(detectReviewContentFlags('meu cpf 529.982.247-25')).toEqual(['CPF'])
    expect(detectReviewContentFlags('cpf 52998224725')).toEqual(['CPF'])
    expect(detectReviewContentFlags('número 111.111.111-11')).toEqual([])
  })

  it('flags e-mails without reporting them as links', () => {
    expect(detectReviewContentFlags('escreva para joao.silva@gmail.com')).toEqual(['EMAIL'])
  })

  it.each([
    'veja https://exemplo.com.br/x',
    'acesse www.meusite.net',
    'acesse www.x.com',
    'olha meusite.com.br',
    'site.com.br',
    'me segue no instagram.com/fulano',
    'Visite Meusite.com',
    'VISITE MEUSITE.COM.BR',
    'encurtei em bit.ly/abc',
    'meu contato: fulano.me/zap',
    'loja em fulano.store.br',
  ])('flags a link in "%s"', (text) => {
    expect(detectReviewContentFlags(text)).toEqual(['LINK'])
  })

  it.each([
    'Muito bom.Com certeza recomendo',
    'atendeu bem.me ligou no dia seguinte',
    'Baixei o app.Muito prático',
    'Atendimento online.Nota dez',
    'Explicou tudo.Info clara sobre o contrato',
  ])('does not flag two sentences without a space as a link in "%s"', (text) => {
    expect(detectReviewContentFlags(text)).toEqual([])
  })

  it('flags blocked terms as whole words, ignoring case and accents', () => {
    expect(detectReviewContentFlags('Que MERDA de atendimento')).toEqual(['PROFANITY'])
    expect(detectReviewContentFlags('Desgraçado')).toEqual(['PROFANITY'])
    expect(detectReviewContentFlags('A computação do contrato demorou')).toEqual([])
    expect(detectReviewContentFlags('Shitake no restaurante ao lado')).toEqual([])
  })

  it('returns every flag once, in a fixed order', () => {
    expect(
      detectReviewContentFlags(
        'porra, liga (11) 98765-4321 ou (11) 91234-5678, a@b.com, cpf 529.982.247-25, www.x.com',
      ),
    ).toEqual(['PROFANITY', 'PHONE', 'EMAIL', 'CPF', 'LINK'])
  })
})
