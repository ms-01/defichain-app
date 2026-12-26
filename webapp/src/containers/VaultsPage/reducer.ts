import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import {
  CreateVaultPayload,
  VaultActionPayload,
  VaultScopeFilter,
  VaultStateFilter,
  VaultsBootstrapData,
} from './interfaces';
import { VaultsState } from './types';

export const initialState: VaultsState = {
  vaults: [],
  loanSchemes: [],
  collateralTokens: [],
  loanTokens: [],
  walletAddresses: [],
  tokenBalances: {},
  networkVaultCount: 0,
  networkCollateralValue: 0,
  networkLoanValue: 0,
  hasMoreNetworkVaults: false,
  isLoadingVaults: false,
  isVaultsLoaded: false,
  vaultsLoadError: '',
  scopeFilter: 'mine',
  stateFilter: 'all',
  searchQuery: '',
  isSubmittingAction: false,
  actionTxId: '',
  actionError: '',
};

const vaultsSlice = createSlice({
  name: 'vaults',
  initialState,
  reducers: {
    fetchVaultsRequest(state) {
      state.isLoadingVaults = true;
      state.vaultsLoadError = '';
    },
    fetchVaultsSuccess(state, action: PayloadAction<VaultsBootstrapData>) {
      state.vaults = action.payload.vaults;
      state.loanSchemes = action.payload.loanSchemes;
      state.collateralTokens = action.payload.collateralTokens;
      state.loanTokens = action.payload.loanTokens;
      state.walletAddresses = action.payload.walletAddresses;
      state.tokenBalances = action.payload.tokenBalances;
      state.networkVaultCount =
        action.payload.networkVaultCount ?? action.payload.vaults.length;
      state.networkCollateralValue =
        action.payload.networkCollateralValue ?? 0;
      state.networkLoanValue = action.payload.networkLoanValue ?? 0;
      state.hasMoreNetworkVaults = Boolean(
        action.payload.hasMoreNetworkVaults
      );
      state.isLoadingVaults = false;
      state.isVaultsLoaded = true;
      state.vaultsLoadError = '';
    },
    fetchVaultsFailure(state, action: PayloadAction<string>) {
      state.isLoadingVaults = false;
      state.isVaultsLoaded = true;
      state.vaultsLoadError = action.payload;
    },
    setVaultScopeFilter(state, action: PayloadAction<VaultScopeFilter>) {
      state.scopeFilter = action.payload;
    },
    setVaultStateFilter(state, action: PayloadAction<VaultStateFilter>) {
      state.stateFilter = action.payload;
    },
    setVaultSearchQuery(state, action: PayloadAction<string>) {
      state.searchQuery = action.payload;
    },
    createVaultRequest(state, _action: PayloadAction<CreateVaultPayload>) {
      state.isSubmittingAction = true;
      state.actionTxId = '';
      state.actionError = '';
    },
    executeVaultActionRequest(
      state,
      _action: PayloadAction<VaultActionPayload>
    ) {
      state.isSubmittingAction = true;
      state.actionTxId = '';
      state.actionError = '';
    },
    vaultActionSuccess(state, action: PayloadAction<string>) {
      state.isSubmittingAction = false;
      state.actionTxId = action.payload;
      state.actionError = '';
    },
    vaultActionFailure(state, action: PayloadAction<string>) {
      state.isSubmittingAction = false;
      state.actionError = action.payload;
    },
    clearVaultActionFeedback(state) {
      state.actionTxId = '';
      state.actionError = '';
    },
  },
});

const { actions, reducer } = vaultsSlice;

export const {
  fetchVaultsRequest,
  fetchVaultsSuccess,
  fetchVaultsFailure,
  setVaultScopeFilter,
  setVaultStateFilter,
  setVaultSearchQuery,
  createVaultRequest,
  executeVaultActionRequest,
  vaultActionSuccess,
  vaultActionFailure,
  clearVaultActionFeedback,
} = actions;

export default reducer;
