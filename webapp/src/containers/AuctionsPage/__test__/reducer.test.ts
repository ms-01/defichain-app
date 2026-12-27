import { describe, expect, it } from 'vitest';
import auctionsReducer, {
  clearAuctionBidFeedback,
  fetchAuctionsFailure,
  fetchAuctionsRequest,
  fetchAuctionsSuccess,
  initialState,
  placeAuctionBidFailure,
  placeAuctionBidRequest,
  placeAuctionBidSuccess,
  setAuctionsActiveTab,
  setAuctionsLoanTokenFilter,
  setAuctionsSearchQuery,
} from '../reducer';
import { parseAuctionItem } from '../service';

describe('AuctionsPage reducer', () => {
  it('handles auctions fetch lifecycle', () => {
    const loading = auctionsReducer(initialState, fetchAuctionsRequest());
    expect(loading.isLoadingAuctions).toBe(true);

    const auction = parseAuctionItem({
      vaultId: 'a'.repeat(64),
      liquidationHeight: 2000,
      liquidationPenalty: 5,
      batches: [{ index: 0, collaterals: ['10@DFI'], loan: '50@DUSD' }],
    });

    const loaded = auctionsReducer(
      loading,
      fetchAuctionsSuccess({
        auctions: [auction],
        history: [],
        historyUnavailableReason: '',
        currentBlockHeight: 1900,
        tokenBalances: { DUSD: '200.00000000' },
      })
    );
    expect(loaded.isLoadingAuctions).toBe(false);
    expect(loaded.isAuctionsLoaded).toBe(true);
    expect(loaded.auctions).toHaveLength(1);
    expect(loaded.currentBlockHeight).toBe(1900);

    const failed = auctionsReducer(loading, fetchAuctionsFailure('Timeout'));
    expect(failed.isLoadingAuctions).toBe(false);
    expect(failed.auctionsLoadError).toBe('Timeout');
  });

  it('updates tab, token filter, search query, and bid feedback', () => {
    let state = auctionsReducer(initialState, setAuctionsActiveTab('history'));
    state = auctionsReducer(state, setAuctionsLoanTokenFilter('DUSD'));
    state = auctionsReducer(state, setAuctionsSearchQuery('abc'));
    expect(state.activeTab).toBe('history');
    expect(state.loanTokenFilter).toBe('DUSD');
    expect(state.searchQuery).toBe('abc');

    state = auctionsReducer(
      state,
      placeAuctionBidRequest({
        vaultId: 'v1',
        batchIndex: 0,
        amount: '105',
        symbol: 'DUSD',
      })
    );
    expect(state.isSubmittingBid).toBe(true);

    state = auctionsReducer(state, placeAuctionBidSuccess('txBid123'));
    expect(state.isSubmittingBid).toBe(false);
    expect(state.bidTxId).toBe('txBid123');

    state = auctionsReducer(state, placeAuctionBidFailure('Bid too low'));
    expect(state.bidError).toBe('Bid too low');

    state = auctionsReducer(state, clearAuctionBidFeedback());
    expect(state.bidTxId).toBe('');
    expect(state.bidError).toBe('');
  });
});
