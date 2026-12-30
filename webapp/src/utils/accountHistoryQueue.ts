import BigNumber from 'bignumber.js';
import { LIST_ACCOUNTS_PAGE_SIZE } from '../constants';
import { fetchAccountsDataWithPagination } from './utility';

export const HISTORY_QUERY_CANCELLED_ERROR = 'Account history query cancelled';

const LIST_WALLET_TXNS_BATCH_SIZE = 500;
const LIST_WALLET_TXNS_MAX_SCAN = 5000;

export interface AccountHistoryQuery {
  blockHeight?: number;
  limit?: number;
  no_rewards?: boolean;
  token: string;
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
};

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
  return `${item?.txid ?? ''}|${item?.owner ?? ''}|${item?.blockHeight ?? ''}|${
    item?.type ?? ''
  }|${item?.txn ?? ''}|${amountsKey}${voutKey}`;
};

/**
 * Fetches confirmed outgoing UTXO payments to external (non-wallet) addresses
 * using wallet-local `listtransactions`.
 *
 * Per-address `listaccounthistory <ownAddr>` only returns wallet `sent` rows
 * when `<ownAddr>` is the output destination, so payments sent to other
 * people's addresses are omitted by per-address queries. Augmenting with
 * wallet-local `listtransactions` restores those entries without triggering
 * an unbounded `listaccounthistory "mine"` scan.
 */
const fetchExternalOutgoingSends = async (
  rpcClient: AccountHistoryRpcClient,
  blockHash: string,
  ownedAddressSet: Set<string>,
  token: string,
  isCancelled: () => boolean
): Promise<any[]> => {
  if (
    !isDfiTokenFilter(token) ||
    typeof rpcClient.listWalletTransactions !== 'function'
  ) {
    return [];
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
  for (
    let skip = 0;
    skip < LIST_WALLET_TXNS_MAX_SCAN;
    skip += LIST_WALLET_TXNS_BATCH_SIZE
  ) {
    if (shutdownRequested || isCancelled()) {
      throw createCancelledError();
    }

    let batch: any[];
    try {
      batch = await enqueueHistoryRpc(
        `listwallettransactions.${blockHash}.${LIST_WALLET_TXNS_BATCH_SIZE}.${skip}`,
        () =>
          rpcClient.listWalletTransactions!(LIST_WALLET_TXNS_BATCH_SIZE, skip),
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
      const recipient =
        typeof tx.address === 'string' ? tx.address.trim() : '';
      if (!recipient || ownedAddressSet.has(recipient)) {
        continue;
      }
      const confirmations = Number(tx.confirmations ?? 0);
      if (!Number.isFinite(confirmations) || confirmations <= 0) {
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

    if (batch.length < LIST_WALLET_TXNS_BATCH_SIZE) {
      break;
    }
  }

  return results;
};

/**
 * Queries account history serially for each owned address (single address
 * string per RPC call), augments with external outgoing UTXO sends from
 * `listtransactions`, and deduplicates/sorts the merged result without
 * collapsing multiple outputs of the same transaction.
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

  const blockHash = await getBestBlockHashSafe(rpcClient);
  const merged = new Map<string, any>();

  for (const owner of uniqueAddresses) {
    if (shutdownRequested || isCancelled()) {
      throw createCancelledError();
    }

    const key = `listaccounthistory.${blockHash}.${owner}.${
      query.blockHeight ?? ''
    }.${query.limit ?? ''}.${Boolean(query.no_rewards)}.${query.token ?? ''}`;

    const rows = await enqueueHistoryRpc(
      key,
      () =>
        rpcClient.getListAccountHistory({
          ...query,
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

  const externalSends = await fetchExternalOutgoingSends(
    rpcClient,
    blockHash,
    ownedAddressSet,
    query.token,
    isCancelled
  );
  const seenExternal = new Map<string, number>();
  for (const row of externalSends) {
    if (
      typeof query.blockHeight === 'number' &&
      query.blockHeight > 0 &&
      row.blockHeight > query.blockHeight
    ) {
      continue;
    }
    const baseKey = baseHistoryItemKey(row);
    const occurrence = seenExternal.get(baseKey) ?? 0;
    seenExternal.set(baseKey, occurrence + 1);
    merged.set(`${baseKey}#${occurrence}`, row);
  }

  const sorted = Array.from(merged.values()).sort((a, b) => {
    const heightDiff = Number(b?.blockHeight ?? 0) - Number(a?.blockHeight ?? 0);
    if (heightDiff !== 0) return heightDiff;
    const txnDiff = Number(b?.txn ?? 0) - Number(a?.txn ?? 0);
    if (txnDiff !== 0) return txnDiff;
    return Number(b?.vout ?? 0) - Number(a?.vout ?? 0);
  });

  if (typeof query.limit === 'number' && query.limit > 0) {
    return sorted.slice(0, query.limit);
  }
  return sorted;
};

/**
 * Queries account history count serially for each owned address (single
 * address string per RPC call), sums the counts, and adds external outgoing
 * UTXO sends when querying DFI / all tokens.
 */
export const getMergedAccountHistoryCount = async (
  rpcClient: AccountHistoryRpcClient,
  no_rewards: boolean,
  token: string,
  ownedAddresses: string[],
  isCancelled: () => boolean = () => false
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

  const externalSends = await fetchExternalOutgoingSends(
    rpcClient,
    blockHash,
    ownedAddressSet,
    token,
    isCancelled
  );
  total += externalSends.length;

  return total;
};
