import { describe, it, expect, beforeEach, vi } from 'vitest';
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
  AccountHistoryRpcClient,
} from '../accountHistoryQueue';

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('accountHistoryQueue', () => {
  beforeEach(() => {
    resetHistoryQueueForTests();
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
});
