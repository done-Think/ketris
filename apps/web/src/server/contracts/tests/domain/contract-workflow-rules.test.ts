import { expect, it } from 'vitest'
import {
  assertContractEditable,
  assertContractTransition,
  contractChangedFields,
} from '../../domain/contract-workflow-rules'
import { contractFixture } from '../fixtures/contract'
import type { ContractEditData } from '../../types/workflow'

it.each(['DRAFT', 'IN_REVIEW', 'AWAITING_SIGNATURE'] as const)(
  'allows editing %s only without signatures',
  (status) => {
    expect(() =>
      assertContractEditable({ status, parties: [{ signatureStatus: 'PENDING' }] }),
    ).not.toThrow()
    expect(() =>
      assertContractEditable({ status, parties: [{ signatureStatus: 'SIGNED' }] }),
    ).toThrow()
  },
)
it.each(['SIGNED', 'ACTIVE', 'CLOSED', 'CANCELED'] as const)(
  'blocks editing in the %s status',
  (status) => {
    expect(() => assertContractEditable({ status, parties: [] })).toThrow()
  },
)
it('separates cancelling inactive contracts from closing active ones', () => {
  expect(() => assertContractTransition('AWAITING_SIGNATURE', 'CANCEL')).not.toThrow()
  expect(() => assertContractTransition('ACTIVE', 'CLOSE')).not.toThrow()
  expect(() => assertContractTransition('ACTIVE', 'CANCEL')).toThrow()
  expect(() => assertContractTransition('AWAITING_SIGNATURE', 'CLOSE')).toThrow()
  expect(() => assertContractTransition('CANCELED', 'CANCEL')).toThrow()
  expect(() => assertContractTransition('CLOSED', 'CLOSE')).toThrow()
})
it('does not invalidate the PDF when only the CPF, phone or e-mail formatting changes', () => {
  const contract = contractFixture()
  const data: ContractEditData = {
    ...contract,
    parties: contract.parties.map((party) => ({
      ...party,
      cpf: party.cpf.replace(/\D/g, ''),
      phone: '(11) 99999-9999',
      email: party.email.toUpperCase(),
    })),
  }
  expect(contractChangedFields(contract, data)).toEqual([])
  expect(contractChangedFields(contract, { ...data, amount: 2450.76 })).toEqual(['amount'])
  expect(
    contractChangedFields(contract, {
      ...data,
      parties: [{ ...data.parties[0], email: 'other@example.test' }, data.parties[1]],
    }),
  ).toEqual(['parties'])
})
it('registra a troca de multa e juros e ignora quando o pedido não traz os campos', () => {
  const contract = contractFixture({ lateFeeRate: 2, monthlyInterestRate: 1 })
  const data: ContractEditData = { ...contract }
  expect(contractChangedFields(contract, data)).toEqual([])
  expect(
    contractChangedFields(contract, {
      ...data,
      lateFeeRate: undefined,
      monthlyInterestRate: undefined,
    }),
  ).toEqual([])
  expect(contractChangedFields(contract, { ...data, lateFeeRate: 10 })).toEqual(['lateFeeRate'])
  expect(contractChangedFields(contract, { ...data, monthlyInterestRate: null })).toEqual([
    'monthlyInterestRate',
  ])
})
