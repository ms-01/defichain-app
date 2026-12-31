import {
  CollateralTokenItem,
  LoanSchemeItem,
  LoanTokenItem,
  PendingVaultAction,
  VaultItem,
  VaultScopeFilter,
  VaultStateFilter,
} from './interfaces';

export interface VaultsState {
  vaults: VaultItem[];
  loanSchemes: LoanSchemeItem[];
  collateralTokens: CollateralTokenItem[];
  loanTokens: LoanTokenItem[];
  walletAddresses: string[];
  tokenBalances: Record<string, string>;
  currentBlockHeight: number;
  pendingActions: Record<string, PendingVaultAction[]>;
  networkVaultCount: number;
  networkCollateralValue: number;
  networkLoanValue: number;
  hasMoreNetworkVaults: boolean;
  isLoadingVaults: boolean;
  isVaultsLoaded: boolean;
  vaultsLoadError: string;
  scopeFilter: VaultScopeFilter;
  stateFilter: VaultStateFilter;
  searchQuery: string;
  isSubmittingAction: boolean;
  actionTxId: string;
  actionError: string;
}
