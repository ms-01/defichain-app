import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import {
  GovProposal,
  ProposalFilterStatus,
  ProposalFilterType,
  VoteDecision,
  VoteResultItem,
} from './interfaces';
import { GovernanceState } from './types';

export const initialState: GovernanceState = {
  proposals: [],
  isLoadingProposals: false,
  isProposalsLoaded: false,
  proposalsLoadError: '',
  statusFilter: 'all',
  typeFilter: 'all',
  isSubmittingVote: false,
  voteResults: [],
  voteError: '',
  lastVotedProposalId: '',
};

const governanceSlice = createSlice({
  name: 'governance',
  initialState,
  reducers: {
    fetchProposalsRequest(state) {
      state.isLoadingProposals = true;
      state.proposalsLoadError = '';
    },
    fetchProposalsSuccess(state, action: PayloadAction<GovProposal[]>) {
      state.proposals = action.payload;
      state.isLoadingProposals = false;
      state.isProposalsLoaded = true;
      state.proposalsLoadError = '';
    },
    fetchProposalsFailure(state, action: PayloadAction<string>) {
      state.isLoadingProposals = false;
      state.isProposalsLoaded = true;
      state.proposalsLoadError = action.payload;
    },
    fetchProposalDetailRequest(_state, _action: PayloadAction<string>) {
      // handled in saga
    },
    fetchProposalDetailSuccess(state, action: PayloadAction<GovProposal>) {
      const idx = state.proposals.findIndex(
        (p) => p.proposalId === action.payload.proposalId
      );
      if (idx >= 0) {
        state.proposals[idx] = action.payload;
      }
    },
    setStatusFilter(state, action: PayloadAction<ProposalFilterStatus>) {
      state.statusFilter = action.payload;
    },
    setTypeFilter(state, action: PayloadAction<ProposalFilterType>) {
      state.typeFilter = action.payload;
    },
    submitVoteRequest(
      state,
      _action: PayloadAction<{
        proposalId: string;
        masternodeIds: string[];
        decision: VoteDecision;
      }>
    ) {
      state.isSubmittingVote = true;
      state.voteError = '';
      state.voteResults = [];
    },
    submitVoteSuccess(
      state,
      action: PayloadAction<{
        proposalId: string;
        results: VoteResultItem[];
      }>
    ) {
      state.isSubmittingVote = false;
      state.voteResults = action.payload.results;
      state.lastVotedProposalId = action.payload.proposalId;
    },
    submitVoteFailure(state, action: PayloadAction<string>) {
      state.isSubmittingVote = false;
      state.voteError = action.payload;
    },
    clearVoteFeedback(state) {
      state.voteResults = [];
      state.voteError = '';
      state.lastVotedProposalId = '';
    },
  },
});

const { actions, reducer } = governanceSlice;

export const {
  fetchProposalsRequest,
  fetchProposalsSuccess,
  fetchProposalsFailure,
  fetchProposalDetailRequest,
  fetchProposalDetailSuccess,
  setStatusFilter,
  setTypeFilter,
  submitVoteRequest,
  submitVoteSuccess,
  submitVoteFailure,
  clearVoteFeedback,
} = actions;

export default reducer;
