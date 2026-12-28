import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import {
  CreateIcxOrderPayload,
  IcxBootstrapData,
  IcxHtlcItem,
  IcxTabType,
  MakeIcxOfferPayload,
} from './interfaces';
import { DEFAULT_ICX_TOKENS, buildEmptySpvStatus } from './service';
import { IcxState } from './types';

export const initialState: IcxState = {
  icxEnabled: false,
  statusSource: 'unavailable',
  statusError: '',
  orders: [],
  htlcs: [],
  ordersError: '',
  htlcsError: '',
  currentBlockHeight: 0,
  availableTokens: DEFAULT_ICX_TOKENS,
  spv: buildEmptySpvStatus(),
  selectedPair: 'ALL',
  activeTab: 'orders',
  isLoadingIcx: false,
  isIcxLoaded: false,
  icxLoadError: '',
  isSubmittingAction: false,
  actionTxId: '',
  actionError: '',
};

const icxSlice = createSlice({
  name: 'icx',
  initialState,
  reducers: {
    fetchIcxRequest(state) {
      state.isLoadingIcx = true;
      state.icxLoadError = '';
    },
    fetchIcxSuccess(state, action: PayloadAction<IcxBootstrapData>) {
      state.icxEnabled = action.payload.icxEnabled;
      state.statusSource = action.payload.statusSource;
      state.statusError = action.payload.statusError;
      state.orders = action.payload.orders;
      state.htlcs = action.payload.htlcs;
      state.ordersError = action.payload.ordersError;
      state.htlcsError = action.payload.htlcsError;
      state.currentBlockHeight = action.payload.currentBlockHeight;
      state.availableTokens = action.payload.availableTokens;
      state.spv = action.payload.spv;
      state.isLoadingIcx = false;
      state.isIcxLoaded = true;
      state.icxLoadError = '';
    },
    fetchIcxFailure(state, action: PayloadAction<string>) {
      state.isLoadingIcx = false;
      state.isIcxLoaded = true;
      state.icxEnabled = false;
      state.statusSource = 'unavailable';
      state.icxLoadError = action.payload;
    },
    setIcxActiveTab(state, action: PayloadAction<IcxTabType>) {
      state.activeTab = action.payload;
    },
    setIcxSelectedPair(state, action: PayloadAction<string>) {
      state.selectedPair = action.payload;
    },
    createIcxOrderRequest(
      state,
      _action: PayloadAction<CreateIcxOrderPayload>
    ) {
      state.isSubmittingAction = true;
      state.actionTxId = '';
      state.actionError = '';
    },
    makeIcxOfferRequest(state, _action: PayloadAction<MakeIcxOfferPayload>) {
      state.isSubmittingAction = true;
      state.actionTxId = '';
      state.actionError = '';
    },
    closeIcxOrderRequest(state, _action: PayloadAction<string>) {
      state.isSubmittingAction = true;
      state.actionTxId = '';
      state.actionError = '';
    },
    icxActionSuccess(state, action: PayloadAction<string>) {
      state.isSubmittingAction = false;
      state.actionTxId = action.payload;
      state.actionError = '';
    },
    icxActionFailure(state, action: PayloadAction<string>) {
      state.isSubmittingAction = false;
      state.actionError = action.payload;
    },
    clearIcxActionFeedback(state) {
      state.actionTxId = '';
      state.actionError = '';
    },
    fetchIcxHtlcsRequest(state, _action: PayloadAction<string>) {
      state.isLoadingIcx = true;
      state.htlcsError = '';
    },
    fetchIcxHtlcsSuccess(state, action: PayloadAction<IcxHtlcItem[]>) {
      state.htlcs = action.payload;
      state.htlcsError = '';
      state.isLoadingIcx = false;
    },
    fetchIcxHtlcsFailure(state, action: PayloadAction<string>) {
      state.htlcs = [];
      state.htlcsError = action.payload;
      state.isLoadingIcx = false;
    },
  },
});

const { actions, reducer } = icxSlice;

export const {
  fetchIcxRequest,
  fetchIcxSuccess,
  fetchIcxFailure,
  setIcxActiveTab,
  setIcxSelectedPair,
  createIcxOrderRequest,
  makeIcxOfferRequest,
  closeIcxOrderRequest,
  icxActionSuccess,
  icxActionFailure,
  clearIcxActionFeedback,
  fetchIcxHtlcsRequest,
  fetchIcxHtlcsSuccess,
  fetchIcxHtlcsFailure,
} = actions;

export default reducer;
