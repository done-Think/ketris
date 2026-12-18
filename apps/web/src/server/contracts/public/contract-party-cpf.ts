import { maskCpf } from '../domain/contract-party-privacy'
import { AesContractDataProtector } from '../infrastructure/aes-contract-data-protector'
import type { ContractCpfContext } from '../types/data-protection'

const protector = new AesContractDataProtector()

export function maskedContractPartyCpf(cpf: string, context: ContractCpfContext): string {
  return maskCpf(protector.decryptCpf(cpf, context))
}
