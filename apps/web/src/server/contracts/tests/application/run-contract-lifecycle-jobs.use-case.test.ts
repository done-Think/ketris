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

describe('daily contract job', () => {
  it('closes the agreed move-outs and notifies each contract once', async () => {
    const { notifier, useCase } = setup()
    expect(await useCase.execute(new Date('2031-12-02T12:00:00.000Z'))).toEqual({
      closedContracts: 2,
      notices: 2,
    })
    expect(notifier.expiring).toHaveBeenCalledWith('a', 90)
    expect(notifier.expiring).toHaveBeenCalledWith('b', 30)
  })

  it('does not notify again when another run already recorded the notice', async () => {
    const { repository, notifier, useCase } = setup()
    repository.markExpiryNoticeSent.mockResolvedValueOnce(false)
    expect((await useCase.execute(new Date('2031-12-02T12:00:00.000Z'))).notices).toBe(1)
    expect(notifier.expiring).toHaveBeenCalledTimes(1)
  })

  it('moves on to the other contracts when a notice fails and reports the failure', async () => {
    const { notifier, failures, useCase } = setup()
    notifier.expiring.mockRejectedValueOnce(new Error('falhou'))
    expect((await useCase.execute(new Date('2031-12-02T12:00:00.000Z'))).notices).toBe(1)
    expect(failures.report).toHaveBeenCalledTimes(1)
  })

  it('also sends the contract review notices when the step is wired', async () => {
    const { repository, notifier, failures } = setup()
    const reviewPeriods = { notifyOpenPeriods: vi.fn().mockResolvedValue(3) }
    const now = new Date('2031-12-02T12:00:00.000Z')
    const useCase = new RunContractLifecycleJobsUseCase(
      repository,
      notifier,
      failures,
      reviewPeriods,
    )

    expect(await useCase.execute(now)).toEqual({ closedContracts: 2, notices: 2, reviewNotices: 3 })
    expect(reviewPeriods.notifyOpenPeriods).toHaveBeenCalledWith(now)
  })
})
