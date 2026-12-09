export type OpportunityResponseOutcome = 'accepted' | 'rejected' | 'moreInformation'

export interface OpportunityEvents {
  proposalAnswered(
    proposalId: string,
    outcome: OpportunityResponseOutcome,
    actorId: string | null,
  ): Promise<void>
}
