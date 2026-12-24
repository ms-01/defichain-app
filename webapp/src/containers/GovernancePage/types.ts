import {
  GovProposal,
  ProposalFilterStatus,
  ProposalFilterType,
  VoteResultItem,
} from './interfaces';

export interface GovernanceState {
  proposals: GovProposal[];
  isLoadingProposals: boolean;
  isProposalsLoaded: boolean;
  proposalsLoadError: string;
  statusFilter: ProposalFilterStatus;
  typeFilter: ProposalFilterType;
  isSubmittingVote: boolean;
  voteResults: VoteResultItem[];
  voteError: string;
  lastVotedProposalId: string;
}
