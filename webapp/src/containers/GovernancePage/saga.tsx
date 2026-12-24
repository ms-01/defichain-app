import { call, put, select, takeLatest } from 'redux-saga/effects';
import { PayloadAction } from '@reduxjs/toolkit';
import * as log from '../../utils/electronLogger';
import { getErrorMessage, remapNodeError } from '../../utils/utility';
import { RootState } from '../../app/rootTypes';
import { GovProposal, VoteDecision, VoteResultItem } from './interfaces';
import {
  fetchProposalsRequest,
  fetchProposalsSuccess,
  fetchProposalsFailure,
  fetchProposalDetailRequest,
  fetchProposalDetailSuccess,
  submitVoteRequest,
  submitVoteSuccess,
  submitVoteFailure,
} from './reducer';
import {
  handleFetchGovernanceProposals,
  handleFetchProposalDetail,
  submitVotesSequentially,
} from './service';

export function* fetchProposals() {
  try {
    const proposals: GovProposal[] = yield call(handleFetchGovernanceProposals);
    yield put(fetchProposalsSuccess(proposals));
  } catch (e) {
    const message = remapNodeError(getErrorMessage(e));
    yield put(fetchProposalsFailure(message));
    log.error(message);
  }
}

export function* fetchProposalDetail(action: PayloadAction<string>) {
  try {
    const proposalId = action.payload;
    const proposals: GovProposal[] = yield select(
      (state: RootState) => state.governance.proposals
    );
    const base = proposals.find((p) => p.proposalId === proposalId);
    if (!base) {
      return;
    }
    const updated: GovProposal = yield call(
      handleFetchProposalDetail,
      proposalId,
      base
    );
    yield put(fetchProposalDetailSuccess(updated));
  } catch (e) {
    log.error(remapNodeError(getErrorMessage(e)));
  }
}

export function* submitVote(
  action: PayloadAction<{
    proposalId: string;
    masternodeIds: string[];
    decision: VoteDecision;
  }>
) {
  try {
    const { proposalId, masternodeIds, decision } = action.payload;
    const results: VoteResultItem[] = yield call(
      submitVotesSequentially,
      proposalId,
      masternodeIds,
      decision
    );
    yield put(submitVoteSuccess({ proposalId, results }));
    // Refresh the proposal's tallies and user votes if at least one vote succeeded
    if (results.some((r) => Boolean(r.txid))) {
      yield put(fetchProposalDetailRequest(proposalId));
    }
  } catch (e) {
    const message = remapNodeError(getErrorMessage(e));
    yield put(submitVoteFailure(message));
    log.error(message);
  }
}

function* governanceSaga() {
  yield takeLatest(fetchProposalsRequest.type, fetchProposals);
  yield takeLatest(fetchProposalDetailRequest.type, fetchProposalDetail);
  yield takeLatest(submitVoteRequest.type, submitVote);
}

export default governanceSaga;
