import { VaultTokenAmount } from '../VaultsPage/interfaces';

export type AuctionTabType = 'active' | 'history';

export interface AuctionHighestBid {
  owner: string;
  amount: VaultTokenAmount;
  isMine: boolean;
}

export interface AuctionBatchItem {
  index: number;
  collaterals: VaultTokenAmount[];
  loan: VaultTokenAmount;
  highestBid?: AuctionHighestBid;
  minNextBid: string;
  minNextBidSymbol: string;
}

export interface AuctionItem {
  vaultId: string;
  loanSchemeId: string;
  ownerAddress: string;
  state: string;
  liquidationHeight: number;
  batchCount: number;
  liquidationPenalty: number;
  batches: AuctionBatchItem[];
  isOwnVault: boolean;
}

export interface AuctionHistoryItem {
  winner: string;
  blockHeight: number;
  blockHash?: string;
  blockTime?: number;
  vaultId: string;
  batchIndex: number;
  auctionBid: VaultTokenAmount;
  auctionWon: VaultTokenAmount[];
}

export interface AuctionsBootstrapData {
  auctions: AuctionItem[];
  history: AuctionHistoryItem[];
  historyUnavailableReason: string;
  currentBlockHeight: number;
  tokenBalances: Record<string, string>;
}

export interface PlaceAuctionBidPayload {
  vaultId: string;
  batchIndex: number;
  amount: string;
  symbol: string;
  fromAddress?: string;
}
