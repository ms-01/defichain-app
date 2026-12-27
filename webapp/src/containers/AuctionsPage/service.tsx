import BigNumber from 'bignumber.js';
import RpcClient from '../../utils/rpc-client';
import { DFI_SYMBOL } from '../../constants';
import {
  parseAmountList,
  parseAmountSymbol,
  formatDecimalAmount,
} from '../VaultsPage/service';
import {
  AuctionBatchItem,
  AuctionHistoryItem,
  AuctionItem,
  AuctionsBootstrapData,
  PlaceAuctionBidPayload,
} from './interfaces';

export const AUCTIONS_PAGE_SIZE = 100;
export const AUCTIONS_MAX_PAGES = 10;
export const SATOSHI_STEP = new BigNumber('0.00000001');

/**
 * Computes the exact consensus-valid minimum next bid for a liquidation batch:
 * - First bid: loanAmount * (1 + liquidationPenalty / 100), rounded UP to 8 decimals,
 *   strictly greater than loanAmount when liquidationPenalty > 0.
 * - Override bid: highestBid * 1.01, rounded UP to 8 decimals, strictly greater than highestBid.
 */
export const calculateMinNextBid = (
  loanAmountStr: string,
  liquidationPenaltyPct: number,
  highestBidAmountStr?: string
): string => {
  if (highestBidAmountStr) {
    const current = new BigNumber(highestBidAmountStr);
    if (!current.isFinite() || current.lte(0)) {
      return '0.00000001';
    }
    let next = current.times('1.01').decimalPlaces(8, BigNumber.ROUND_CEIL);
    if (next.lte(current)) {
      next = current.plus(SATOSHI_STEP);
    }
    return next.toFixed(8);
  }

  const loan = new BigNumber(loanAmountStr);
  if (!loan.isFinite() || loan.lte(0)) {
    return '0.00000001';
  }
  const penaltyPct = new BigNumber(
    Number.isFinite(liquidationPenaltyPct) && liquidationPenaltyPct > 0
      ? liquidationPenaltyPct
      : 0
  );
  const multiplier = new BigNumber(1).plus(penaltyPct.div(100));
  let firstBid = loan.times(multiplier).decimalPlaces(8, BigNumber.ROUND_CEIL);
  if (penaltyPct.gt(0) && firstBid.lte(loan)) {
    firstBid = loan.plus(SATOSHI_STEP);
  }
  return firstBid.toFixed(8);
};

export const parseAuctionBatch = (
  raw: any,
  liquidationPenaltyPct: number,
  ownedAddresses?: ReadonlySet<string>
): AuctionBatchItem => {
  const loan = parseAmountSymbol(String(raw?.loan ?? ''));
  const collaterals = parseAmountList(raw?.collaterals);
  const rawBid = raw?.highestBid;
  const highestBid =
    rawBid && rawBid.amount
      ? {
          owner: String(rawBid.owner ?? ''),
          amount: parseAmountSymbol(String(rawBid.amount)),
          isMine: ownedAddresses
            ? ownedAddresses.has(String(rawBid.owner ?? ''))
            : false,
        }
      : undefined;

  const minNextBid = calculateMinNextBid(
    loan.amount,
    liquidationPenaltyPct,
    highestBid?.amount.amount
  );

  return {
    index: Number(raw?.index ?? 0),
    collaterals,
    loan,
    highestBid,
    minNextBid,
    minNextBidSymbol: loan.symbol,
  };
};

export const parseAuctionItem = (
  raw: any,
  ownedAddresses?: ReadonlySet<string>
): AuctionItem => {
  const liquidationPenalty = Number(raw?.liquidationPenalty ?? 5);
  const ownerAddress = String(raw?.ownerAddress ?? '');
  const rawBatches = Array.isArray(raw?.batches) ? raw.batches : [];
  const batches = rawBatches.map((b: any) =>
    parseAuctionBatch(b, liquidationPenalty, ownedAddresses)
  );

  return {
    vaultId: String(raw?.vaultId ?? ''),
    loanSchemeId: String(raw?.loanSchemeId ?? ''),
    ownerAddress,
    state: String(raw?.state ?? 'inLiquidation'),
    liquidationHeight: Number(raw?.liquidationHeight ?? 0),
    batchCount: Number(raw?.batchCount ?? batches.length),
    liquidationPenalty,
    batches,
    isOwnVault: ownedAddresses ? ownedAddresses.has(ownerAddress) : false,
  };
};

export const parseAuctionHistoryItem = (raw: any): AuctionHistoryItem => ({
  winner: String(raw?.winner ?? ''),
  blockHeight: Number(raw?.blockHeight ?? 0),
  blockHash: raw?.blockHash ? String(raw.blockHash) : undefined,
  blockTime:
    raw?.blockTime !== undefined ? Number(raw.blockTime) : undefined,
  vaultId: String(raw?.vaultId ?? ''),
  batchIndex: Number(raw?.batchIndex ?? 0),
  auctionBid: parseAmountSymbol(String(raw?.auctionBid ?? '')),
  auctionWon: parseAmountList(raw?.auctionWon),
});

export const formatRemainingBlocks = (
  liquidationHeight: number,
  currentHeight: number
): { blocksLeft: number; approxLabel: string } => {
  const blocksLeft = Math.max(0, liquidationHeight - currentHeight);
  const totalMinutes = Math.round((blocksLeft * 30) / 60);
  if (totalMinutes < 60) {
    return { blocksLeft, approxLabel: `~${totalMinutes}m` };
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return {
    blocksLeft,
    approxLabel: mins > 0 ? `~${hours}h ${mins}m` : `~${hours}h`,
  };
};

export const filterAuctions = (
  auctions: AuctionItem[],
  loanTokenFilter: string,
  searchQuery: string
): AuctionItem[] => {
  const q = searchQuery.trim().toLowerCase();
  const tokenFilter = loanTokenFilter.trim().toUpperCase();

  return auctions
    .filter((a) => {
      if (tokenFilter && tokenFilter !== 'ALL') {
        const hasToken = a.batches.some(
          (b) => b.loan.symbol.toUpperCase() === tokenFilter
        );
        if (!hasToken) return false;
      }
      if (q) {
        const hay = [
          a.vaultId,
          a.ownerAddress,
          a.loanSchemeId,
          ...a.batches.map((b) => b.loan.symbol),
          ...a.batches.flatMap((b) => b.collaterals.map((c) => c.symbol)),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => a.liquidationHeight - b.liquidationHeight);
};

export const handleFetchAuctionsData = async (
  rpcClient: RpcClient = new RpcClient()
): Promise<AuctionsBootstrapData> => {
  const ownedAddresses = new Set<string>();
    const tokenBalances: Record<string, string> = {};

    const [blockCount, receivedList, rawTokenBalances] = await Promise.all([
      rpcClient.getLatestSyncedBlock().catch(() => 0),
      rpcClient.getListreceivedAddress(0, true).catch(() => []),
      rpcClient.getTokenBalancesBySymbol().catch(() => []),
    ]);

    if (Array.isArray(receivedList)) {
      for (const item of receivedList) {
        if (item?.address) {
          ownedAddresses.add(String(item.address));
        }
      }
    }

    if (Array.isArray(rawTokenBalances)) {
      for (const item of rawTokenBalances) {
        const parsed = parseAmountSymbol(String(item));
        if (parsed.symbol) {
          const sym = parsed.symbol === DFI_SYMBOL ? 'DFI' : parsed.symbol;
          tokenBalances[sym] = parsed.amount;
        }
      }
    }

    const rawAuctions: any[] = [];
    let startCursor: { vaultId: string; height: number } | undefined;
    for (let page = 0; page < AUCTIONS_MAX_PAGES; page++) {
      const pagination = startCursor
        ? {
            start: startCursor,
            including_start: false,
            limit: AUCTIONS_PAGE_SIZE,
          }
        : { limit: AUCTIONS_PAGE_SIZE };
      const batch = await rpcClient.listAuctions(pagination);
      if (!Array.isArray(batch) || batch.length === 0) {
        break;
      }
      rawAuctions.push(...batch);
      if (batch.length < AUCTIONS_PAGE_SIZE) {
        break;
      }
      const last = batch[batch.length - 1];
      if (!last?.vaultId || last?.liquidationHeight === undefined) {
        break;
      }
      const nextCursor = {
        vaultId: String(last.vaultId),
        height: Number(last.liquidationHeight),
      };
      if (
        startCursor &&
        startCursor.vaultId === nextCursor.vaultId &&
        startCursor.height === nextCursor.height
      ) {
        break;
      }
      startCursor = nextCursor;
    }

    let history: AuctionHistoryItem[] = [];
    let historyUnavailableReason = '';
    try {
      const rawHistory = await rpcClient.listAuctionHistory('mine', {
        limit: 50,
      });
      history = (Array.isArray(rawHistory) ? rawHistory : [])
        .filter((h) => h && h.vaultId)
        .map(parseAuctionHistoryItem);
    } catch (err: any) {
      const msg = String(err?.response?.data?.error?.message || err?.message || '');
      if (msg.toLowerCase().includes('acindex')) {
        historyUnavailableReason = msg;
      }
    }

    const auctions = rawAuctions
      .filter((a) => a && a.vaultId)
      .map((a) => parseAuctionItem(a, ownedAddresses))
      .sort((a, b) => a.liquidationHeight - b.liquidationHeight);

    return {
      auctions,
      history,
      historyUnavailableReason,
      currentBlockHeight: Number(blockCount || 0),
      tokenBalances,
    };
  };

export const handlePlaceAuctionBid = async (
  payload: PlaceAuctionBidPayload,
  rpcClient: RpcClient = new RpcClient()
): Promise<string> => {
  const formattedAmount = formatDecimalAmount(payload.amount);
  const symbol = String(payload.symbol || '').trim();
  if (!symbol) {
    throw new Error('Loan token symbol is required');
  }
  const from = (payload.fromAddress || '').trim() || '*';
  return rpcClient.placeAuctionBid(
    payload.vaultId,
    payload.batchIndex,
    from,
    `${formattedAmount}@${symbol}`
  );
};
