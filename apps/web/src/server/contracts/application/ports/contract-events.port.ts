export interface ContractEvents {
  readyToSign(contractId: string, actorId: string | null): Promise<void>
  activated(contractId: string, actorId: string | null): Promise<void>
}
