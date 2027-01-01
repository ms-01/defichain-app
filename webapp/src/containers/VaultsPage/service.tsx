import BigNumber from 'bignumber.js';
import RpcClient from '../../utils/rpc-client';
import { DFI_SYMBOL } from '../../constants';
import {
  getNetworkType,
  handleUtxoToAccountConversion,
} from '../../utils/utility';
import { readHiddenWalletAddresses } from '../WalletPage/hiddenAddressStore';
import {
  assertSolvableWalletAddress,
  filterSolvableAddresses,
} from '../../utils/walletAddress';
import {
  CollateralTokenItem,
  CreateVaultPayload,
  LoanSchemeItem,
  LoanTokenItem,
  VaultActionPayload,
  VaultItem,
  VaultScopeFilter,
  VaultStateFilter,
  VaultStateType,
  VaultTokenAmount,
  VaultsBootstrapData,
} from './interfaces';

export const VAULTS_PAGE_SIZE = 100;
export const VAULTS_MAX_PAGES = 10;

export const parseAmountSymbol = (raw: string): VaultTokenAmount => {
  const str = String(raw ?? '').trim();
  const atIdx = str.indexOf('@');
  if (atIdx < 0) {
    return { amount: str || '0', symbol: '', raw: str };
  }
  return {
    amount: str.slice(0, atIdx),
    symbol: str.slice(atIdx + 1),
    raw: str,
  };
};

export const parseAmountList = (rawList: any): VaultTokenAmount[] => {
  if (!Array.isArray(rawList)) {
    return [];
  }
  return rawList.filter(Boolean).map((entry) => parseAmountSymbol(String(entry)));
};

export const normalizeVaultState = (rawState: string): VaultStateType => {
  switch (String(rawState ?? '').trim()) {
    case 'active':
      return 'active';
    case 'mayLiquidate':
      return 'mayLiquidate';
    case 'inLiquidation':
      return 'inLiquidation';
    case 'frozen':
      return 'frozen';
    default:
      return 'unknown';
  }
};

export const parseVaultItem = (
  raw: any,
  ownedAddresses?: ReadonlySet<string>
): VaultItem => {
  const ownerAddress = String(raw?.ownerAddress ?? '');
  const state = normalizeVaultState(raw?.state);
  const collateralRatio =
    raw?.collateralRatio !== undefined ? Number(raw.collateralRatio) : -1;
  const nextCollateralRatio =
    raw?.nextCollateralRatio !== undefined
      ? Number(raw.nextCollateralRatio)
      : undefined;

  return {
    vaultId: String(raw?.vaultId ?? ''),
    loanSchemeId: String(raw?.loanSchemeId ?? ''),
    ownerAddress,
    state,
    collateralAmounts: parseAmountList(raw?.collateralAmounts),
    loanAmounts: parseAmountList(raw?.loanAmounts),
    interestAmounts: parseAmountList(raw?.interestAmounts),
    collateralValue: Number(raw?.collateralValue ?? 0),
    loanValue: Number(raw?.loanValue ?? 0),
    interestValue: Number(raw?.interestValue ?? 0),
    informativeRatio: Number(raw?.informativeRatio ?? -1),
    collateralRatio,
    nextCollateralRatio,
    liquidationHeight:
      raw?.liquidationHeight !== undefined
        ? Number(raw.liquidationHeight)
        : undefined,
    batchCount:
      raw?.batchCount !== undefined ? Number(raw.batchCount) : undefined,
    liquidationPenalty:
      raw?.liquidationPenalty !== undefined
        ? Number(raw.liquidationPenalty)
        : undefined,
    isMine: ownedAddresses ? ownedAddresses.has(ownerAddress) : false,
  };
};

export const parseLoanScheme = (raw: any): LoanSchemeItem => ({
  id: String(raw?.id ?? ''),
  mincolratio: Number(raw?.mincolratio ?? 0),
  interestrate: Number(raw?.interestrate ?? 0),
  isDefault: Boolean(raw?.default),
});

export const parseCollateralToken = (raw: any): CollateralTokenItem => ({
  token: String(raw?.token ?? ''),
  tokenId: String(raw?.tokenId ?? ''),
  factor: Number(raw?.factor ?? 0),
  fixedIntervalPriceId: String(raw?.fixedIntervalPriceId ?? ''),
});

export const parseLoanToken = (raw: any): LoanTokenItem => {
  const tokenMap = raw?.token && typeof raw.token === 'object' ? raw.token : {};
  const entries = Object.entries(tokenMap);
  const [tokenId, tokenMeta] =
    entries.length > 0 ? entries[0] : ['', {} as any];
  const meta = (tokenMeta || {}) as Record<string, any>;
  return {
    symbol: String(meta.symbolKey || meta.symbol || ''),
    tokenId: String(tokenId || ''),
    name: String(meta.name || meta.symbol || ''),
    fixedIntervalPriceId: String(raw?.fixedIntervalPriceId ?? ''),
    interest: Number(raw?.interest ?? 0),
    mintable: Boolean(raw?.mintable ?? true),
  };
};

export const resolveLocaleTag = (appLocale?: string): string =>
  appLocale === 'de' ? 'de-DE' : 'en-US';

export const formatUsd = (value: number, appLocale?: string): string => {
  if (!Number.isFinite(value) || value < 0) {
    return 'N/A';
  }
  return `$${value.toLocaleString(resolveLocaleTag(appLocale), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

export const formatSignedUsd = (
  value: number,
  isTokenLocked: boolean = false,
  appLocale?: string
): string => {
  if (isTokenLocked || !Number.isFinite(value)) {
    return 'N/A';
  }
  const absFormatted = Math.abs(value).toLocaleString(
    resolveLocaleTag(appLocale),
    {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }
  );
  return value < 0 ? `-$${absFormatted}` : `$${absFormatted}`;
};

export const formatCollateralRatio = (
  ratio: number,
  appLocale?: string
): string => {
  if (!Number.isFinite(ratio) || ratio < 0) {
    return 'N/A';
  }
  return `${ratio.toLocaleString(resolveLocaleTag(appLocale))}%`;
};

export const formatTokenAmount = (
  item: VaultTokenAmount,
  appLocale?: string
): string => {
  const num = Number(item.amount);
  if (!Number.isFinite(num)) {
    return item.raw;
  }
  const abs = Math.abs(num);
  const minFrac = abs >= 1 ? 2 : 2;
  const maxFrac = abs >= 1 ? 2 : abs >= 0.001 ? 6 : 8;
  const formatted = num.toLocaleString(resolveLocaleTag(appLocale), {
    minimumFractionDigits: minFrac,
    maximumFractionDigits: maxFrac,
  });
  return item.symbol ? `${formatted} ${item.symbol}` : formatted;
};

export const getRatioBadgeColor = (
  vault: VaultItem,
  minRatio?: number
): string => {
  if (vault.state === 'inLiquidation') return 'danger';
  if (vault.state === 'mayLiquidate') return 'warning';
  if (vault.state === 'frozen') return 'info';
  if (vault.collateralRatio < 0) return 'secondary';
  if (minRatio && vault.collateralRatio < minRatio * 1.15) return 'warning';
  return 'success';
};

export const filterVaults = (
  vaults: VaultItem[],
  scopeFilter: VaultScopeFilter,
  stateFilter: VaultStateFilter,
  searchQuery: string
): VaultItem[] => {
  const q = searchQuery.trim().toLowerCase();
  const filtered = vaults.filter((v) => {
    if (scopeFilter === 'mine' && !v.isMine) {
      return false;
    }
    if (stateFilter !== 'all' && v.state !== stateFilter) {
      return false;
    }
    if (q) {
      const hay = [
        v.vaultId,
        v.ownerAddress,
        v.loanSchemeId,
        ...v.collateralAmounts.map((c) => c.symbol),
        ...v.loanAmounts.map((l) => l.symbol),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) {
        return false;
      }
    }
    return true;
  });

  // Prioritize owned vaults, then most urgent state, then highest collateral value
  const stateRank: Record<VaultStateType, number> = {
    inLiquidation: 0,
    mayLiquidate: 1,
    frozen: 2,
    active: 3,
    unknown: 4,
  };
  return filtered.sort((a, b) => {
    if (a.isMine !== b.isMine) return a.isMine ? -1 : 1;
    if (stateRank[a.state] !== stateRank[b.state]) {
      return stateRank[a.state] - stateRank[b.state];
    }
    return (b.collateralValue || 0) - (a.collateralValue || 0);
  });
};

export const formatDecimalAmount = (amount: string): string => {
  const bn = new BigNumber(amount);
  if (!bn.isFinite() || bn.lte(0)) {
    throw new Error('Amount must be greater than 0');
  }
  return bn.decimalPlaces(8, BigNumber.ROUND_DOWN).toFixed();
};

const collectWalletAddressesAndBalances = async (
  rpcClient: RpcClient
): Promise<{ addresses: Set<string>; tokenBalances: Record<string, string> }> => {
  const addresses = new Set<string>();
  const totals: Record<string, BigNumber> = {};

  try {
    const received = await rpcClient.getListreceivedAddress(0, true);
    if (Array.isArray(received)) {
      for (const item of received) {
        if (item?.address) {
          addresses.add(String(item.address));
        }
      }
    }
  } catch {
    // Non-fatal if wallet has no receiving addresses yet
  }

  try {
    const utxoBalance = await rpcClient.getBalance();
    const dfiBn = new BigNumber(utxoBalance ?? 0);
    if (dfiBn.gt(0)) {
      totals['DFI'] = (totals['DFI'] || new BigNumber(0)).plus(dfiBn);
    }
  } catch {
    // Non-fatal
  }

  try {
    const rawBalances = await rpcClient.getTokenBalancesBySymbol();
    if (Array.isArray(rawBalances)) {
      for (const item of rawBalances) {
        const parsed = parseAmountSymbol(String(item));
        if (parsed.symbol) {
          const val = new BigNumber(parsed.amount);
          if (val.isFinite()) {
            const sym = parsed.symbol === DFI_SYMBOL ? 'DFI' : parsed.symbol;
            totals[sym] = (totals[sym] || new BigNumber(0)).plus(val);
          }
        }
      }
    }
  } catch {
    // Non-fatal
  }

  try {
    const accounts = await rpcClient.listMineAccountsBySymbol(1000);
    if (Array.isArray(accounts)) {
      for (const acc of accounts) {
        if (acc?.owner && typeof acc.owner === 'string') {
          addresses.add(acc.owner);
        }
      }
    }
  } catch {
    // Non-fatal
  }

  const tokenBalances: Record<string, string> = {};
  for (const [sym, val] of Object.entries(totals)) {
    tokenBalances[sym] = val.toFixed(8);
  }
  return { addresses, tokenBalances };
};

export const handleFetchVaultsData = async (
  rpcClient: RpcClient = new RpcClient()
): Promise<VaultsBootstrapData> => {
  const [walletInfo, rawSchemes, rawCollaterals, rawLoanTokens, loanInfo] =
    await Promise.all([
      collectWalletAddressesAndBalances(rpcClient),
      rpcClient.listLoanSchemes().catch(() => []),
      rpcClient.listCollateralTokens().catch(() => []),
      rpcClient.listLoanTokens().catch(() => []),
      rpcClient.getLoanInfo
        ? rpcClient.getLoanInfo().catch(() => null)
        : Promise.resolve(null),
    ]);

  const ownedAddresses = walletInfo.addresses;
  const vaultMap = new Map<string, any>();

  // 1. Explicitly fetch vaults owned by every wallet address so My Vaults is
  //    always 100% complete even on Mainnet with >1,000 network vaults.
  const ownerAddrList = Array.from(ownedAddresses);
  const OWNER_CONCURRENCY = 6;
  for (let i = 0; i < ownerAddrList.length; i += OWNER_CONCURRENCY) {
    const chunk = ownerAddrList.slice(i, i + OWNER_CONCURRENCY);
    const chunkResults = await Promise.all(
      chunk.map((ownerAddress) =>
        rpcClient
          .listVaults({ ownerAddress, verbose: true }, { limit: VAULTS_PAGE_SIZE })
          .catch(() => [])
      )
    );
    for (const list of chunkResults) {
      if (!Array.isArray(list)) continue;
      for (const v of list) {
        if (v && v.vaultId) {
          vaultMap.set(String(v.vaultId), v);
        }
      }
    }
  }

  // 2. Paginate network vaults (capped at VAULTS_MAX_PAGES * VAULTS_PAGE_SIZE)
  let start: string | undefined;
  let reachedPageCap = false;
  for (let page = 0; page < VAULTS_MAX_PAGES; page++) {
    const pagination = start
      ? { start, including_start: false, limit: VAULTS_PAGE_SIZE }
      : { limit: VAULTS_PAGE_SIZE };
    const batch = await rpcClient.listVaults({ verbose: true }, pagination);
    if (!Array.isArray(batch) || batch.length === 0) {
      break;
    }
    for (const v of batch) {
      if (v && v.vaultId) {
        vaultMap.set(String(v.vaultId), v);
      }
    }
    if (batch.length < VAULTS_PAGE_SIZE) {
      break;
    }
    if (page === VAULTS_MAX_PAGES - 1) {
      reachedPageCap = true;
    }
    const lastId = batch[batch.length - 1]?.vaultId;
    if (!lastId || lastId === start) {
      break;
    }
    start = lastId;
  }

  const vaults = Array.from(vaultMap.values()).map((v) =>
    parseVaultItem(v, ownedAddresses)
  );

  const totalsObj = loanInfo?.totals;
  const networkVaultCount =
    totalsObj?.openVaults !== undefined
      ? Number(totalsObj.openVaults)
      : vaults.length;
  const networkCollateralValue =
    totalsObj?.collateralValue !== undefined
      ? Number(totalsObj.collateralValue)
      : 0;
  const networkLoanValue =
    totalsObj?.loanValue !== undefined ? Number(totalsObj.loanValue) : 0;
  const hasMoreNetworkVaults =
    reachedPageCap || networkVaultCount > vaults.length;

  const loanSchemes = (Array.isArray(rawSchemes) ? rawSchemes : [])
    .filter((s) => s && s.id)
    .map(parseLoanScheme)
    .sort((a, b) => a.mincolratio - b.mincolratio);

  const collateralTokens = (
    Array.isArray(rawCollaterals) ? rawCollaterals : []
  )
    .filter((c) => c && c.token)
    .map(parseCollateralToken);

  const loanTokens = (Array.isArray(rawLoanTokens) ? rawLoanTokens : [])
    .filter((t) => t && t.token)
    .map(parseLoanToken)
    .filter((t) => Boolean(t.symbol));

  let hiddenScope = 'main';
  try {
    hiddenScope = getNetworkType() || 'main';
  } catch {
    hiddenScope = 'main';
  }
  const hiddenSet = new Set(readHiddenWalletAddresses(hiddenScope));
  const visibleWalletAddresses = ownerAddrList.filter(
    (addr) => !hiddenSet.has(addr)
  );
  const solvableWalletAddresses = await filterSolvableAddresses(
    rpcClient,
    visibleWalletAddresses
  );

  let currentBlockHeight: number | undefined;
  if (typeof rpcClient.getLatestSyncedBlock === 'function') {
    try {
      const height = await rpcClient.getLatestSyncedBlock();
      if (typeof height === 'number' && Number.isFinite(height) && height >= 0) {
        currentBlockHeight = height;
      }
    } catch {
      currentBlockHeight = undefined;
    }
  }

  return {
    vaults,
    loanSchemes,
    collateralTokens,
    loanTokens,
    walletAddresses: solvableWalletAddresses,
    tokenBalances: walletInfo.tokenBalances,
    currentBlockHeight,
    networkVaultCount,
    networkCollateralValue,
    networkLoanValue,
    hasMoreNetworkVaults,
  };
};

export const handleGetCurrentBlockHeight = async (
  rpcClient: RpcClient = new RpcClient()
): Promise<number> => {
  if (typeof rpcClient.getLatestSyncedBlock !== 'function') {
    return 0;
  }
  try {
    const height = await rpcClient.getLatestSyncedBlock();
    return typeof height === 'number' && Number.isFinite(height) && height > 0
      ? height
      : 0;
  } catch {
    return 0;
  }
};

export const handleGetPendingMempoolTxIds = async (
  txIds: string[],
  rpcClient: RpcClient = new RpcClient()
): Promise<string[]> => {
  const uniqueTxIds = Array.from(
    new Set(
      (txIds || [])
        .map((id) => (typeof id === 'string' ? id.trim() : ''))
        .filter(Boolean)
    )
  );
  if (
    uniqueTxIds.length === 0 ||
    typeof rpcClient.getMempoolEntry !== 'function'
  ) {
    return [];
  }
  const active: string[] = [];
  for (const txId of uniqueTxIds) {
    try {
      const entry = await rpcClient.getMempoolEntry(txId);
      if (entry !== null) {
        active.push(txId);
      }
    } catch {
      // Non-fatal: fall back to block-height pruning for this txId
    }
  }
  return active;
};

export const handleCreateVault = async (
  payload: CreateVaultPayload,
  rpcClient: RpcClient = new RpcClient()
): Promise<string> => {
  const ownerAddress = (payload.ownerAddress || '').trim();
  if (!ownerAddress) {
    throw new Error(
      'Owner address is required. Please create a wallet address in Address Book first.'
    );
  }
  await assertSolvableWalletAddress(rpcClient, ownerAddress);
  return rpcClient.createVault(ownerAddress, payload.loanSchemeId || undefined);
};

export const findBestAccountForSymbol = (
  accounts: Array<{ owner: string; amount: string }>,
  symbol: string
): { address: string; amount: BigNumber } => {
  let bestAddress = '';
  let bestAmount = new BigNumber(0);
  for (const entry of accounts) {
    if (!entry?.owner || !entry?.amount) continue;
    const parsed = parseAmountSymbol(entry.amount);
    if (parsed.symbol !== symbol) continue;
    const val = new BigNumber(parsed.amount);
    if (val.isFinite() && val.gt(bestAmount)) {
      bestAmount = val;
      bestAddress = entry.owner;
    }
  }
  return { address: bestAddress, amount: bestAmount };
};

export const handleExecuteVaultAction = async (
  payload: VaultActionPayload,
  rpcClient: RpcClient = new RpcClient(),
  deps?: {
    handleUtxoToAccountConversion?: typeof handleUtxoToAccountConversion;
  }
): Promise<string> => {
  const convertUtxoToAccount =
    deps?.handleUtxoToAccountConversion ?? handleUtxoToAccountConversion;

  switch (payload.kind) {
    case 'deposit': {
      const symbol = String(payload.symbol || '').trim();
      if (!symbol) {
        throw new Error('Collateral token is required');
      }
      const formattedAmount = formatDecimalAmount(payload.amount || '0');
      const requestedBn = new BigNumber(formattedAmount);

      let fromAddress = (payload.address || '').trim();
      const accountList = await rpcClient.listMineAccountsBySymbol(1000);

      if (!fromAddress) {
        const accountOwners = accountList
          .map((a) => (typeof a?.owner === 'string' ? a.owner.trim() : ''))
          .filter(Boolean);
        const solvableAccountOwnerSet = new Set(
          await filterSolvableAddresses(rpcClient, accountOwners)
        );
        const solvableAccounts = accountList.filter(
          (a) =>
            typeof a?.owner === 'string' &&
            solvableAccountOwnerSet.has(a.owner.trim())
        );

        const best = findBestAccountForSymbol(solvableAccounts, symbol);
        fromAddress = best.address;

        if (symbol === 'DFI' && requestedBn.gt(best.amount)) {
          if (!fromAddress) {
            try {
              const received = await rpcClient.getListreceivedAddress(0, true);
              if (Array.isArray(received)) {
                const candidateReceived = received
                  .map((item) =>
                    typeof item?.address === 'string' ? item.address.trim() : ''
                  )
                  .filter(Boolean);
                const solvableReceived = await filterSolvableAddresses(
                  rpcClient,
                  candidateReceived
                );
                if (solvableReceived.length > 0) {
                  fromAddress = solvableReceived[0];
                }
              }
            } catch {
              // Fall through to accountList fallback
            }
            if (!fromAddress && solvableAccounts.length > 0) {
              fromAddress = solvableAccounts[0].owner.trim();
            }
            if (!fromAddress) {
              throw new Error(
                'No wallet address found that can be signed by this wallet. Please create a wallet address in Address Book or Receive before depositing DFI collateral.'
              );
            }
          }
          await assertSolvableWalletAddress(rpcClient, fromAddress);
          await convertUtxoToAccount(
            DFI_SYMBOL,
            fromAddress,
            requestedBn,
            best.amount
          );
        } else if (!fromAddress) {
          throw new Error(
            `No wallet account address holds ${symbol} that can be signed by this wallet for collateral deposit`
          );
        }
      } else if (symbol === 'DFI') {
        await assertSolvableWalletAddress(rpcClient, fromAddress);
        const matching = accountList.find((a) => {
          if (a.owner !== fromAddress) return false;
          const parsed = parseAmountSymbol(a.amount);
          return parsed.symbol === 'DFI';
        });
        const currentAcct = new BigNumber(
          matching ? parseAmountSymbol(matching.amount).amount : 0
        );
        if (requestedBn.gt(currentAcct)) {
          await convertUtxoToAccount(
            DFI_SYMBOL,
            fromAddress,
            requestedBn,
            currentAcct
          );
        }
      } else {
        await assertSolvableWalletAddress(rpcClient, fromAddress);
      }

      return rpcClient.depositToVault(
        payload.vaultId,
        fromAddress,
        `${formattedAmount}@${symbol}`
      );
    }

    case 'withdraw': {
      const symbol = String(payload.symbol || '').trim();
      const toAddress = String(payload.address || '').trim();
      if (!symbol) throw new Error('Collateral token is required');
      if (!toAddress) throw new Error('Destination address is required');
      const formattedAmount = formatDecimalAmount(payload.amount || '0');
      return rpcClient.withdrawFromVault(
        payload.vaultId,
        toAddress,
        `${formattedAmount}@${symbol}`
      );
    }

    case 'takeLoan': {
      const symbol = String(payload.symbol || '').trim();
      if (!symbol) throw new Error('Loan token is required');
      const formattedAmount = formatDecimalAmount(payload.amount || '0');
      const to = (payload.address || '').trim();
      return rpcClient.takeLoan({
        vaultId: payload.vaultId,
        amounts: `${formattedAmount}@${symbol}`,
        ...(to ? { to } : {}),
      });
    }

    case 'paybackLoan': {
      const symbol = String(payload.symbol || '').trim();
      if (!symbol) throw new Error('Loan token is required');
      const formattedAmount = formatDecimalAmount(payload.amount || '0');
      const from = (payload.address || '').trim() || '*';
      return rpcClient.paybackLoan({
        vaultId: payload.vaultId,
        from,
        amounts: `${formattedAmount}@${symbol}`,
      });
    }

    case 'updateScheme': {
      const loanSchemeId = String(payload.loanSchemeId || '').trim();
      if (!loanSchemeId) throw new Error('Loan scheme is required');
      return rpcClient.updateVault(payload.vaultId, { loanSchemeId });
    }

    case 'closeVault': {
      const returnAddress = String(payload.address || '').trim();
      if (!returnAddress) throw new Error('Return address is required');
      return rpcClient.closeVault(payload.vaultId, returnAddress);
    }

    default:
      throw new Error(`Unsupported vault action: ${String(payload.kind)}`);
  }
};
