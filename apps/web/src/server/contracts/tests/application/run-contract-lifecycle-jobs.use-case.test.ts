import { describe, expect, it, vi } from 'vitest'
import { RunContractLifecycleJobsUseCase } from '../../application/use-cases/run-contract-lifecycle-jobs.use-case'
import type { ContractWorkflowRepository } from '../../application/ports/contract-workflow-repository.port'

const notice = (contractId: string, daysBefore: number) => ({
  tenantId: 'tenant',
  contractId,
  endDate: new Date('2032-01-01T00:00:00.000Z'),
  daysBefore,
})

function setup() {
  const repository = {
    closeScheduledExits: vi
      .fn<ContractWorkflowRepository['closeScheduledExits']>()
      .mockResolvedValue(2),
    expiryNoticesDue: vi
      .fn<ContractWorkflowRepository['expiryNoticesDue']>()
      .mockResolvedValue([notice('a', 90), notice('b', 30)]),
    markExpiryNoticeSent: vi
      .fn<ContractWorkflowRepository['markExpiryNoticeSent']>()
      .mockResolvedValue(true),
  }
  const notifier = { expiring: vi.fn().mockResolvedValue(undefined) }
  const failures = { report: vi.fn() }
  const useCase = new RunContractLifecycleJobsUseCase(repository, notifier, failures)
  return { repository, notifier, failures, useCase }
}

describe('rotina diária de contratos', () => {
  it('fecha as saídas combinadas e avisa cada contrato uma vez', async () => {
    const { notifier, useCase } = setup()
    expect(await useCase.execute(new Date('2031-12-02T12:00:00.000Z'))).toEqual({
      closedContracts: 2,
      notices: 2,
    })
    expect(notifier.expiring).toHaveBeenCalledWith('a', 90)
    expect(notifier.expiring).toHaveBeenCalledWith('b', 30)
  })

  it('não avisa de novo quando outra execução já registrou o aviso', async () => {
    const { repository, notifier, useCase } = setup()
    repository.markExpiryNoticeSent.mockResolvedValueOnce(false)
    expect((await useCase.execute(new Date('2031-12-02T12:00:00.000Z'))).notices).toBe(1)
    expect(notifier.expiring).toHaveBeenCalledTimes(1)
  })

  it('segue para os demais contratos quando um aviso falha e reporta a falha', async () => {
    const { notifier, failures, useCase } = setup()
    notifier.expiring.mockRejectedValueOnce(new Error('falhou'))
    expect((await useCase.execute(new Date('2031-12-02T12:00:00.000Z'))).notices).toBe(1)
    expect(failures.report).toHaveBeenCalledTimes(1)
  })
})
