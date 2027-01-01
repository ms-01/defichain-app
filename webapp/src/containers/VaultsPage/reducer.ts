import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import {
  CreateVaultPayload,
  PendingVaultAction,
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
  currentBlockHeight: 0,
  pendingActions: {},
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

const prunePendingActionsMap = (
  pendingActions: Record<string, PendingVaultAction[]>,
  blockHeight: number,
  activeMempoolTxIds?: ReadonlySet<string>
): Record<string, PendingVaultAction[]> => {
  if (!Number.isFinite(blockHeight) || blockHeight <= 0) {
    return pendingActions;
  }
  const next: Record<string, PendingVaultAction[]> = {};
  for (const [vaultId, actions] of Object.entries(pendingActions)) {
    const remaining = actions.filter(
      (entry) =>
        (activeMempoolTxIds && activeMempoolTxIds.has(entry.txId)) ||
        entry.blockHeight >= blockHeight
    );
    if (remaining.length > 0) {
      next[vaultId] = remaining;
    }
  }
  return next;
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
      if (
        typeof action.payload.currentBlockHeight === 'number' &&
        Number.isFinite(action.payload.currentBlockHeight) &&
        action.payload.currentBlockHeight > 0
      ) {
        if (action.payload.currentBlockHeight > state.currentBlockHeight) {
          state.currentBlockHeight = action.payload.currentBlockHeight;
        }
        const activeMempoolSet = Array.isArray(
          action.payload.activeMempoolTxIds
        )
          ? new Set(action.payload.activeMempoolTxIds)
          : undefined;
        state.pendingActions = prunePendingActionsMap(
          state.pendingActions,
          state.currentBlockHeight,
          activeMempoolSet
        );
      }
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
    recordPendingVaultAction(state, action: PayloadAction<PendingVaultAction>) {
      const entry = action.payload;
      if (!entry.vaultId || !entry.txId) {
        return;
      }
      const existing = state.pendingActions[entry.vaultId] || [];
      if (!existing.some((item) => item.txId === entry.txId)) {
        state.pendingActions[entry.vaultId] = [...existing, entry];
      }
    },
    prunePendingVaultActions(state, action: PayloadAction<number>) {
      const height = action.payload;
      if (typeof height === 'number' && Number.isFinite(height) && height > 0) {
        if (height > state.currentBlockHeight) {
          state.currentBlockHeight = height;
        }
        state.pendingActions = prunePendingActionsMap(
          state.pendingActions,
          state.currentBlockHeight
        );
      }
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
  recordPendingVaultAction,
  prunePendingVaultActions,
  vaultActionFailure,
  clearVaultActionFeedback,
} = actions;

export default reducer;
