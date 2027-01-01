import BigNumber from 'bignumber.js';
import { LIST_ACCOUNTS_PAGE_SIZE } from '../constants';
import lruCache from './lruCache';
import { fetchAccountsDataWithPagination } from './utility';

export const HISTORY_QUERY_CANCELLED_ERROR = 'Account history query cancelled';

export const LIST_WALLET_TXNS_BATCH_SIZE = 1000;
export const LIST_WALLET_TXNS_MAX_SCAN = 500000;

export interface AccountHistoryQuery {
  blockHeight?: number;
  limit?: number;
  offset?: number;
  no_rewards?: boolean;
  token: string;
  maxWalletScan?: number;
}

export interface AccountHistoryRpcClient {
  getBestBlockHash?: () => Promise<string>;
  getLatestSyncedBlock?: () => Promise<number>;
  getBlockCount?: () => Promise<number>;
  getListAccountHistory: (
    params: AccountHistoryQuery & { owner: string }
  ) => Promise<any[]>;
  accountHistoryCount: (
    no_rewards: boolean,
    token: string,
    owner: string
  ) => Promise<string | number>;
  listWalletTransactions?: (count: number, skip: number) => Promise<any[]>;
  getMempoolEntry?: (txId: string) => Promise<any | null>;
  getCustomTx?: (txId: string) => Promise<any | null>;
  getListreceivedAddress?: (
    minConf?: number,
    allAddresses?: boolean
  ) => Promise<Array<{ address?: string }>>;
  listAccounts?: (
    includingStart: boolean,
    limit: number,
    start?: string
  ) => Promise<any[]>;
}

interface QueuedTask {
  key: string;
  run: () => Promise<any>;
  isCancelled: () => boolean;
  resolve: (value: any) => void;
  reject: (reason?: any) => void;
}

const pendingQueue: QueuedTask[] = [];
const inFlightByKey = new Map<string, Promise<any>>();
let activeTaskCount = 0;
let shutdownRequested = false;
let lastExternalScanTruncated = false;

const createCancelledError = () => {
  const err: any = new Error(HISTORY_QUERY_CANCELLED_ERROR);
  err.isHistoryCancelled = true;
  return err;
};

export const isHistoryCancelledError = (err: any): boolean =>
  Boolean(err?.isHistoryCancelled || err?.message === HISTORY_QUERY_CANCELLED_ERROR);

export const resetHistoryQueueForTests = () => {
  pendingQueue.length = 0;
  inFlightByKey.clear();
  activeTaskCount = 0;
  shutdownRequested = false;
  lastExternalScanTruncated = false;
};

export const wasExternalSendScanTruncated = (): boolean =>
  lastExternalScanTruncated;

export const getHistoryQueueStats = () => ({
  active: activeTaskCount,
  queued: pendingQueue.length,
  inFlightKeys: inFlightByKey.size,
  shutdownRequested,
});

export const resetHistoryShutdownState = () => {
  shutdownRequested = false;
};

/**
 * Cancels all queued (not-yet-dispatched) account history RPC requests and
 * optionally prevents new requests from being dispatched once app shutdown
 * has started.
 */
export const cancelPendingHistoryQueries = (markShutdown = true) => {
  if (markShutdown) {
    shutdownRequested = true;
  }
  while (pendingQueue.length > 0) {
    const task = pendingQueue.shift()!;
    inFlightByKey.delete(task.key);
    task.reject(createCancelledError());
  }
};

const drainQueue = () => {
  if (activeTaskCount >= 1 || pendingQueue.length === 0) {
    return;
  }
  const task = pendingQueue.shift()!;
  if (shutdownRequested || task.isCancelled()) {
    inFlightByKey.delete(task.key);
    task.reject(createCancelledError());
    drainQueue();
    return;
  }

  activeTaskCount += 1;
  Promise.resolve()
    .then(() => task.run())
    .then(
      (result) => {
        inFlightByKey.delete(task.key);
        task.resolve(result);
      },
      (err) => {
        inFlightByKey.delete(task.key);
        task.reject(err);
      }
    )
    .finally(() => {
      activeTaskCount -= 1;
      drainQueue();
    });
};

/**
 * Enqueues a single account-history RPC call with strict concurrency = 1
 * and deduplication of identical in-flight/queued keys.
 */
export const enqueueHistoryRpc = <T>(
  key: string,
  run: () => Promise<T>,
  isCancelled: () => boolean = () => false
): Promise<T> => {
  if (shutdownRequested || isCancelled()) {
    return Promise.reject(createCancelledError());
  }
  const existing = inFlightByKey.get(key);
  if (existing) {
    return existing;
  }

  const promise = new Promise<T>((resolve, reject) => {
    pendingQueue.push({
      key,
      run,
      isCancelled,
      resolve,
      reject,
    });
  });

  inFlightByKey.set(key, promise);
  drainQueue();
  return promise;
};

/**
 * Collects the unique set of owned wallet addresses without issuing an
 * unbounded `mine` history scan.
 */
export const fetchOwnedHistoryAddresses = async (
  rpcClient: AccountHistoryRpcClient,
  paymentRequests: Array<{ address?: string }> = []
): Promise<string[]> => {
  const addressSet = new Set<string>();

  const addAddress = (addr: unknown) => {
    if (typeof addr !== 'string') return;
    const trimmed = addr.trim();
    if (!trimmed || trimmed === 'mine' || trimmed === 'all') return;
    addressSet.add(trimmed);
  };

  paymentRequests.forEach((req) => addAddress(req?.address));

  if (typeof rpcClient.getListreceivedAddress === 'function') {
    try {
      const received = await rpcClient.getListreceivedAddress(0, true);
      if (Array.isArray(received)) {
        received.forEach((entry) => addAddress(entry?.address));
      }
    } catch {
      // Keep addresses discovered from other sources
    }
  }

  if (typeof rpcClient.listAccounts === 'function') {
    try {
      const accounts = await fetchAccountsDataWithPagination(
        '',
        LIST_ACCOUNTS_PAGE_SIZE,
        rpcClient.listAccounts
      );
      if (Array.isArray(accounts)) {
        accounts.forEach((account) => {
          const addresses = account?.owner?.addresses;
          if (Array.isArray(addresses)) {
            addresses.forEach(addAddress);
          }
        });
      }
    } catch {
      // Keep addresses discovered from other sources
    }
  }

  return Array.from(addressSet);
};

const getBestBlockHashSafe = async (
  rpcClient: AccountHistoryRpcClient
): Promise<string> => {
  if (typeof rpcClient.getBestBlockHash === 'function') {
    try {
      return await rpcClient.getBestBlockHash();
    } catch {
      return 'unknown';
    }
  }
  return 'unknown';
};

const isDfiTokenFilter = (token?: string): boolean => {
  if (!token) return true;
  const normalized = token.trim().toUpperCase();
  return normalized === '' || normalized === 'DFI' || normalized === '0';
};

const formatNegativeDfiAmount = (rawAmount: unknown): string => {
  const bn = new BigNumber(String(rawAmount ?? 0));
  if (!bn.isFinite()) {
    return '-0.00000000@DFI';
  }
  return `${bn.abs().negated().toFixed(8)}@DFI`;
};

const baseHistoryItemKey = (item: any): string => {
  const amountsKey = Array.isArray(item?.amounts)
    ? item.amounts.join(',')
    : String(item?.amounts ?? '');
  const voutKey =
    item?.vout !== undefined && item?.vout !== null ? `|vout:${item.vout}` : '';
  const pendingKey = item?.isPending ? '|pending' : '';
  return `${item?.txid ?? ''}|${item?.owner ?? ''}|${item?.blockHeight ?? ''}|${
    item?.type ?? ''
  }|${item?.txn ?? ''}|${amountsKey}${voutKey}${pendingKey}`;
};

const compareHistoryItemsDesc = (a: any, b: any): number => {
  const aPending = a?.isPending ? 1 : 0;
  const bPending = b?.isPending ? 1 : 0;
  if (aPending !== bPending) {
    return bPending - aPending;
  }
  if (aPending && bPending) {
    const timeDiff = Number(b?.blockTime ?? 0) - Number(a?.blockTime ?? 0);
    if (timeDiff !== 0) return timeDiff;
  }
  const heightDiff = Number(b?.blockHeight ?? 0) - Number(a?.blockHeight ?? 0);
  if (heightDiff !== 0) return heightDiff;
  const txnDiff = Number(b?.txn ?? 0) - Number(a?.txn ?? 0);
  if (txnDiff !== 0) return txnDiff;
  const voutDiff = Number(b?.vout ?? 0) - Number(a?.vout ?? 0);
  if (voutDiff !== 0) return voutDiff;
  const txidDiff = String(b?.txid ?? '').localeCompare(String(a?.txid ?? ''));
  if (txidDiff !== 0) return txidDiff;
  const ownerDiff = String(a?.owner ?? '').localeCompare(String(b?.owner ?? ''));
  if (ownerDiff !== 0) return ownerDiff;
  return String(a?.type ?? '').localeCompare(String(b?.type ?? ''));
};

interface ExternalSendScanResult {
  entries: any[];
  bestBlockHeight: number | null;
  truncated: boolean;
}

/**
 * Fetches outgoing UTXO payments (both confirmed and 0-confirmation pending)
 * and addressless fee/burn outputs (such as masternode/vault creation fees)
 * using wallet-local `listtransactions`.
 *
 * Scans through the full wallet transaction list in batches so wallets with
 * >5,000 entries (e.g. masternode block rewards) never silently lose older
 * outgoing payments. Results are cached per bestBlockHash and invalidated on
 * wallet-mutating RPCs.
 */
const fetchExternalOutgoingSends = async (
  rpcClient: AccountHistoryRpcClient,
  blockHash: string,
  ownedAddressSet: Set<string>,
  token: string,
  isCancelled: () => boolean,
  maxScan: number = LIST_WALLET_TXNS_MAX_SCAN
): Promise<ExternalSendScanResult> => {
  if (
    !isDfiTokenFilter(token) ||
    typeof rpcClient.listWalletTransactions !== 'function'
  ) {
    return { entries: [], bestBlockHeight: null, truncated: false };
  }

  const ownedKey = Array.from(ownedAddressSet).sort().join(',');
  const scanCacheKey = `history.externalOutgoingSends.${blockHash}.${ownedKey}.${maxScan}`;
  const cached: ExternalSendScanResult | undefined = lruCache.get(scanCacheKey);
  if (cached !== undefined) {
    lastExternalScanTruncated = cached.truncated;
    return cached;
  }

  let bestBlockHeight: number | null = null;
  const fetchBlockHeight =
    typeof rpcClient.getLatestSyncedBlock === 'function'
      ? () => rpcClient.getLatestSyncedBlock!()
      : typeof rpcClient.getBlockCount === 'function'
      ? () => rpcClient.getBlockCount!()
      : null;
  if (fetchBlockHeight) {
    try {
      const count = await enqueueHistoryRpc(
        `getblockcount.${blockHash}`,
        fetchBlockHeight,
        isCancelled
      );
      if (typeof count === 'number' && Number.isFinite(count)) {
        bestBlockHeight = count;
      }
    } catch (err) {
      if (isHistoryCancelledError(err)) {
        throw err;
      }
    }
  }

  const results: any[] = [];
  const pendingByTxId = new Map<
    string,
    {
      firstOwner: string;
      firstBlockTime: number;
      entries: Array<{
        recipient: string;
        isOwnRecipient: boolean;
        rawAmount: unknown;
        hasPositiveAbsAmount: boolean;
        vout: unknown;
        blockTime: number;
      }>;
    }
  >();
  let truncated = false;
  let scanned = 0;

  while (scanned < maxScan) {
    if (shutdownRequested || isCancelled()) {
      throw createCancelledError();
    }

    const batchSize = Math.min(LIST_WALLET_TXNS_BATCH_SIZE, maxScan - scanned);
    const skip = scanned;
    let batch: any[];
    try {
      batch = await enqueueHistoryRpc(
        `listwallettransactions.${blockHash}.${batchSize}.${skip}`,
        () => rpcClient.listWalletTransactions!(batchSize, skip),
        isCancelled
      );
    } catch (err) {
      if (isHistoryCancelledError(err)) {
        throw err;
      }
      break;
    }

    if (!Array.isArray(batch) || batch.length === 0) {
      break;
    }

    for (const tx of batch) {
      if (!tx || tx.category !== 'send' || tx.abandoned) {
        continue;
      }

      const amountBn = new BigNumber(String(tx.amount ?? 0));
      const hasPositiveAbsAmount = amountBn.isFinite() && amountBn.abs().gt(0);

      const confirmations = Number(tx.confirmations ?? 0);
      if (!Number.isFinite(confirmations) || confirmations < 0) {
        continue;
      }

      const recipient =
        typeof tx.address === 'string' ? tx.address.trim() : '';
      const isOwnRecipient = Boolean(
        recipient && ownedAddressSet.has(recipient)
      );

      if (confirmations === 0) {
        const txid = typeof tx.txid === 'string' ? tx.txid.trim() : '';
        const blockTime = tx.time ?? tx.timereceived ?? tx.blocktime ?? 0;
        if (!txid) {
          if (!isOwnRecipient && hasPositiveAbsAmount) {
            results.push({
              owner: recipient,
              blockHeight: 0,
              blockHash: '',
              blockTime,
              type: 'sent',
              txn: 0,
              txid: '',
              vout: tx.vout,
              confirmations: 0,
              isPending: true,
              notInMempool: false,
              amounts: [formatNegativeDfiAmount(tx.amount)],
            });
          }
          continue;
        }
        let group = pendingByTxId.get(txid);
        if (!group) {
          group = {
            firstOwner: recipient,
            firstBlockTime: blockTime,
            entries: [],
          };
          pendingByTxId.set(txid, group);
        }
        group.entries.push({
          recipient,
          isOwnRecipient,
          rawAmount: tx.amount,
          hasPositiveAbsAmount,
          vout: tx.vout,
          blockTime,
        });
        continue;
      }

      if (!hasPositiveAbsAmount) {
        continue;
      }

      // Confirmed sends to owned addresses are already returned by per-address
      // listaccounthistory; skip them to avoid duplicates. Keep:
      //  1) sends to external addresses,
      //  2) non-zero addressless burn/fee outputs (e.g. 10 DFI masternode fee).
      if (isOwnRecipient) {
        continue;
      }

      let blockHeight: number;
      if (typeof tx.blockheight === 'number' && tx.blockheight > 0) {
        blockHeight = tx.blockheight;
      } else if (bestBlockHeight !== null) {
        blockHeight = bestBlockHeight - confirmations + 1;
      } else {
        continue;
      }
      if (blockHeight <= 0) {
        continue;
      }

      results.push({
        owner: recipient,
        blockHeight,
        blockHash: tx.blockhash ?? '',
        blockTime: tx.blocktime ?? tx.time ?? 0,
        type: 'sent',
        txn: typeof tx.blockindex === 'number' ? tx.blockindex : 0,
        txid: tx.txid ?? '',
        vout: tx.vout,
        amounts: [formatNegativeDfiAmount(tx.amount)],
      });
    }

    scanned += batch.length;

    if (batch.length < batchSize) {
      break;
    }

    if (scanned >= maxScan) {
      truncated = true;
    }
  }

  for (const [txid, group] of pendingByTxId.entries()) {
    if (shutdownRequested || isCancelled()) {
      throw createCancelledError();
    }

    const mayBeCustomTx = group.entries.some(
      (entry) =>
        entry.isOwnRecipient ||
        !entry.recipient ||
        !entry.hasPositiveAbsAmount
    );

    let customType = '';
    if (mayBeCustomTx && typeof rpcClient.getCustomTx === 'function') {
      try {
        const customTx = await enqueueHistoryRpc(
          `getcustomtx.${blockHash}.${txid}`,
          () => rpcClient.getCustomTx!(txid),
          isCancelled
        );
        if (
          customTx &&
          typeof customTx === 'object' &&
          typeof customTx.type === 'string' &&
          customTx.type.trim()
        ) {
          customType = customTx.type.trim();
        }
      } catch (err) {
        if (isHistoryCancelledError(err)) {
          throw err;
        }
      }
    }

    if (customType) {
      // Custom DfTx transactions (PoolSwap, TakeLoan, DepositToVault,
      // AccountToAccount, etc.) return change to an owned address in
      // listtransactions. Never display that change as an outgoing DFI send.
      const externalBurnOrFeeAmounts = group.entries
        .filter((entry) => !entry.isOwnRecipient && entry.hasPositiveAbsAmount)
        .map((entry) => formatNegativeDfiAmount(entry.rawAmount));
      results.push({
        owner: group.firstOwner,
        blockHeight: 0,
        blockHash: '',
        blockTime: group.firstBlockTime,
        type: customType,
        txn: 0,
        txid,
        confirmations: 0,
        isPending: true,
        notInMempool: false,
        amounts: externalBurnOrFeeAmounts,
      });
      continue;
    }

    for (const entry of group.entries) {
      if (entry.isOwnRecipient || !entry.hasPositiveAbsAmount) {
        continue;
      }
      results.push({
        owner: entry.recipient,
        blockHeight: 0,
        blockHash: '',
        blockTime: entry.blockTime,
        type: 'sent',
        txn: 0,
        txid,
        vout: entry.vout,
        confirmations: 0,
        isPending: true,
        notInMempool: false,
        amounts: [formatNegativeDfiAmount(entry.rawAmount)],
      });
    }
  }

  if (typeof rpcClient.getMempoolEntry === 'function') {
    const pendingTxIds = Array.from(
      new Set(
        results
          .filter(
            (entry) =>
              entry.isPending && typeof entry.txid === 'string' && entry.txid
          )
          .map((entry) => entry.txid as string)
      )
    );
    const notInMempoolByTxId = new Map<string, boolean>();
    for (const txid of pendingTxIds) {
      if (shutdownRequested || isCancelled()) {
        throw createCancelledError();
      }
      try {
        const mempoolEntry = await enqueueHistoryRpc(
          `getmempoolentry.${blockHash}.${txid}`,
          () => rpcClient.getMempoolEntry!(txid),
          isCancelled
        );
        notInMempoolByTxId.set(txid, mempoolEntry === null);
      } catch (err: any) {
        if (isHistoryCancelledError(err)) {
          throw err;
        }
        const rpcErr = err?.response?.data?.error;
        const errMsg = String(rpcErr?.message || err?.message || '');
        if (rpcErr?.code === -5 || /not in mempool/i.test(errMsg)) {
          notInMempoolByTxId.set(txid, true);
        }
      }
    }
    for (const entry of results) {
      if (entry.isPending && entry.txid && notInMempoolByTxId.has(entry.txid)) {
        entry.notInMempool = notInMempoolByTxId.get(entry.txid);
      }
    }
  }

  lastExternalScanTruncated = truncated;
  const scanResult: ExternalSendScanResult = {
    entries: results,
    bestBlockHeight,
    truncated,
  };
  if (blockHash !== 'unknown') {
    lruCache.put(scanCacheKey, scanResult);
  }
  return scanResult;
};

/**
 * Queries account history serially for each owned address (single address
 * string per RPC call), augments with external/pending/fee outgoing UTXO sends
 * from `listtransactions`, and deduplicates/sorts/slices the merged result
 * without collapsing multiple outputs or dropping same-block rows across pages.
 */
export const getMergedAccountHistory = async (
  rpcClient: AccountHistoryRpcClient,
  query: AccountHistoryQuery,
  ownedAddresses: string[],
  isCancelled: () => boolean = () => false
): Promise<any[]> => {
  const uniqueAddresses = Array.from(
    new Set(
      ownedAddresses
        .map((a) => (typeof a === 'string' ? a.trim() : ''))
        .filter((a) => a && a !== 'mine' && a !== 'all')
    )
  );
  const ownedAddressSet = new Set(uniqueAddresses);

  if (
    uniqueAddresses.length === 0 &&
    typeof rpcClient.listWalletTransactions !== 'function'
  ) {
    return [];
  }

  const offset =
    typeof query.offset === 'number' && query.offset > 0
      ? Math.floor(query.offset)
      : 0;
  const pageLimit =
    typeof query.limit === 'number' && query.limit > 0
      ? Math.floor(query.limit)
      : undefined;
  const rpcFetchLimit =
    pageLimit !== undefined ? offset + pageLimit : undefined;

  const blockHash = await getBestBlockHashSafe(rpcClient);
  const merged = new Map<string, any>();

  for (const owner of uniqueAddresses) {
    if (shutdownRequested || isCancelled()) {
      throw createCancelledError();
    }

    const key = `listaccounthistory.${blockHash}.${owner}.${
      query.blockHeight ?? ''
    }.${rpcFetchLimit ?? ''}.${Boolean(query.no_rewards)}.${query.token ?? ''}`;

    const rows = await enqueueHistoryRpc(
      key,
      () =>
        rpcClient.getListAccountHistory({
          blockHeight: query.blockHeight,
          limit: rpcFetchLimit,
          no_rewards: query.no_rewards,
          token: query.token,
          owner,
        }),
      isCancelled
    );

    if (Array.isArray(rows)) {
      const seenInOwner = new Map<string, number>();
      rows.forEach((row) => {
        const baseKey = baseHistoryItemKey(row);
        const occurrence = seenInOwner.get(baseKey) ?? 0;
        seenInOwner.set(baseKey, occurrence + 1);
        merged.set(`${baseKey}#${occurrence}`, row);
      });
    }
  }

  const externalScan = await fetchExternalOutgoingSends(
    rpcClient,
    blockHash,
    ownedAddressSet,
    query.token,
    isCancelled,
    query.maxWalletScan
  );
  const seenExternal = new Map<string, number>();
  for (const row of externalScan.entries) {
    if (typeof query.blockHeight === 'number' && query.blockHeight > 0) {
      if (row.isPending) {
        if (
          externalScan.bestBlockHeight !== null &&
          query.blockHeight < externalScan.bestBlockHeight
        ) {
          continue;
        }
      } else if (row.blockHeight > query.blockHeight) {
        continue;
      }
    }
    const baseKey = baseHistoryItemKey(row);
    const occurrence = seenExternal.get(baseKey) ?? 0;
    seenExternal.set(baseKey, occurrence + 1);
    merged.set(`${baseKey}#${occurrence}`, row);
  }

  const sorted = Array.from(merged.values()).sort(compareHistoryItemsDesc);

  if (pageLimit !== undefined) {
    return sorted.slice(offset, offset + pageLimit);
  }
  if (offset > 0) {
    return sorted.slice(offset);
  }
  return sorted;
};

/**
 * Queries account history count serially for each owned address (single
 * address string per RPC call), sums the counts, and adds external/pending/fee
 * outgoing UTXO sends when querying DFI / all tokens.
 */
export const getMergedAccountHistoryCount = async (
  rpcClient: AccountHistoryRpcClient,
  no_rewards: boolean,
  token: string,
  ownedAddresses: string[],
  isCancelled: () => boolean = () => false,
  maxWalletScan?: number
): Promise<number> => {
  const uniqueAddresses = Array.from(
    new Set(
      ownedAddresses
        .map((a) => (typeof a === 'string' ? a.trim() : ''))
        .filter((a) => a && a !== 'mine' && a !== 'all')
    )
  );
  const ownedAddressSet = new Set(uniqueAddresses);

  if (
    uniqueAddresses.length === 0 &&
    typeof rpcClient.listWalletTransactions !== 'function'
  ) {
    return 0;
  }

  const blockHash = await getBestBlockHashSafe(rpcClient);
  let total = 0;

  for (const owner of uniqueAddresses) {
    if (shutdownRequested || isCancelled()) {
      throw createCancelledError();
    }

    const key = `accounthistorycount.${blockHash}.${owner}.${Boolean(
      no_rewards
    )}.${token ?? ''}`;

    const count = await enqueueHistoryRpc(
      key,
      () => rpcClient.accountHistoryCount(no_rewards, token, owner),
      isCancelled
    );

    total += Number(count) || 0;
  }

  const externalScan = await fetchExternalOutgoingSends(
    rpcClient,
    blockHash,
    ownedAddressSet,
    token,
    isCancelled,
    maxWalletScan
  );
  total += externalScan.entries.length;

  return total;
};
