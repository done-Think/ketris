import { describe, expect, it } from 'vitest'

import { faceCheckErrorMessage } from '../http/error-messages'

function requestIn(locale: string) {
  return new Request('http://localhost/api/face_check/sessions', {
    headers: { 'accept-language': locale },
  })
}

describe('faceCheckErrorMessage', () => {
  it.each([
    ['pt-BR', 'O teste grátis terminou. Ative o plano para continuar.'],
    ['en-US', 'The free trial has ended. Activate the plan to continue.'],
    ['es-ES', 'La prueba gratuita ha terminado. Activa el plan para continuar.'],
  ])('explains the ended trial in %s instead of the generic failure', (locale, message) => {
    expect(faceCheckErrorMessage('TRIAL_EXPIRED', requestIn(locale))).toBe(message)
  })

  it('keeps the generic failure for an unknown code', () => {
    expect(faceCheckErrorMessage('NOT_A_CODE', requestIn('pt-BR'))).toBe(
      'Não foi possível concluir a solicitação.',
    )
  })
})
