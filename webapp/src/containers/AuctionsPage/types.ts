import {
  AuctionHistoryItem,
  AuctionItem,
  AuctionTabType,
} from './interfaces';

export interface AuctionsState {
  auctions: AuctionItem[];
  history: AuctionHistoryItem[];
  historyUnavailableReason: string;
  currentBlockHeight: number;
  tokenBalances: Record<string, string>;
  activeTab: AuctionTabType;
  searchQuery: string;
  loanTokenFilter: string;
  isLoadingAuctions: boolean;
  isAuctionsLoaded: boolean;
  auctionsLoadError: string;
  isSubmittingBid: boolean;
  bidTxId: string;
  bidError: string;
}
