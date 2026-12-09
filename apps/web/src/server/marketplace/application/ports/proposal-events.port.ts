export interface ProposalEvents {
  proposalReceived(proposalId: string): Promise<void>
}
