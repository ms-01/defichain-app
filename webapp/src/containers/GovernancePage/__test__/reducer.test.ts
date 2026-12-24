import { describe, expect, it } from 'vitest';
import reducer, {
  clearVoteFeedback,
  fetchProposalDetailSuccess,
  fetchProposalsFailure,
  fetchProposalsRequest,
  fetchProposalsSuccess,
  initialState,
  setStatusFilter,
  setTypeFilter,
  submitVoteFailure,
  submitVoteRequest,
  submitVoteSuccess,
} from '../reducer';
import { parseGovProposal } from '../service';

const sampleProposal = parseGovProposal({
  proposalId: '1'.repeat(64),
  title: 'Sample CFP',
  status: 'Voting',
  type: 'CommunityFundProposal',
  amount: 1000,
  currentCycle: 1,
  totalCycles: 1,
  cycleEndHeight: 500,
});

describe('GovernancePage reducer', () => {
  it('handles proposal loading lifecycle', () => {
    let state = reducer(initialState, fetchProposalsRequest());
    expect(state.isLoadingProposals).toBe(true);
    expect(state.proposalsLoadError).toBe('');

    state = reducer(state, fetchProposalsSuccess([sampleProposal]));
    expect(state.isLoadingProposals).toBe(false);
    expect(state.isProposalsLoaded).toBe(true);
    expect(state.proposals).toHaveLength(1);

    state = reducer(state, fetchProposalsFailure('node down'));
    expect(state.isLoadingProposals).toBe(false);
    expect(state.proposalsLoadError).toBe('node down');
  });

  it('updates individual proposal detail and filters', () => {
    let state = reducer(initialState, fetchProposalsSuccess([sampleProposal]));
    state = reducer(
      state,
      fetchProposalDetailSuccess({
        ...sampleProposal,
        votesYes: 12,
        talliesLoaded: true,
      })
    );
    expect(state.proposals[0].votesYes).toBe(12);
    expect(state.proposals[0].talliesLoaded).toBe(true);

    state = reducer(state, setStatusFilter('Voting'));
    state = reducer(state, setTypeFilter('CFP'));
    expect(state.statusFilter).toBe('Voting');
    expect(state.typeFilter).toBe('CFP');
  });

  it('tracks vote submission state and clearing feedback', () => {
    let state = reducer(
      initialState,
      submitVoteRequest({
        proposalId: sampleProposal.proposalId,
        masternodeIds: ['mn1'],
        decision: 'yes',
      })
    );
    expect(state.isSubmittingVote).toBe(true);

    state = reducer(
      state,
      submitVoteSuccess({
        proposalId: sampleProposal.proposalId,
        results: [{ masternodeId: 'mn1', decision: 'yes', txid: 'tx123' }],
      })
    );
    expect(state.isSubmittingVote).toBe(false);
    expect(state.voteResults).toHaveLength(1);
    expect(state.lastVotedProposalId).toBe(sampleProposal.proposalId);

    state = reducer(state, clearVoteFeedback());
    expect(state.voteResults).toEqual([]);
    expect(state.voteError).toBe('');

    state = reducer(state, submitVoteFailure('wallet locked'));
    expect(state.voteError).toBe('wallet locked');
  });
});
