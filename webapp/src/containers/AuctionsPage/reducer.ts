import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import {
  AuctionTabType,
  AuctionsBootstrapData,
  PlaceAuctionBidPayload,
} from './interfaces';
import { AuctionsState } from './types';

export const initialState: AuctionsState = {
  auctions: [],
  history: [],
  historyUnavailableReason: '',
  currentBlockHeight: 0,
  tokenBalances: {},
  activeTab: 'active',
  searchQuery: '',
  loanTokenFilter: 'ALL',
  isLoadingAuctions: false,
  isAuctionsLoaded: false,
  auctionsLoadError: '',
  isSubmittingBid: false,
  bidTxId: '',
  bidError: '',
};

const auctionsSlice = createSlice({
  name: 'auctions',
  initialState,
  reducers: {
    fetchAuctionsRequest(state) {
      state.isLoadingAuctions = true;
      state.auctionsLoadError = '';
    },
    fetchAuctionsSuccess(state, action: PayloadAction<AuctionsBootstrapData>) {
      state.auctions = action.payload.auctions;
      state.history = action.payload.history;
      state.historyUnavailableReason = action.payload.historyUnavailableReason;
      state.currentBlockHeight = action.payload.currentBlockHeight;
      state.tokenBalances = action.payload.tokenBalances;
      state.isLoadingAuctions = false;
      state.isAuctionsLoaded = true;
      state.auctionsLoadError = '';
    },
    fetchAuctionsFailure(state, action: PayloadAction<string>) {
      state.isLoadingAuctions = false;
      state.isAuctionsLoaded = true;
      state.auctionsLoadError = action.payload;
    },
    setAuctionsActiveTab(state, action: PayloadAction<AuctionTabType>) {
      state.activeTab = action.payload;
    },
    setAuctionsSearchQuery(state, action: PayloadAction<string>) {
      state.searchQuery = action.payload;
    },
    setAuctionsLoanTokenFilter(state, action: PayloadAction<string>) {
      state.loanTokenFilter = action.payload;
    },
    placeAuctionBidRequest(
      state,
      _action: PayloadAction<PlaceAuctionBidPayload>
    ) {
      state.isSubmittingBid = true;
      state.bidTxId = '';
      state.bidError = '';
    },
    placeAuctionBidSuccess(state, action: PayloadAction<string>) {
      state.isSubmittingBid = false;
      state.bidTxId = action.payload;
      state.bidError = '';
    },
    placeAuctionBidFailure(state, action: PayloadAction<string>) {
      state.isSubmittingBid = false;
      state.bidError = action.payload;
    },
    clearAuctionBidFeedback(state) {
      state.bidTxId = '';
      state.bidError = '';
    },
  },
});

const { actions, reducer } = auctionsSlice;

export const {
  fetchAuctionsRequest,
  fetchAuctionsSuccess,
  fetchAuctionsFailure,
  setAuctionsActiveTab,
  setAuctionsSearchQuery,
  setAuctionsLoanTokenFilter,
  placeAuctionBidRequest,
  placeAuctionBidSuccess,
  placeAuctionBidFailure,
  clearAuctionBidFeedback,
} = actions;

export default reducer;
