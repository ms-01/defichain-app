export type GovProposalRawType = 'CommunityFundProposal' | 'VoteOfConfidence' | string;
export type GovProposalType = 'CFP' | 'DFIP';
export type GovProposalStatus = 'Voting' | 'Completed' | 'Rejected' | string;
export type ProposalFilterStatus = 'all' | 'Voting' | 'Completed' | 'Rejected';
export type ProposalFilterType = 'all' | 'CFP' | 'DFIP';
export type VoteDecision = 'yes' | 'no' | 'neutral';

export interface GovProposalTallies {
  votesPossible?: number;
  votesPresent?: number;
  votesPresentPct?: string;
  votesYes?: number;
  votesYesPct?: string;
  votesNo?: number;
  votesNeutral?: number;
  votesInvalid?: number;
  feeRedistributionPerVote?: number;
  feeRedistributionTotal?: number;
  talliesLoaded: boolean;
  talliesError?: string;
}

export interface GovProposalVote {
  proposalId: string;
  masternodeId: string;
  cycle: number;
  vote: 'YES' | 'NO' | 'NEUTRAL' | string;
  valid: boolean;
}

export interface GovProposal extends GovProposalTallies {
  proposalId: string;
  creationHeight: number;
  title: string;
  context: string;
  contextHash: string;
  status: GovProposalStatus;
  rawType: GovProposalRawType;
  displayType: GovProposalType;
  amount?: number;
  payoutAddress?: string;
  currentCycle: number;
  totalCycles: number;
  cycleEndHeight: number;
  proposalEndHeight: number;
  votingPeriod: number;
  quorum: string;
  approvalThreshold: string;
  fee?: number;
  options: string[];
  isEmergency: boolean;
  myVotes: GovProposalVote[];
}

export interface EligibleVotingMasternode {
  hash: string;
  ownerAuthAddress: string;
  operatorAuthAddress: string;
  state: string;
  mintedBlocks: number;
  hasMintedBlocks: boolean;
}

export interface VotePayload {
  proposalId: string;
  masternodeId: string;
  decision: VoteDecision;
}

export interface VoteResultItem {
  masternodeId: string;
  decision: VoteDecision;
  txid?: string;
  error?: string;
}
