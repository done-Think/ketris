import { describe, expect, it } from 'vitest'

import {
  addCalendarMonths,
  currentContractReviewPeriod,
  contractReviewPeriodOpening,
} from '@server/reviews/domain/contract-review-period'
import { isReviewWindowOpen, reviewDeadline } from '@server/reviews/domain/review-policy'
import type { ContractReviewTimeline } from '@server/reviews/types/contract-review'

const active = (startDate: string): ContractReviewTimeline => ({
  status: 'ACTIVE',
  startDate: new Date(startDate),
  closedAt: null,
})

describe('addCalendarMonths', () => {
  it('fica no último dia do mês quando o dia não existe', () => {
    expect(addCalendarMonths(new Date('2026-08-31'), 6)).toEqual(new Date('2027-02-28'))
    expect(addCalendarMonths(new Date('2027-08-31'), 6)).toEqual(new Date('2028-02-29'))
    expect(addCalendarMonths(new Date('2026-08-31'), 12)).toEqual(new Date('2027-08-31'))
  })

  it('vira o ano', () => {
    expect(addCalendarMonths(new Date('2026-07-15'), 6)).toEqual(new Date('2027-01-15'))
  })
})

describe('contractReviewPeriodOpening', () => {
  it('abre no começo do dia do aniversário em São Paulo, sem converter a data só-dia', () => {
    expect(contractReviewPeriodOpening(new Date('2026-06-01'), 1)).toEqual(
      new Date('2026-12-01T03:00:00.000Z'),
    )
    expect(contractReviewPeriodOpening(new Date('2026-06-01'), 2)).toEqual(
      new Date('2027-06-01T03:00:00.000Z'),
    )
  })

  it('conta cada semestre a partir do início, sem perder o dia 31', () => {
    expect(contractReviewPeriodOpening(new Date('2026-08-31'), 1)).toEqual(
      new Date('2027-02-28T03:00:00.000Z'),
    )
    expect(contractReviewPeriodOpening(new Date('2026-08-31'), 2)).toEqual(
      new Date('2027-08-31T03:00:00.000Z'),
    )
  })
})

describe('currentContractReviewPeriod', () => {
  it('não abre nada antes dos 6 meses', () => {
    expect(
      currentContractReviewPeriod(active('2026-06-01'), new Date('2026-12-01T02:59:59.999Z')),
    ).toBeNull()
  })

  it('abre o S1 no aniversário e fecha no fim do 30º dia em São Paulo', () => {
    const period = currentContractReviewPeriod(
      active('2026-06-01'),
      new Date('2026-12-01T03:00:00.000Z'),
    )

    expect(period).toEqual({
      key: 'S1',
      moment: 'PERIODIC',
      opensAt: new Date('2026-12-01T03:00:00.000Z'),
    })
    const deadline = reviewDeadline(period!.opensAt)
    expect(deadline).toEqual(new Date('2027-01-01T03:00:00.000Z'))
    expect(isReviewWindowOpen(period!.opensAt, new Date('2027-01-01T02:59:59.999Z'))).toBe(true)
    expect(isReviewWindowOpen(period!.opensAt, new Date('2027-01-01T03:00:00.000Z'))).toBe(false)
  })

  it('passa para o S2 e segue contando depois do fim do contrato', () => {
    expect(
      currentContractReviewPeriod(active('2026-06-01'), new Date('2027-06-02T12:00:00.000Z')),
    ).toMatchObject({ key: 'S2' })
    expect(
      currentContractReviewPeriod(active('2026-06-01'), new Date('2028-12-02T12:00:00.000Z')),
    ).toMatchObject({ key: 'S5' })
  })

  it('abre o final no encerramento, mesmo antes dos 6 meses', () => {
    const closedAt = new Date('2026-09-10T15:00:00.000Z')

    expect(
      currentContractReviewPeriod(
        { status: 'CLOSED', startDate: new Date('2026-06-01'), closedAt },
        new Date('2026-09-11T12:00:00.000Z'),
      ),
    ).toEqual({ key: 'END', moment: 'CLOSING', opensAt: closedAt })
  })

  it('troca o semestre aberto pelo final quando o contrato encerra', () => {
    expect(
      currentContractReviewPeriod(
        {
          status: 'CLOSED',
          startDate: new Date('2026-06-01'),
          closedAt: new Date('2026-12-05T15:00:00.000Z'),
        },
        new Date('2026-12-10T12:00:00.000Z'),
      ),
    ).toMatchObject({ key: 'END' })
  })

  it('nunca abre em contrato cancelado ou ainda não assinado', () => {
    const now = new Date('2027-12-10T12:00:00.000Z')

    expect(
      currentContractReviewPeriod({ ...active('2026-06-01'), status: 'CANCELED' }, now),
    ).toBeNull()
    expect(
      currentContractReviewPeriod({ ...active('2026-06-01'), status: 'AWAITING_SIGNATURE' }, now),
    ).toBeNull()
  })
})
