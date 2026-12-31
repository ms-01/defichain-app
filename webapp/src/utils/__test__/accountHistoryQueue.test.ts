import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import axios from 'axios';
import RpcClient, { invalidateWalletCaches } from '../rpc-client';
import lruCache from '../lruCache';
import {
  cancelPendingHistoryQueries,
  enqueueHistoryRpc,
  fetchOwnedHistoryAddresses,
  getHistoryQueueStats,
  getMergedAccountHistory,
  getMergedAccountHistoryCount,
  isHistoryCancelledError,
  resetHistoryQueueForTests,
  resetHistoryShutdownState,
  wasExternalSendScanTruncated,
  AccountHistoryRpcClient,
} from '../accountHistoryQueue';

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('accountHistoryQueue', () => {
  beforeEach(() => {
    resetHistoryQueueForTests();
    lruCache.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('serializes concurrent history RPC calls with max concurrency 1', async () => {
    let active = 0;
    let maxActive = 0;

    const runTask = (id: string, ms: number) => async () => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      await delay(ms);
      active -= 1;
      return id;
    };

    const results = await Promise.all([
      enqueueHistoryRpc('k1', runTask('r1', 20)),
      enqueueHistoryRpc('k2', runTask('r2', 15)),
      enqueueHistoryRpc('k3', runTask('r3', 10)),
    ]);

    expect(results).toEqual(['r1', 'r2', 'r3']);
    expect(maxActive).toBe(1);
    expect(getHistoryQueueStats()).toEqual({
      active: 0,
      queued: 0,
      inFlightKeys: 0,
      shutdownRequested: false,
    });
  });

  it('coalesces duplicate in-flight keys onto one RPC call', async () => {
    const rpcFn = vi.fn(async () => {
      await delay(20);
      return 'ok';
    });

    const [a, b, c] = await Promise.all([
      enqueueHistoryRpc('same-key', rpcFn),
      enqueueHistoryRpc('same-key', rpcFn),
      enqueueHistoryRpc('same-key', rpcFn),
    ]);

    expect([a, b, c]).toEqual(['ok', 'ok', 'ok']);
    expect(rpcFn).toHaveBeenCalledTimes(1);
  });

  it('cancels queued tasks and rejects new dispatches on shutdown', async () => {
    const first = enqueueHistoryRpc('k1', async () => {
      await delay(30);
      return 'first';
    });
    const secondFn = vi.fn(async () => 'second');
    const second = enqueueHistoryRpc('k2', secondFn);

    cancelPendingHistoryQueries(true);

    await expect(second).rejects.toSatisfy((err: any) =>
      isHistoryCancelledError(err)
    );
    expect(secondFn).not.toHaveBeenCalled();

    const thirdFn = vi.fn(async () => 'third');
    await expect(enqueueHistoryRpc('k3', thirdFn)).rejects.toSatisfy(
      (err: any) => isHistoryCancelledError(err)
    );
    expect(thirdFn).not.toHaveBeenCalled();

    await expect(first).resolves.toBe('first');
  });

  it('allows new queries after cancelPendingHistoryQueries(false) and after resetHistoryShutdownState()', async () => {
    cancelPendingHistoryQueries(false);
    expect(getHistoryQueueStats().shutdownRequested).toBe(false);
    await expect(
      enqueueHistoryRpc('restart-ok', async () => 'restarted')
    ).resolves.toBe('restarted');

    cancelPendingHistoryQueries(true);
    expect(getHistoryQueueStats().shutdownRequested).toBe(true);

    resetHistoryShutdownState();
    expect(getHistoryQueueStats().shutdownRequested).toBe(false);
    await expect(
      enqueueHistoryRpc('after-reset', async () => 'recovered')
    ).resolves.toBe('recovered');
  });

  it('returns empty array and zero count immediately for empty wallet without calling history RPCs', async () => {
    const rpcClient: AccountHistoryRpcClient = {
      getBestBlockHash: vi.fn(async () => 'hash1'),
      getListAccountHistory: vi.fn(async () => []),
      accountHistoryCount: vi.fn(async () => '0'),
    };

    const history = await getMergedAccountHistory(
      rpcClient,
      { limit: 10, no_rewards: true, token: '' },
      []
    );
    const count = await getMergedAccountHistoryCount(rpcClient, true, '', []);

    expect(history).toEqual([]);
    expect(count).toBe(0);
    expect(rpcClient.getListAccountHistory).not.toHaveBeenCalled();
    expect(rpcClient.accountHistoryCount).not.toHaveBeenCalled();
  });

  it('queries each owned address individually, merges/deduplicates/sorts history, and sums counts', async () => {
    const seenOwnersHistory: string[] = [];
    const seenOwnersCount: string[] = [];

    const rpcClient: AccountHistoryRpcClient = {
      getBestBlockHash: vi.fn(async () => 'tiphash'),
      getListAccountHistory: vi.fn(async ({ owner }) => {
        seenOwnersHistory.push(owner);
        if (owner === 'addr1') {
          return [
            {
              txid: 'tx-shared',
              owner: 'addr1',
              blockHeight: 100,
              txn: 1,
              type: 'send',
            },
            {
              txid: 'tx-old',
              owner: 'addr1',
              blockHeight: 50,
              txn: 0,
              type: 'receive',
            },
          ];
        }
        return [
          {
            txid: 'tx-shared',
            owner: 'addr1',
            blockHeight: 100,
            txn: 1,
            type: 'send',
          },
          {
            txid: 'tx-new',
            owner: 'addr2',
            blockHeight: 120,
            txn: 2,
            type: 'receive',
          },
        ];
      }),
      accountHistoryCount: vi.fn(async (_noRewards, _token, owner) => {
        seenOwnersCount.push(owner);
        return owner === 'addr1' ? '2' : '3';
      }),
    };

    const history = await getMergedAccountHistory(
      rpcClient,
      { limit: 2, no_rewards: true, token: 'DFI' },
      ['addr1', 'addr2', 'mine', 'all', 'addr1']
    );
    const count = await getMergedAccountHistoryCount(
      rpcClient,
      true,
      'DFI',
      ['addr1', 'addr2', 'mine', 'all', 'addr1']
    );

    expect(seenOwnersHistory).toEqual(['addr1', 'addr2']);
    expect(seenOwnersCount).toEqual(['addr1', 'addr2']);
    expect(history.map((h) => h.txid)).toEqual(['tx-new', 'tx-shared']);
    expect(count).toBe(5);
  });

  it('stops iterating further addresses when caller cancels', async () => {
    let cancelled = false;
    const rpcClient: AccountHistoryRpcClient = {
      getBestBlockHash: vi.fn(async () => 'tiphash'),
      getListAccountHistory: vi.fn(async ({ owner }) => {
        cancelled = true;
        return [{ txid: `tx-${owner}`, owner, blockHeight: 10, txn: 0, type: 'send' }];
      }),
      accountHistoryCount: vi.fn(async () => '1'),
    };

    await expect(
      getMergedAccountHistory(
        rpcClient,
        { limit: 10, no_rewards: true, token: '' },
        ['addr1', 'addr2'],
        () => cancelled
      )
    ).rejects.toSatisfy((err: any) => isHistoryCancelledError(err));

    expect(rpcClient.getListAccountHistory).toHaveBeenCalledTimes(1);
  });

  it('collects unique owned addresses across paymentRequests, listreceivedbyaddress, and listAccounts', async () => {
    const rpcClient: AccountHistoryRpcClient = {
      getListAccountHistory: vi.fn(async () => []),
      accountHistoryCount: vi.fn(async () => '0'),
      getListreceivedAddress: vi.fn(async () => [
        { address: 'addr-recv' },
        { address: 'addr-pr' },
      ]),
      listAccounts: vi
        .fn()
        .mockResolvedValueOnce([
          {
            key: 'k1',
            owner: { addresses: ['addr-acct', 'mine'] },
          },
        ])
        .mockResolvedValueOnce([]),
    };

    const addresses = await fetchOwnedHistoryAddresses(rpcClient, [
      { address: 'addr-pr' },
      { address: 'all' },
      { address: '' },
    ]);

    expect(rpcClient.getListreceivedAddress).toHaveBeenCalledWith(0, true);
    expect(rpcClient.listAccounts).toHaveBeenCalledTimes(2);
    expect(addresses.sort()).toEqual(['addr-acct', 'addr-pr', 'addr-recv']);
  });

  it('includes confirmed external outgoing DFI payments from listtransactions without duplicating self-sends', async () => {
    const rpcClient: AccountHistoryRpcClient = {
      getBestBlockHash: vi.fn(async () => 'tip-ext'),
      getLatestSyncedBlock: vi.fn(async () => 200),
      getListAccountHistory: vi.fn(async ({ owner }) => [
        {
          txid: 'tx-self-send',
          owner,
          blockHeight: 195,
          blockHash: 'hash-195',
          blockTime: 1700000100,
          txn: 1,
          type: 'sent',
          amounts: ['-1.00000000@DFI'],
        },
      ]),
      accountHistoryCount: vi.fn(async () => '1'),
      listWalletTransactions: vi.fn(async () => [
        // External confirmed send (should be included)
        {
          address: 'ext-addr-1',
          category: 'send',
          amount: -5.25,
          vout: 0,
          confirmations: 2, // height = 200 - 2 + 1 = 199
          blockhash: 'hash-199',
          blockindex: 3,
          blocktime: 1700000200,
          txid: 'tx-ext-send',
        },
        // Self-send to owned address (already returned by listaccounthistory -> must not duplicate)
        {
          address: 'own-addr-1',
          category: 'send',
          amount: -1,
          vout: 0,
          confirmations: 6,
          blockhash: 'hash-195',
          blockindex: 1,
          blocktime: 1700000100,
          txid: 'tx-self-send',
        },
        // Unconfirmed external send (confirmations = 0 -> included as pending at top)
        {
          address: 'ext-addr-unconf',
          category: 'send',
          amount: -2,
          vout: 0,
          confirmations: 0,
          time: 1700000300,
          txid: 'tx-unconf',
        },
        // Conflicted send (confirmations < 0 -> skipped)
        {
          address: 'ext-addr-conflict',
          category: 'send',
          amount: -4,
          vout: 0,
          confirmations: -1,
          txid: 'tx-conflict',
        },
        // Abandoned external send (skipped)
        {
          address: 'ext-addr-abandoned',
          category: 'send',
          amount: -3,
          vout: 0,
          confirmations: 5,
          abandoned: true,
          txid: 'tx-abandoned',
        },
        // Receive entry (ignored by outgoing helper)
        {
          address: 'own-addr-1',
          category: 'receive',
          amount: 10,
          vout: 1,
          confirmations: 10,
          blockhash: 'hash-191',
          blockindex: 0,
          blocktime: 1700000050,
          txid: 'tx-recv',
        },
      ]),
    };

    const history = await getMergedAccountHistory(
      rpcClient,
      { limit: 10, no_rewards: true, token: '' },
      ['own-addr-1']
    );
    const count = await getMergedAccountHistoryCount(
      rpcClient,
      true,
      '',
      ['own-addr-1']
    );

    expect(count).toBe(3);
    expect(history).toHaveLength(3);
    expect(history[0]).toEqual({
      owner: 'ext-addr-unconf',
      blockHeight: 0,
      blockHash: '',
      blockTime: 1700000300,
      type: 'sent',
      txn: 0,
      txid: 'tx-unconf',
      vout: 0,
      confirmations: 0,
      isPending: true,
      notInMempool: false,
      amounts: ['-2.00000000@DFI'],
    });
    expect(history[1]).toEqual({
      owner: 'ext-addr-1',
      blockHeight: 199,
      blockHash: 'hash-199',
      blockTime: 1700000200,
      type: 'sent',
      txn: 3,
      txid: 'tx-ext-send',
      vout: 0,
      amounts: ['-5.25000000@DFI'],
    });
    expect(history[2].txid).toBe('tx-self-send');
  });

  it('respects token filter (non-DFI skips listtransactions) and blockHeight pagination for external sends', async () => {
    const listWalletTransactions = vi.fn(async () => [
      {
        address: 'ext-newer',
        category: 'send',
        amount: -4,
        vout: 0,
        confirmations: 1, // height 200
        blockhash: 'h200',
        blockindex: 1,
        blocktime: 1700000300,
        txid: 'tx-200',
      },
      {
        address: 'ext-older',
        category: 'send',
        amount: -1.5,
        vout: 1,
        confirmations: 11, // height 190
        blockhash: 'h190',
        blockindex: 2,
        blocktime: 1700000100,
        txid: 'tx-190',
      },
    ]);
    const rpcClient: AccountHistoryRpcClient = {
      getBestBlockHash: vi.fn(async () => 'tip-filter'),
      getLatestSyncedBlock: vi.fn(async () => 200),
      getListAccountHistory: vi.fn(async () => []),
      accountHistoryCount: vi.fn(async () => '0'),
      listWalletTransactions,
    };

    // Non-DFI token must NOT query listWalletTransactions
    const dbtcHistory = await getMergedAccountHistory(
      rpcClient,
      { limit: 10, no_rewards: true, token: 'dBTC' },
      ['own-addr-1']
    );
    const dbtcCount = await getMergedAccountHistoryCount(
      rpcClient,
      true,
      'dBTC',
      ['own-addr-1']
    );
    expect(dbtcHistory).toEqual([]);
    expect(dbtcCount).toBe(0);
    expect(listWalletTransactions).not.toHaveBeenCalled();

    // DFI query with blockHeight = 195 excludes height 200 and includes height 190
    const pagedHistory = await getMergedAccountHistory(
      rpcClient,
      { limit: 10, no_rewards: true, token: 'DFI', blockHeight: 195 },
      ['own-addr-1']
    );
    expect(pagedHistory).toHaveLength(1);
    expect(pagedHistory[0].txid).toBe('tx-190');
    expect(pagedHistory[0].blockHeight).toBe(190);
  });

  it('preserves multiple outputs of the same transaction without collapsing rows', async () => {
    const rpcClient: AccountHistoryRpcClient = {
      getBestBlockHash: vi.fn(async () => 'tip-multi'),
      getLatestSyncedBlock: vi.fn(async () => 300),
      getListAccountHistory: vi.fn(async ({ owner }) => [
        // Two outputs in same tx to same owner with different amounts
        {
          txid: 'tx-multi-own',
          owner,
          blockHeight: 290,
          txn: 1,
          type: 'receive',
          amounts: ['1.00000000@DFI'],
        },
        {
          txid: 'tx-multi-own',
          owner,
          blockHeight: 290,
          txn: 1,
          type: 'receive',
          amounts: ['2.00000000@DFI'],
        },
        // Two outputs in same tx to same owner with identical amounts
        {
          txid: 'tx-multi-same-amt',
          owner,
          blockHeight: 289,
          txn: 1,
          type: 'receive',
          amounts: ['0.50000000@DFI'],
        },
        {
          txid: 'tx-multi-same-amt',
          owner,
          blockHeight: 289,
          txn: 1,
          type: 'receive',
          amounts: ['0.50000000@DFI'],
        },
      ]),
      accountHistoryCount: vi.fn(async () => '4'),
      listWalletTransactions: vi.fn(async () => [
        // sendmany with two outputs to the same external address
        {
          address: 'ext-multi',
          category: 'send',
          amount: -3,
          vout: 0,
          confirmations: 1,
          blockhash: 'h300',
          blockindex: 2,
          blocktime: 1700000500,
          txid: 'tx-sendmany',
        },
        {
          address: 'ext-multi',
          category: 'send',
          amount: -3,
          vout: 1,
          confirmations: 1,
          blockhash: 'h300',
          blockindex: 2,
          blocktime: 1700000500,
          txid: 'tx-sendmany',
        },
      ]),
    };

    const history = await getMergedAccountHistory(
      rpcClient,
      { limit: 20, no_rewards: true, token: '' },
      ['own-addr-1']
    );
    const count = await getMergedAccountHistoryCount(
      rpcClient,
      true,
      '',
      ['own-addr-1']
    );

    expect(count).toBe(6);
    expect(history).toHaveLength(6);
    expect(history.filter((r) => r.txid === 'tx-sendmany')).toHaveLength(2);
    expect(history.filter((r) => r.txid === 'tx-multi-own')).toHaveLength(2);
    expect(history.filter((r) => r.txid === 'tx-multi-same-amt')).toHaveLength(2);
  });

  it('integrates cleanly with RpcClient methods (getBestBlockHash, getLatestSyncedBlock, listWalletTransactions)', async () => {
    const mockPost = vi.fn(async (_path: string, body: any) => {
      switch (body.method) {
        case 'getbestblockhash':
          return { data: { result: 'best-hash-real' } };
        case 'getblockcount':
          return { data: { result: 500 } };
        case 'listaccounthistory':
          return { data: { result: [] } };
        case 'accounthistorycount':
          return { data: { result: 0 } };
        case 'listtransactions':
          return {
            data: {
              result: [
                {
                  address: 'bcrt1qexternalrecipient',
                  category: 'send',
                  amount: -0.00000001,
                  vout: 0,
                  confirmations: 1,
                  blockhash: 'best-hash-real',
                  blockindex: 1,
                  blocktime: 1700001000,
                  txid: 'tx-real-client-send',
                },
              ],
            },
          };
        default:
          throw new Error(`Unexpected RPC method: ${body.method}`);
      }
    });
    vi.spyOn(axios, 'create').mockReturnValue({ post: mockPost } as any);

    const rpcClient = new RpcClient();
    const history = await getMergedAccountHistory(
      rpcClient,
      { limit: 10, no_rewards: true, token: '' },
      ['bcrt1qownaddress']
    );
    const count = await getMergedAccountHistoryCount(
      rpcClient,
      true,
      '',
      ['bcrt1qownaddress']
    );

    expect(count).toBe(1);
    expect(history).toHaveLength(1);
    expect(history[0].txid).toBe('tx-real-client-send');
    expect(history[0].blockHeight).toBe(500);
    expect(history[0].amounts).toEqual(['-0.00000001@DFI']);
    expect(history[0].type).toBe('sent');
  });

  it('scans past 5,000 wallet entries so older external sends are not lost behind masternode rewards (H1)', async () => {
    const totalEntries = 5204;
    const allWalletTxns: any[] = [];
    // 5,201 masternode reward entries first (newest), then 3 older external sends
    for (let i = 0; i < totalEntries - 3; i++) {
      allWalletTxns.push({
        address: 'own-mn-addr',
        category: 'generate',
        amount: 50,
        vout: 0,
        confirmations: i + 1,
        blockhash: `h-mn-${i}`,
        blockindex: 0,
        blocktime: 1700100000 - i * 30,
        txid: `tx-mn-${i}`,
      });
    }
    for (let i = 0; i < 3; i++) {
      allWalletTxns.push({
        address: `ext-old-${i}`,
        category: 'send',
        amount: -(1 + i),
        vout: 0,
        confirmations: totalEntries - 2 + i,
        blockhash: `h-ext-${i}`,
        blockindex: 1,
        blocktime: 1700000000 - i * 60,
        txid: `tx-old-ext-${i}`,
      });
    }

    const rpcClient: AccountHistoryRpcClient = {
      getBestBlockHash: vi.fn(async () => 'tip-5204'),
      getLatestSyncedBlock: vi.fn(async () => 10000),
      getListAccountHistory: vi.fn(async () => []),
      accountHistoryCount: vi.fn(async () => '0'),
      listWalletTransactions: vi.fn(async (count: number, skip: number) =>
        allWalletTxns.slice(skip, skip + count)
      ),
    };

    const history = await getMergedAccountHistory(
      rpcClient,
      { limit: 100, no_rewards: true, token: 'DFI' },
      ['own-mn-addr']
    );
    const count = await getMergedAccountHistoryCount(
      rpcClient,
      true,
      'DFI',
      ['own-mn-addr']
    );

    expect(wasExternalSendScanTruncated()).toBe(false);
    expect(count).toBe(3);
    expect(history.map((h) => h.txid)).toEqual([
      'tx-old-ext-0',
      'tx-old-ext-1',
      'tx-old-ext-2',
    ]);
  });

  it('paginates with offset across same-block entries without dropping or duplicating rows (H2)', async () => {
    // 23 total entries in descending (blockHeight, txn) order as returned by defid:
    // 8 at height 600, 10 at height 500 (split across page 1 and page 2!), 5 at height 400
    const rows: any[] = [];
    for (let i = 0; i < 8; i++) {
      rows.push({
        txid: `tx-600-${i}`,
        owner: 'own-addr',
        blockHeight: 600,
        txn: 8 - i,
        type: 'receive',
        amounts: ['1.00000000@DFI'],
      });
    }
    for (let i = 0; i < 10; i++) {
      rows.push({
        txid: `tx-500-${i}`,
        owner: 'own-addr',
        blockHeight: 500,
        txn: 10 - i,
        type: 'receive',
        amounts: ['2.00000000@DFI'],
      });
    }
    for (let i = 0; i < 5; i++) {
      rows.push({
        txid: `tx-400-${i}`,
        owner: 'own-addr',
        blockHeight: 400,
        txn: 5 - i,
        type: 'receive',
        amounts: ['3.00000000@DFI'],
      });
    }

    const rpcClient: AccountHistoryRpcClient = {
      getBestBlockHash: vi.fn(async () => 'tip-paging'),
      getListAccountHistory: vi.fn(async ({ limit }) =>
        rows.slice(0, limit ?? rows.length)
      ),
      accountHistoryCount: vi.fn(async () => String(rows.length)),
    };

    const page1 = await getMergedAccountHistory(
      rpcClient,
      { limit: 10, offset: 0, no_rewards: true, token: 'DFI' },
      ['own-addr']
    );
    const page2 = await getMergedAccountHistory(
      rpcClient,
      { limit: 10, offset: 10, no_rewards: true, token: 'DFI' },
      ['own-addr']
    );
    const page3 = await getMergedAccountHistory(
      rpcClient,
      { limit: 10, offset: 20, no_rewards: true, token: 'DFI' },
      ['own-addr']
    );

    expect(page1).toHaveLength(10);
    expect(page2).toHaveLength(10);
    expect(page3).toHaveLength(3);

    const allIds = [...page1, ...page2, ...page3].map((r) => r.txid);
    expect(new Set(allIds).size).toBe(23);
  });

  it('includes addressless non-zero send fees (e.g. 10 DFI masternode creation fee) while skipping 0-DFI metadata outputs (H3)', async () => {
    const rpcClient: AccountHistoryRpcClient = {
      getBestBlockHash: vi.fn(async () => 'tip-mn-fee'),
      getLatestSyncedBlock: vi.fn(async () => 400),
      getListAccountHistory: vi.fn(async () => []),
      accountHistoryCount: vi.fn(async () => '0'),
      listWalletTransactions: vi.fn(async () => [
        // 10 DFI masternode creation fee OP_RETURN output (no address field)
        {
          category: 'send',
          amount: -10,
          vout: 0,
          confirmations: 5,
          blockhash: 'h-396',
          blockindex: 1,
          blocktime: 1700002000,
          txid: 'tx-create-mn-fee',
        },
        // 0-DFI OP_RETURN metadata output (e.g. vote / updatevault -> must be skipped)
        {
          category: 'send',
          amount: 0,
          vout: 0,
          confirmations: 3,
          blockhash: 'h-398',
          blockindex: 1,
          blocktime: 1700002060,
          txid: 'tx-zero-opreturn',
        },
      ]),
    };

    const history = await getMergedAccountHistory(
      rpcClient,
      { limit: 10, no_rewards: true, token: '' },
      ['own-addr-1']
    );
    const count = await getMergedAccountHistoryCount(
      rpcClient,
      true,
      '',
      ['own-addr-1']
    );

    expect(count).toBe(1);
    expect(history).toHaveLength(1);
    expect(history[0]).toEqual({
      owner: '',
      blockHeight: 396,
      blockHash: 'h-396',
      blockTime: 1700002000,
      type: 'sent',
      txn: 1,
      txid: 'tx-create-mn-fee',
      vout: 0,
      amounts: ['-10.00000000@DFI'],
    });
  });

  it('invalidates cached balance, pending balance, and outgoing tx history after sendToAddress without waiting for next block (S1)', async () => {
    let balance = 100;
    let pending = 0;
    let listTxns: any[] = [];

    const mockPost = vi.fn(async (_path: string, body: any) => {
      switch (body.method) {
        case 'getbestblockhash':
          return { data: { result: 'same-block-hash' } };
        case 'getblockcount':
          return { data: { result: 500 } };
        case 'getbalance':
          return { data: { result: balance } };
        case 'getbalances':
          return { data: { result: { mine: { untrusted_pending: pending, trusted: balance, immature: 0 } } } };
        case 'listunspent':
          return { data: { result: [] } };
        case 'sendtoaddress':
          balance = 89.9999;
          pending = 0;
          listTxns = [
            {
              address: 'bcrt1qrecipient',
              category: 'send',
              amount: -10,
              vout: 0,
              confirmations: 0,
              time: 1700003000,
              txid: 'tx-pending-send',
            },
          ];
          return { data: { result: 'tx-pending-send' } };
        case 'listaccounthistory':
          return { data: { result: [] } };
        case 'listtransactions':
          return { data: { result: listTxns } };
        case 'getmempoolentry':
          return { data: { result: { vsize: 225 } } };
        default:
          throw new Error(`Unexpected RPC method: ${body.method}`);
      }
    });
    vi.spyOn(axios, 'create').mockReturnValue({ post: mockPost } as any);

    const rpcClient = new RpcClient();
    expect(await rpcClient.getBalance()).toBe(100);
    expect(
      await getMergedAccountHistory(
        rpcClient,
        { limit: 10, no_rewards: true, token: '' },
        ['bcrt1qown']
      )
    ).toHaveLength(0);

    // Send on the SAME bestBlockHash — cache must be invalidated immediately
    await rpcClient.sendToAddress('bcrt1qrecipient', new (await import('bignumber.js')).default('10'));
    invalidateWalletCaches();

    expect(await rpcClient.getBalance()).toBe(89.9999);
    const updatedHistory = await getMergedAccountHistory(
      rpcClient,
      { limit: 10, no_rewards: true, token: '' },
      ['bcrt1qown']
    );
    expect(updatedHistory).toHaveLength(1);
    expect(updatedHistory[0].txid).toBe('tx-pending-send');
    expect(updatedHistory[0].isPending).toBe(true);
    expect(updatedHistory[0].notInMempool).toBe(false);
  });

  it('flags 0-confirmation sends missing from mempool and clears them immediately after abandontransaction', async () => {
    const { default: RpcClient } = await import('../rpc-client');
    const { default: axios } = await import('axios');
    const { default: store } = await import('../../app/rootStore');
    const baseState = store.getState();
    vi.spyOn(store, 'getState').mockReturnValue({
      ...baseState,
      app: {
        ...baseState.app,
        activeNetwork: 'regtest',
        rpcConfig: {
          rpcuser: 'u',
          rpcpassword: 'p',
          rpcconnect: '127.0.0.1',
          regtest: { rpcport: 19554 },
        },
      },
    } as any);

    let balance = 498.99;
    let abandoned = false;
    const mockPost = vi.fn(async (_path: string, body: any) => {
      switch (body.method) {
        case 'getbestblockhash':
          return { data: { result: 'reset-tip-hash' } };
        case 'getblockcount':
          return { data: { result: 6564040 } };
        case 'getbalance':
          return { data: { result: balance } };
        case 'listaccounthistory':
          return { data: { result: [] } };
        case 'listtransactions':
          return {
            data: {
              result: [
                {
                  address: 'dExternalOldChain',
                  category: 'send',
                  amount: -100,
                  vout: 0,
                  confirmations: 0,
                  abandoned,
                  time: 1700004000,
                  txid: 'tx-old-chain-dropped',
                },
                {
                  address: 'dExternalActiveMempool',
                  category: 'send',
                  amount: -5,
                  vout: 0,
                  confirmations: 0,
                  abandoned: false,
                  time: 1700004100,
                  txid: 'tx-in-mempool',
                },
              ],
            },
          };
        case 'getmempoolentry': {
          const txid = body.params?.[0];
          if (txid === 'tx-old-chain-dropped') {
            const err: any = new Error('Request failed with status code 500');
            err.response = {
              data: {
                result: null,
                error: { code: -5, message: 'Transaction not in mempool' },
              },
            };
            throw err;
          }
          return { data: { result: { vsize: 220 } } };
        }
        case 'abandontransaction': {
          abandoned = true;
          balance = 847.99;
          return { data: { result: null, error: null } };
        }
        default:
          throw new Error(`Unexpected RPC method: ${body.method}`);
      }
    });
    vi.spyOn(axios, 'create').mockReturnValue({ post: mockPost } as any);

    const rpcClient = new RpcClient();
    expect(await rpcClient.getBalance()).toBe(498.99);

    const beforeAbandon = await getMergedAccountHistory(
      rpcClient,
      { limit: 10, no_rewards: true, token: '' },
      ['bcrt1qown']
    );
    expect(beforeAbandon).toHaveLength(2);
    const dropped = beforeAbandon.find(
      (row) => row.txid === 'tx-old-chain-dropped'
    );
    const livePending = beforeAbandon.find(
      (row) => row.txid === 'tx-in-mempool'
    );
    expect(dropped.isPending).toBe(true);
    expect(dropped.notInMempool).toBe(true);
    expect(livePending.isPending).toBe(true);
    expect(livePending.notInMempool).toBe(false);

    // Abandon on the SAME block hash — must invalidate wallet caches immediately
    await rpcClient.abandonTransaction('tx-old-chain-dropped');

    expect(await rpcClient.getBalance()).toBe(847.99);
    const afterAbandon = await getMergedAccountHistory(
      rpcClient,
      { limit: 10, no_rewards: true, token: '' },
      ['bcrt1qown']
    );
    expect(afterAbandon).toHaveLength(1);
    expect(afterAbandon[0].txid).toBe('tx-in-mempool');
    expect(afterAbandon[0].notInMempool).toBe(false);
  });
});
