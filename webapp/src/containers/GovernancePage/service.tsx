import RpcClient from '../../utils/rpc-client';
import { getErrorMessage, remapNodeError } from '../../utils/utility';
import { MasterNodeObject } from '../MasternodesPage/masterNodeInterface';
import {
  EligibleVotingMasternode,
  GovProposal,
  GovProposalType,
  GovProposalVote,
  ProposalFilterStatus,
  ProposalFilterType,
  VoteDecision,
  VotePayload,
  VoteResultItem,
} from './interfaces';

export const GOV_PROPOSALS_PAGE_SIZE = 100;
export const GOV_PROPOSALS_MAX_PAGES = 10;
export const GOV_VOTES_PAGE_LIMIT = 100;
export const GOV_ENRICH_CONCURRENCY = 4;

const VALID_VOTE_DECISIONS: ReadonlySet<VoteDecision> = new Set([
  'yes',
  'no',
  'neutral',
]);

export const mapProposalDisplayType = (rawType: string): GovProposalType => {
  if (rawType === 'CommunityFundProposal' || rawType === 'cfp') {
    return 'CFP';
  }
  return 'DFIP';
};

export const isSafeHttpUrl = (value: string): boolean => {
  if (!value || typeof value !== 'string') {
    return false;
  }
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

export const parseGovProposal = (raw: any): GovProposal => {
  const rawType = String(raw?.type ?? '');
  const displayType = mapProposalDisplayType(rawType);
  const options: string[] = Array.isArray(raw?.options)
    ? raw.options.map((opt: any) => String(opt))
    : [];
  const hasTallies =
    raw?.votesPresent !== undefined || raw?.votesPossible !== undefined;

  return {
    proposalId: String(raw?.proposalId ?? ''),
    creationHeight: Number(raw?.creationHeight ?? 0),
    title: String(raw?.title ?? ''),
    context: String(raw?.context ?? ''),
    contextHash: String(raw?.contextHash ?? ''),
    status: String(raw?.status ?? 'Unknown'),
    rawType,
    displayType,
    amount:
      displayType === 'CFP' && raw?.amount !== undefined
        ? Number(raw.amount)
        : undefined,
    payoutAddress:
      displayType === 'CFP' && raw?.payoutAddress
        ? String(raw.payoutAddress)
        : undefined,
    currentCycle: Number(raw?.currentCycle ?? 0),
    totalCycles: Number(raw?.totalCycles ?? 0),
    cycleEndHeight: Number(raw?.cycleEndHeight ?? 0),
    proposalEndHeight: Number(raw?.proposalEndHeight ?? 0),
    votingPeriod: Number(raw?.votingPeriod ?? 0),
    quorum: String(raw?.quorum ?? ''),
    approvalThreshold: String(raw?.approvalThreshold ?? ''),
    fee: raw?.fee !== undefined ? Number(raw.fee) : undefined,
    options,
    isEmergency: options.some((opt) => opt.toLowerCase() === 'emergency'),
    votesPossible:
      raw?.votesPossible !== undefined ? Number(raw.votesPossible) : undefined,
    votesPresent:
      raw?.votesPresent !== undefined ? Number(raw.votesPresent) : undefined,
    votesPresentPct:
      raw?.votesPresentPct !== undefined
        ? String(raw.votesPresentPct)
        : undefined,
    votesYes: raw?.votesYes !== undefined ? Number(raw.votesYes) : undefined,
    votesYesPct:
      raw?.votesYesPct !== undefined ? String(raw.votesYesPct) : undefined,
    votesNo: raw?.votesNo !== undefined ? Number(raw.votesNo) : undefined,
    votesNeutral:
      raw?.votesNeutral !== undefined ? Number(raw.votesNeutral) : undefined,
    votesInvalid:
      raw?.votesInvalid !== undefined ? Number(raw.votesInvalid) : undefined,
    feeRedistributionPerVote:
      raw?.feeRedistributionPerVote !== undefined
        ? Number(raw.feeRedistributionPerVote)
        : undefined,
    feeRedistributionTotal:
      raw?.feeRedistributionTotal !== undefined
        ? Number(raw.feeRedistributionTotal)
        : undefined,
    talliesLoaded: hasTallies,
    myVotes: [],
  };
};

export const parseGovProposals = (rawList: any[]): GovProposal[] => {
  if (!Array.isArray(rawList)) {
    return [];
  }
  return rawList
    .filter((item) => item && item.proposalId)
    .map((item) => parseGovProposal(item));
};

export const mergeProposalTallies = (
  base: GovProposal,
  detail: any,
  error?: string
): GovProposal => {
  if (error) {
    return {
      ...base,
      talliesLoaded: true,
      talliesError: error,
    };
  }
  if (!detail || typeof detail !== 'object') {
    return {
      ...base,
      talliesLoaded: true,
    };
  }
  return {
    ...base,
    votesPossible:
      detail.votesPossible !== undefined
        ? Number(detail.votesPossible)
        : base.votesPossible,
    votesPresent:
      detail.votesPresent !== undefined
        ? Number(detail.votesPresent)
        : base.votesPresent,
    votesPresentPct:
      detail.votesPresentPct !== undefined
        ? String(detail.votesPresentPct)
        : base.votesPresentPct,
    votesYes:
      detail.votesYes !== undefined ? Number(detail.votesYes) : base.votesYes,
    votesYesPct:
      detail.votesYesPct !== undefined
        ? String(detail.votesYesPct)
        : base.votesYesPct,
    votesNo:
      detail.votesNo !== undefined ? Number(detail.votesNo) : base.votesNo,
    votesNeutral:
      detail.votesNeutral !== undefined
        ? Number(detail.votesNeutral)
        : base.votesNeutral,
    votesInvalid:
      detail.votesInvalid !== undefined
        ? Number(detail.votesInvalid)
        : base.votesInvalid,
    feeRedistributionPerVote:
      detail.feeRedistributionPerVote !== undefined
        ? Number(detail.feeRedistributionPerVote)
        : base.feeRedistributionPerVote,
    feeRedistributionTotal:
      detail.feeRedistributionTotal !== undefined
        ? Number(detail.feeRedistributionTotal)
        : base.feeRedistributionTotal,
    talliesLoaded: true,
    talliesError: undefined,
  };
};

export const filterGovProposals = (
  proposals: GovProposal[],
  statusFilter: ProposalFilterStatus,
  typeFilter: ProposalFilterType
): GovProposal[] => {
  return proposals
    .filter((proposal) => {
      const matchesStatus =
        statusFilter === 'all' ||
        proposal.status.toLowerCase() === statusFilter.toLowerCase();
      const matchesType =
        typeFilter === 'all' || proposal.displayType === typeFilter;
      return matchesStatus && matchesType;
    })
    .sort((a, b) => {
      const heightDiff = (b.cycleEndHeight || 0) - (a.cycleEndHeight || 0);
      if (heightDiff !== 0) {
        return heightDiff;
      }
      return a.proposalId.localeCompare(b.proposalId);
    });
};

export const getEligibleVotingMasternodes = (
  masternodes: MasterNodeObject[]
): EligibleVotingMasternode[] => {
  if (!Array.isArray(masternodes)) {
    return [];
  }
  return masternodes
    .filter((mn) => mn && mn.ownerIsMine && mn.state === 'ENABLED')
    .map((mn) => ({
      hash: mn.hash,
      ownerAuthAddress: mn.ownerAuthAddress,
      operatorAuthAddress: mn.operatorAuthAddress,
      state: mn.state,
      mintedBlocks: Number(mn.mintedBlocks ?? 0),
      hasMintedBlocks: Number(mn.mintedBlocks ?? 0) > 0,
    }));
};

export const buildVotePayload = (
  proposalId: string,
  masternodeId: string,
  decision: string
): VotePayload => {
  const cleanProposalId = (proposalId || '').trim();
  const cleanMasternodeId = (masternodeId || '').trim();
  const normalizedDecision = (decision || '').trim().toLowerCase() as VoteDecision;

  if (!cleanProposalId) {
    throw new Error('Proposal ID is required');
  }
  if (!cleanMasternodeId) {
    throw new Error('Masternode ID is required');
  }
  if (!VALID_VOTE_DECISIONS.has(normalizedDecision)) {
    throw new Error(`Invalid vote decision: ${decision}`);
  }

  return {
    proposalId: cleanProposalId,
    masternodeId: cleanMasternodeId,
    decision: normalizedDecision,
  };
};

export const parseProposalVotes = (rawVotes: any[]): GovProposalVote[] => {
  if (!Array.isArray(rawVotes)) {
    return [];
  }
  return rawVotes
    .filter((v) => v && v.proposalId && v.masternodeId)
    .map((v) => ({
      proposalId: String(v.proposalId),
      masternodeId: String(v.masternodeId),
      cycle: Number(v.cycle ?? 0),
      vote: String(v.vote ?? '').toUpperCase(),
      valid: Boolean(v.valid),
    }));
};

export const runWithConcurrency = async <T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> => {
  const results: R[] = new Array(items.length);
  let nextIndex = 0;
  const limit = Math.max(1, Math.min(concurrency, items.length));

  const runners = Array.from({ length: limit }, async () => {
    while (nextIndex < items.length) {
      const idx = nextIndex++;
      results[idx] = await worker(items[idx]);
    }
  });

  await Promise.all(runners);
  return results;
};

export const fetchAllGovProposals = async (
  rpcClient: Pick<RpcClient, 'listGovProposals'> = new RpcClient(),
  pageSize: number = GOV_PROPOSALS_PAGE_SIZE,
  maxPages: number = GOV_PROPOSALS_MAX_PAGES
): Promise<GovProposal[]> => {
  const seen = new Set<string>();
  const collected: any[] = [];
  let cursor: string | undefined;

  for (let pageIndex = 0; pageIndex < maxPages; pageIndex++) {
    const pagination = cursor
      ? { start: cursor, including_start: false, limit: pageSize }
      : { limit: pageSize };
    const page = await rpcClient.listGovProposals('all', 'all', 0, pagination);
    if (!Array.isArray(page) || page.length === 0) {
      break;
    }

    let added = 0;
    for (const item of page) {
      const id = String(item?.proposalId ?? '');
      if (id && !seen.has(id)) {
        seen.add(id);
        collected.push(item);
        added++;
      }
    }

    if (page.length < pageSize || added === 0) {
      break;
    }
    const lastId = String(page[page.length - 1]?.proposalId ?? '');
    if (!lastId) {
      break;
    }
    cursor = lastId;
  }

  return parseGovProposals(collected);
};

export const fetchMyProposalVotes = async (
  proposalId: string,
  rpcClient: Pick<RpcClient, 'listGovProposalVotes'> = new RpcClient()
): Promise<GovProposalVote[]> => {
  const rawVotes = await rpcClient.listGovProposalVotes(proposalId, 'mine', 0, {
    limit: GOV_VOTES_PAGE_LIMIT,
  });
  return parseProposalVotes(rawVotes);
};

export const enrichProposalsWithDetails = async (
  proposals: GovProposal[],
  rpcClient: Pick<
    RpcClient,
    'getGovProposal' | 'listGovProposalVotes'
  > = new RpcClient(),
  options: { onlyVoting?: boolean; concurrency?: number } = {}
): Promise<GovProposal[]> => {
  const { onlyVoting = true, concurrency = GOV_ENRICH_CONCURRENCY } = options;
  const targets = proposals.filter((p) => !onlyVoting || p.status === 'Voting');
  if (targets.length === 0) {
    return proposals;
  }

  const enrichedMap = new Map<string, GovProposal>();
  await runWithConcurrency(targets, concurrency, async (proposal) => {
    let updated = proposal;
    try {
      const detail = await rpcClient.getGovProposal(proposal.proposalId);
      updated = mergeProposalTallies(updated, detail);
    } catch (e) {
      updated = mergeProposalTallies(
        updated,
        undefined,
        remapNodeError(getErrorMessage(e))
      );
    }
    try {
      const myVotes = await fetchMyProposalVotes(
        proposal.proposalId,
        rpcClient
      );
      updated = { ...updated, myVotes };
    } catch {
      // Leave myVotes as-is if vote lookup fails
    }
    enrichedMap.set(proposal.proposalId, updated);
  });

  return proposals.map((p) => enrichedMap.get(p.proposalId) ?? p);
};

export const submitVotesSequentially = async (
  proposalId: string,
  masternodeIds: string[],
  decision: VoteDecision,
  rpcClient: Pick<RpcClient, 'voteGov'> = new RpcClient()
): Promise<VoteResultItem[]> => {
  const results: VoteResultItem[] = [];
  for (const mnId of masternodeIds) {
    try {
      const payload = buildVotePayload(proposalId, mnId, decision);
      const txid = await rpcClient.voteGov(
        payload.proposalId,
        payload.masternodeId,
        payload.decision
      );
      results.push({
        masternodeId: payload.masternodeId,
        decision: payload.decision,
        txid,
      });
    } catch (e) {
      results.push({
        masternodeId: mnId,
        decision,
        error: remapNodeError(getErrorMessage(e)),
      });
    }
  }
  return results;
};

export const handleFetchGovernanceProposals = async (
  rpcClient: RpcClient = new RpcClient()
): Promise<GovProposal[]> => {
  const proposals = await fetchAllGovProposals(rpcClient);
  return enrichProposalsWithDetails(proposals, rpcClient, {
    onlyVoting: true,
    concurrency: GOV_ENRICH_CONCURRENCY,
  });
};

export const handleFetchProposalDetail = async (
  proposalId: string,
  baseProposal: GovProposal,
  rpcClient: RpcClient = new RpcClient()
): Promise<GovProposal> => {
  const [enriched] = await enrichProposalsWithDetails([baseProposal], rpcClient, {
    onlyVoting: false,
    concurrency: 1,
  });
  return enriched;
};
