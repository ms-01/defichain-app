import { describe, expect, it, vi } from 'vitest';
import {
  buildVotePayload,
  fetchAllGovProposals,
  fetchMyProposalVotes,
  filterGovProposals,
  getEligibleVotingMasternodes,
  isSafeHttpUrl,
  mergeProposalTallies,
  parseGovProposal,
  parseGovProposals,
  submitVotesSequentially,
} from '../service';
import { MasterNodeObject } from '../../MasternodesPage/masterNodeInterface';

const makeMn = (overrides: Partial<MasterNodeObject> = {}): MasterNodeObject => ({
  hash: 'a'.repeat(64),
  ownerAuthAddress: 'dOwner1',
  operatorAuthAddress: 'dOper1',
  creationHeight: 100,
  resignHeight: -1,
  resignTx: '',
  banHeight: -1,
  state: 'ENABLED',
  mintedBlocks: 5,
  isMyMasternode: true,
  isEnabled: true,
  ownerIsMine: true,
  operatorIsMine: false,
  ...overrides,
});

const rawCfp = {
  proposalId: '1'.repeat(64),
  creationHeight: 1000,
  title: 'Community Grant CFP',
  context: 'https://github.com/DeFiCh/dfips/issues/1',
  contextHash: '',
  status: 'Voting',
  type: 'CommunityFundProposal',
  amount: 50000,
  payoutAddress: 'dPayout1',
  currentCycle: 1,
  totalCycles: 2,
  cycleEndHeight: 2000,
  proposalEndHeight: 3000,
  votingPeriod: 1000,
  quorum: '1.00%',
  approvalThreshold: '50.00%',
  fee: 100,
  options: ['emergency'],
};

const rawDfip = {
  proposalId: '2'.repeat(64),
  creationHeight: 900,
  title: 'Protocol Upgrade DFIP',
  context: 'https://github.com/DeFiCh/dfips/issues/2',
  contextHash: '',
  status: 'Completed',
  type: 'VoteOfConfidence',
  currentCycle: 1,
  totalCycles: 1,
  cycleEndHeight: 1900,
  proposalEndHeight: 1900,
  votingPeriod: 1000,
  quorum: '5.00%',
  approvalThreshold: '66.67%',
  fee: 5,
};

describe('GovernancePage service helpers', () => {
  it('parses CFP and DFIP proposals properly including emergency option and omitted tallies', () => {
    const parsed = parseGovProposals([rawCfp, rawDfip]);
    expect(parsed).toHaveLength(2);

    expect(parsed[0].displayType).toBe('CFP');
    expect(parsed[0].amount).toBe(50000);
    expect(parsed[0].payoutAddress).toBe('dPayout1');
    expect(parsed[0].isEmergency).toBe(true);
    expect(parsed[0].talliesLoaded).toBe(false);

    expect(parsed[1].displayType).toBe('DFIP');
    expect(parsed[1].amount).toBeUndefined();
    expect(parsed[1].payoutAddress).toBeUndefined();
    expect(parsed[1].isEmergency).toBe(false);
    expect(parsed[1].status).toBe('Completed');
  });

  it('merges getgovproposal tallies with data and with omitted/nullopt fields', () => {
    const base = parseGovProposal(rawCfp);
    const merged = mergeProposalTallies(base, {
      votesPossible: 100,
      votesPresent: 42,
      votesPresentPct: '42.00%',
      votesYes: 30,
      votesYesPct: '71.43%',
      votesNo: 10,
      votesNeutral: 2,
      votesInvalid: 0,
    });
    expect(merged.talliesLoaded).toBe(true);
    expect(merged.votesPossible).toBe(100);
    expect(merged.votesPresent).toBe(42);
    expect(merged.votesYesPct).toBe('71.43%');
    expect(merged.talliesError).toBeUndefined();

    // When activeMasternodes is empty or votesPresent == 0, RPC omits tally fields
    const mergedEmpty = mergeProposalTallies(base, { proposalId: base.proposalId });
    expect(mergedEmpty.talliesLoaded).toBe(true);
    expect(mergedEmpty.votesPresent).toBeUndefined();
    expect(mergedEmpty.votesYes).toBeUndefined();

    // Error fallback keeps base row intact
    const mergedErr = mergeProposalTallies(base, undefined, 'RPC timeout');
    expect(mergedErr.talliesLoaded).toBe(true);
    expect(mergedErr.talliesError).toBe('RPC timeout');
  });

  it('filters proposals by status and type', () => {
    const proposals = parseGovProposals([
      rawCfp,
      rawDfip,
      { ...rawCfp, proposalId: '3'.repeat(64), status: 'Rejected' },
    ]);

    expect(filterGovProposals(proposals, 'all', 'all')).toHaveLength(3);
    expect(filterGovProposals(proposals, 'Voting', 'all')).toHaveLength(1);
    expect(filterGovProposals(proposals, 'Completed', 'DFIP')).toHaveLength(1);
    expect(filterGovProposals(proposals, 'Rejected', 'CFP')).toHaveLength(1);
    expect(filterGovProposals(proposals, 'Voting', 'DFIP')).toHaveLength(0);
  });

  it('selects eligible owned enabled masternodes regardless of local minting isEnabled flag', () => {
    const eligibleRemote = makeMn({
      hash: '1'.repeat(64),
      ownerIsMine: true,
      state: 'ENABLED',
      isEnabled: false,
      mintedBlocks: 12,
    });
    const eligibleUnminted = makeMn({
      hash: '2'.repeat(64),
      ownerIsMine: true,
      state: 'ENABLED',
      isEnabled: true,
      mintedBlocks: 0,
    });
    const notMine = makeMn({
      hash: '3'.repeat(64),
      ownerIsMine: false,
      state: 'ENABLED',
    });
    const preEnabled = makeMn({
      hash: '4'.repeat(64),
      ownerIsMine: true,
      state: 'PRE_ENABLED',
    });
    const resigned = makeMn({
      hash: '5'.repeat(64),
      ownerIsMine: true,
      state: 'RESIGNED',
    });

    const eligible = getEligibleVotingMasternodes([
      eligibleRemote,
      eligibleUnminted,
      notMine,
      preEnabled,
      resigned,
    ]);

    expect(eligible).toHaveLength(2);
    expect(eligible[0]).toMatchObject({
      hash: '1'.repeat(64),
      hasMintedBlocks: true,
      mintedBlocks: 12,
    });
    expect(eligible[1]).toMatchObject({
      hash: '2'.repeat(64),
      hasMintedBlocks: false,
      mintedBlocks: 0,
    });
  });

  it('validates and builds vote payloads', () => {
    expect(buildVotePayload('abc', 'mn1', 'YES')).toEqual({
      proposalId: 'abc',
      masternodeId: 'mn1',
      decision: 'yes',
    });
    expect(buildVotePayload('abc', 'mn1', 'neutral')).toEqual({
      proposalId: 'abc',
      masternodeId: 'mn1',
      decision: 'neutral',
    });
    expect(() => buildVotePayload('', 'mn1', 'yes')).toThrow();
    expect(() => buildVotePayload('abc', '', 'yes')).toThrow();
    expect(() => buildVotePayload('abc', 'mn1', 'abstain')).toThrow();
  });

  it('validates safe HTTP(S) context URLs', () => {
    expect(isSafeHttpUrl('https://github.com/DeFiCh/dfips/issues/1')).toBe(true);
    expect(isSafeHttpUrl('http://example.com')).toBe(true);
    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeHttpUrl('')).toBe(false);
  });

  it('paginates listgovproposals with hex proposalId cursor and deduplicates', async () => {
    const page1 = [
      { ...rawCfp, proposalId: 'a'.repeat(64) },
      { ...rawDfip, proposalId: 'b'.repeat(64) },
    ];
    const page2 = [
      { ...rawDfip, proposalId: 'b'.repeat(64) }, // duplicate ignored
      { ...rawCfp, proposalId: 'c'.repeat(64) },
    ];
    const listGovProposals = vi
      .fn()
      .mockResolvedValueOnce(page1)
      .mockResolvedValueOnce(page2);

    const results = await fetchAllGovProposals({ listGovProposals }, 2, 5);
    expect(listGovProposals).toHaveBeenNthCalledWith(1, 'all', 'all', 0, {
      limit: 2,
    });
    expect(listGovProposals).toHaveBeenNthCalledWith(2, 'all', 'all', 0, {
      start: 'b'.repeat(64),
      including_start: false,
      limit: 2,
    });
    expect(results.map((r) => r.proposalId)).toEqual([
      'a'.repeat(64),
      'b'.repeat(64),
      'c'.repeat(64),
    ]);
  });

  it('calls listgovproposalvotes positionally with [proposalId, mine, 0, pagination]', async () => {
    const listGovProposalVotes = vi.fn().mockResolvedValue([
      {
        proposalId: rawCfp.proposalId,
        masternodeId: 'a'.repeat(64),
        cycle: 1,
        vote: 'YES',
        valid: true,
      },
    ]);

    const votes = await fetchMyProposalVotes(rawCfp.proposalId, {
      listGovProposalVotes,
    });
    expect(listGovProposalVotes).toHaveBeenCalledWith(
      rawCfp.proposalId,
      'mine',
      0,
      { limit: 100 }
    );
    expect(votes).toHaveLength(1);
    expect(votes[0].vote).toBe('YES');
  });

  it('submits votes sequentially with per-masternode error isolation', async () => {
    const voteGov = vi
      .fn()
      .mockResolvedValueOnce('txid-1')
      .mockRejectedValueOnce(new Error('Insufficient funds'));

    const results = await submitVotesSequentially(
      rawCfp.proposalId,
      ['mn-1', 'mn-2'],
      'yes',
      { voteGov }
    );
    expect(results).toHaveLength(2);
    expect(results[0]).toEqual({
      masternodeId: 'mn-1',
      decision: 'yes',
      txid: 'txid-1',
    });
    expect(results[1].masternodeId).toBe('mn-2');
    expect(results[1].error).toContain('Insufficient funds');
  });
});
