import { describe, expect, it, vi } from 'vitest'
import { AdjustContractRentUseCase } from '../../../application/use-cases/adjust-contract-rent.use-case'
import type { ContractWorkflowRepository } from '../../../application/ports/contract-workflow-repository.port'
import { assertRentAdjustable } from '../../../domain/contract-workflow-rules'
import { contractFixture } from '../../fixtures/contract'
import { documentActor } from '../../fixtures/document'

const effectiveFrom = new Date('2031-06-01T00:00:00.000Z')

function setup(send = vi.fn().mockResolvedValue(undefined)) {
  const contract = contractFixture({ status: 'ACTIVE' })
  const repository = {
    adjustRent: vi
      .fn<ContractWorkflowRepository['adjustRent']>()
      .mockResolvedValue({ contract, previousAmount: 1750.75, adjustedCharges: 7 }),
  } as unknown as ContractWorkflowRepository
  const failures = { report: vi.fn() }
  const useCase = new AdjustContractRentUseCase(repository, { send }, failures)
  const input = {
    ...documentActor,
    amount: 1900,
    effectiveFrom,
    reason: '  IPCA  ',
    locale: 'pt-BR' as const,
  }
  return { contract, repository, failures, useCase, input, send }
}

describe('AdjustContractRentUseCase', () => {
  it('registra o reajuste no escopo do ator e avisa cada e-mail distinto uma vez', async () => {
    const { repository, useCase, input, send, contract } = setup()
    const result = await useCase.execute({ ...input, actorRole: 'AGENT' })

    expect(repository.adjustRent).toHaveBeenCalledWith(
      'contract',
      { tenantId: 'agency', actorId: 'manager', responsibleId: 'manager' },
      { amount: 1900, effectiveFrom, reason: 'IPCA' },
    )
    expect(result).toMatchObject({ adjustedCharges: 7, emailsNotSent: 0 })
    expect(send).toHaveBeenCalledTimes(new Set(contract.parties.map((p) => p.email)).size)
    const mail = send.mock.calls[0][0]
    expect(mail.text).toContain('1.750,75')
    expect(mail.text).toContain('1.900,00')
    expect(mail.html).toContain('IPCA')
  })

  it('não desfaz o reajuste quando um e-mail falha: reporta e conta', async () => {
    const send = vi.fn().mockRejectedValue(new Error('SES indisponível'))
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { useCase, input, failures, contract } = setup(send)

    const result = await useCase.execute(input)

    const recipients = new Set(contract.parties.map((party) => party.email)).size
    expect(result.emailsNotSent).toBe(recipients)
    expect(failures.report).toHaveBeenCalledTimes(recipients)
  })

  it.each(['RENTER', 'PROPERTY_OWNER'] as const)('impede o reajuste por %s', async (actorRole) => {
    const { repository, useCase, input, send } = setup()
    await expect(useCase.execute({ ...input, actorRole })).rejects.toThrow()
    expect(repository.adjustRent).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })
})

describe('assertRentAdjustable', () => {
  const contract = {
    status: 'ACTIVE' as const,
    amount: 1000,
    startDate: new Date('2031-01-01T00:00:00.000Z'),
    endDate: new Date('2032-01-01T00:00:00.000Z'),
  }

  it('aceita aumento e redução dentro do período', () => {
    expect(() =>
      assertRentAdjustable(contract, { amount: 1100, effectiveFrom, reason: null }),
    ).not.toThrow()
    expect(() =>
      assertRentAdjustable(contract, { amount: 900, effectiveFrom, reason: null }),
    ).not.toThrow()
  })

  it.each(['DRAFT', 'AWAITING_SIGNATURE', 'CANCELED', 'CLOSED'] as const)(
    'recusa contrato %s',
    (status) => {
      expect(() =>
        assertRentAdjustable(
          { ...contract, status },
          { amount: 1100, effectiveFrom, reason: null },
        ),
      ).toThrow('ativo')
    },
  )

  it('recusa o mesmo valor e vigência fora do período', () => {
    expect(() =>
      assertRentAdjustable(contract, { amount: 1000, effectiveFrom, reason: null }),
    ).toThrow()
    expect(() =>
      assertRentAdjustable(contract, {
        amount: 1100,
        effectiveFrom: new Date('2030-12-31'),
        reason: null,
      }),
    ).toThrow()
    expect(() =>
      assertRentAdjustable(contract, {
        amount: 1100,
        effectiveFrom: new Date('2032-01-02'),
        reason: null,
      }),
    ).toThrow()
  })
})
