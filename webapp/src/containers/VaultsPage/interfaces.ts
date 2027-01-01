export type VaultStateType =
  | 'active'
  | 'mayLiquidate'
  | 'inLiquidation'
  | 'frozen'
  | 'unknown';

export type VaultScopeFilter = 'mine' | 'all';

export type VaultStateFilter =
  | 'all'
  | 'active'
  | 'mayLiquidate'
  | 'inLiquidation'
  | 'frozen';

export type VaultActionKind =
  | 'deposit'
  | 'withdraw'
  | 'takeLoan'
  | 'paybackLoan'
  | 'updateScheme'
  | 'closeVault';

export interface VaultTokenAmount {
  amount: string;
  symbol: string;
  raw: string;
}

export interface VaultItem {
  vaultId: string;
  loanSchemeId: string;
  ownerAddress: string;
  state: VaultStateType;
  collateralAmounts: VaultTokenAmount[];
  loanAmounts: VaultTokenAmount[];
  interestAmounts: VaultTokenAmount[];
  collateralValue: number;
  loanValue: number;
  interestValue: number;
  informativeRatio: number;
  collateralRatio: number;
  nextCollateralRatio?: number;
  liquidationHeight?: number;
  batchCount?: number;
  liquidationPenalty?: number;
  isMine: boolean;
}

export interface LoanSchemeItem {
  id: string;
  mincolratio: number;
  interestrate: number;
  isDefault: boolean;
}

export interface CollateralTokenItem {
  token: string;
  tokenId: string;
  factor: number;
  fixedIntervalPriceId: string;
}

export interface LoanTokenItem {
  symbol: string;
  tokenId: string;
  name: string;
  fixedIntervalPriceId: string;
  interest: number;
  mintable: boolean;
}

export interface VaultsBootstrapData {
  vaults: VaultItem[];
  loanSchemes: LoanSchemeItem[];
  collateralTokens: CollateralTokenItem[];
  loanTokens: LoanTokenItem[];
  walletAddresses: string[];
  tokenBalances: Record<string, string>;
  currentBlockHeight?: number;
  activeMempoolTxIds?: string[];
  networkVaultCount?: number;
  networkCollateralValue?: number;
  networkLoanValue?: number;
  hasMoreNetworkVaults?: boolean;
}

export interface PendingVaultAction {
  vaultId: string;
  kind: VaultActionKind;
  symbol?: string;
  amount?: string;
  loanSchemeId?: string;
  txId: string;
  blockHeight: number;
  createdAt: number;
}

export interface CreateVaultPayload {
  ownerAddress?: string;
  loanSchemeId: string;
}

export interface VaultActionPayload {
  kind: VaultActionKind;
  vaultId: string;
  symbol?: string;
  amount?: string;
  address?: string;
  loanSchemeId?: string;
}
