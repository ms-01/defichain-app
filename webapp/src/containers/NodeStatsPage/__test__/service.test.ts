import { describe, expect, it, vi } from 'vitest';
import {
  computeBlockchainSyncPct,
  computeBlockTelemetry,
  computeNetworkRates,
  computePeerSummary,
  computePeerVersionBuckets,
  computeSyncBlocksPerMin,
  fetchNodeStatsTick,
  formatBytes,
  formatDurationShort,
  formatNodeSubversion,
  formatRateKBps,
  isModernPeerSubver,
} from '../service';
import {
  BlockTelemetryPoint,
  NodeStatsRpcClient,
  PeerStatsItem,
} from '../types';

describe('NodeStatsPage service analytics', () => {
  it('formats BIP-14 subversion strings into compact vX.Y.Z[.W][-pre] display format', () => {
    expect(formatNodeSubversion('/DeFiChain:4.2.7/')).toBe('v4.2.7');
    expect(formatNodeSubversion('/DeFiChain:4.2.6.1/')).toBe('v4.2.6.1');
    expect(formatNodeSubversion('/DeFiChain:4.2.7-beta9/')).toBe('v4.2.7-beta9');
    expect(formatNodeSubversion('/DeFiChain:4.2.7(custom)/')).toBe('v4.2.7');
    expect(formatNodeSubversion('4.2.7')).toBe('v4.2.7');
    expect(formatNodeSubversion('v4.2.7.1')).toBe('v4.2.7.1');
    expect(formatNodeSubversion('/OtherClient:1.0.0/')).toBe('OtherClient:1.0.0');
    expect(formatNodeSubversion('')).toBe('unknown');
  });

  it('detects modern v4.2.7+ vs legacy peer subversions accurately', () => {
    expect(isModernPeerSubver('/DeFiChain:4.2.7/')).toBe(true);
    expect(isModernPeerSubver('v4.2.7')).toBe(true);
    expect(isModernPeerSubver('/DeFiChain:4.2.8/')).toBe(true);
    expect(isModernPeerSubver('/DeFiChain:4.3.0/')).toBe(true);
    expect(isModernPeerSubver('/DeFiChain:5.0.0/')).toBe(true);
    expect(isModernPeerSubver('/DeFiChain:4.2.6.1/')).toBe(false);
    expect(isModernPeerSubver('v4.2.6.1')).toBe(false);
    expect(isModernPeerSubver('/DeFiChain:4.2.5/')).toBe(false);
    expect(isModernPeerSubver('/DeFiChain:3.2.10/')).toBe(false);
    expect(isModernPeerSubver('')).toBe(false);
  });

  it('computes non-negative RX/TX KB/s rates and handles resets / zero dt', () => {
    expect(computeNetworkRates(null, null)).toEqual({ rxKBps: 0, txKBps: 0 });
    expect(
      computeNetworkRates(
        { totalbytesrecv: 10240, totalbytessent: 5120, timemillis: 10000 },
        { totalbytesrecv: 20480, totalbytessent: 7680, timemillis: 15000 }
      )
    ).toEqual({ rxKBps: 2, txKBps: 0.5 });

    // Counter reset (curr < prev) clamps to 0
    expect(
      computeNetworkRates(
        { totalbytesrecv: 50000, totalbytessent: 50000, timemillis: 10000 },
        { totalbytesrecv: 1000, totalbytessent: 500, timemillis: 15000 }
      )
    ).toEqual({ rxKBps: 0, txKBps: 0 });

    // Identical timestamps return 0
    expect(
      computeNetworkRates(
        { totalbytesrecv: 1000, totalbytessent: 1000, timemillis: 10000 },
        { totalbytesrecv: 2000, totalbytessent: 2000, timemillis: 10000 }
      )
    ).toEqual({ rxKBps: 0, txKBps: 0 });
  });

  it('computes sync blocks/min accurately', () => {
    expect(computeSyncBlocksPerMin(100, 0, 130, 30000)).toBe(60);
    expect(computeSyncBlocksPerMin(100, 0, 100, 30000)).toBe(0);
    expect(computeSyncBlocksPerMin(null, null, 100, 30000)).toBe(0);
  });

  it('reports 100% sync when tip is reached even if verificationprogress lags below 100% (Minor #3)', () => {
    expect(
      computeBlockchainSyncPct({
        chain: 'main',
        blocks: 6699067,
        headers: 6699067,
        verificationprogress: 0.9784,
        size_on_disk: 100,
        pruned: false,
        initialblockdownload: false,
      })
    ).toBe(100);

    // During IBD while behind headers, reports accurate block height percentage capped at 99.99%
    expect(
      computeBlockchainSyncPct({
        chain: 'main',
        blocks: 5000000,
        headers: 6699067,
        verificationprogress: 0.72,
        size_on_disk: 100,
        pruned: false,
        initialblockdownload: true,
      })
    ).toBeCloseTo((5000000 / 6699067) * 100, 4);

    expect(computeBlockchainSyncPct(null)).toBe(0);
  });

  it('aggregates peer version buckets and summary stats (median ping, inbound/outbound)', () => {
    const peers: PeerStatsItem[] = [
      {
        id: 1,
        addr: '1.2.3.4:8555',
        subver: '/DeFiChain:4.2.7/',
        version: 70030,
        inbound: false,
        synced_blocks: 1000,
        synced_headers: 1000,
        pingtime: 0.02,
        bytesrecv: 2000,
        bytessent: 1000,
        conntime: 1700000000,
      },
      {
        id: 2,
        addr: '5.6.7.8:8555',
        subver: '/DeFiChain:4.2.7/',
        version: 70030,
        inbound: true,
        synced_blocks: 1000,
        synced_headers: 1000,
        pingtime: 0.08,
        bytesrecv: 4000,
        bytessent: 3000,
        conntime: 1700000010,
      },
      {
        id: 3,
        addr: '9.9.9.9:8555',
        subver: '/DeFiChain:4.2.5/',
        version: 70029,
        inbound: false,
        synced_blocks: 990,
        synced_headers: 990,
        pingtime: 0.04,
        bytesrecv: 1000,
        bytessent: 500,
        conntime: 1700000020,
      },
    ];

    const buckets = computePeerVersionBuckets(peers);
    expect(buckets).toHaveLength(2);
    expect(buckets[0]).toMatchObject({
      subver: 'v4.2.7',
      count: 2,
      isModern: true,
    });
    expect(buckets[0].sharePct).toBeCloseTo(66.666, 2);
    expect(buckets[1]).toMatchObject({
      subver: 'v4.2.5',
      count: 1,
      isModern: false,
    });

    const summary = computePeerSummary(peers);
    expect(summary).toEqual({
      total: 3,
      inbound: 1,
      outbound: 2,
      medianPingMs: 40,
      totalRecvBytes: 7000,
      totalSentBytes: 4500,
    });
  });

  it('computes block intervals, average block time, size, and tx/block', () => {
    const blocks: BlockTelemetryPoint[] = [
      { height: 100, hash: 'h100', time: 1000, size: 2048, nTx: 4 },
      { height: 101, hash: 'h101', time: 1025, size: 4096, nTx: 8 },
      { height: 102, hash: 'h102', time: 1060, size: 6144, nTx: 12 },
    ];
    const tel = computeBlockTelemetry(blocks);
    expect(tel.points).toHaveLength(3);
    expect(tel.points[1].intervalSec).toBe(25);
    expect(tel.points[2].intervalSec).toBe(35);
    expect(tel.avgBlockTimeSec).toBe(30);
    expect(tel.avgSizeKb).toBe(4);
    expect(tel.avgTxPerBlock).toBe(8);
  });

  it('formats bytes, transfer rates, and durations readably', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.00 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.00 MB');
    expect(formatRateKBps(0)).toBe('0.0 KB/s');
    expect(formatRateKBps(12.34)).toBe('12.3 KB/s');
    expect(formatRateKBps(2048)).toBe('2.00 MB/s');
    expect(formatDurationShort(45)).toBe('45s');
    expect(formatDurationShort(125)).toBe('2m');
    expect(formatDurationShort(3700)).toBe('1h 1m');
    expect(formatDurationShort(90000)).toBe('1d 1h');
  });

  it('caches recent block summaries incrementally and avoids re-fetching known heights', async () => {
    const getBlockHash = vi.fn(async (h: number) => `hash-${h}`);
    const getBlockSummary = vi.fn(async (hash: string) => {
      const h = Number(hash.replace('hash-', ''));
      return { height: h, hash, time: 1000 + h * 30, size: 2048, nTx: 5 };
    });

    let tip = 102;
    const rpcClient: NodeStatsRpcClient = {
      getBlockChainInfo: vi.fn(async () => ({
        chain: 'main',
        blocks: tip,
        headers: tip,
        verificationprogress: 1,
        size_on_disk: 1024 * 1024,
        pruned: false,
        bestblockhash: `hash-${tip}`,
      })),
      getNetworkInfo: vi.fn(async () => ({
        version: 4020700,
        subversion: '/DeFiChain:4.2.7/',
        protocolversion: 70030,
        connections: 2,
      })),
      getNetTotals: vi.fn(async () => ({
        totalbytesrecv: 10000,
        totalbytessent: 5000,
        timemillis: 1700000000000,
      })),
      getMempoolInfo: vi.fn(async () => ({
        size: 3,
        bytes: 900,
        usage: 4096,
        maxmempool: 300000000,
        mempoolminfee: 0.00001,
      })),
      getRawPeerInfo: vi.fn(async () => []),
      getBlockHash,
      getBlockSummary,
    };

    const cache = new Map<number, BlockTelemetryPoint>();
    const tick1 = await fetchNodeStatsTick(rpcClient, cache, () => false, 3);
    expect(tick1.recentBlocks.map((b) => b.height)).toEqual([100, 101, 102]);
    expect(getBlockHash).toHaveBeenCalledTimes(3);

    // Advance tip by 1 block -> only height 103 should be fetched!
    tip = 103;
    const tick2 = await fetchNodeStatsTick(rpcClient, cache, () => false, 3);
    expect(tick2.recentBlocks.map((b) => b.height)).toEqual([101, 102, 103]);
    expect(getBlockHash).toHaveBeenCalledTimes(4);
    expect(getBlockHash).toHaveBeenLastCalledWith(103);
    // Pruned height 100 from cache
    expect(cache.has(100)).toBe(false);
  });

  it('degrades gracefully when some RPCs fail and reports error when all core RPCs fail', async () => {
    const partialClient: NodeStatsRpcClient = {
      getBlockChainInfo: vi.fn(async () => ({
        chain: 'regtest',
        blocks: 2,
        headers: 2,
        verificationprogress: 1,
        size_on_disk: 5000,
        pruned: false,
      })),
      getNetworkInfo: vi.fn().mockRejectedValue(new Error('disabled')),
      getNetTotals: vi.fn().mockRejectedValue(new Error('disabled')),
      getMempoolInfo: vi.fn().mockRejectedValue(new Error('disabled')),
      getRawPeerInfo: vi.fn().mockRejectedValue(new Error('disabled')),
      getBlockHash: vi.fn(async (h) => `h-${h}`),
      getBlockSummary: vi.fn(async (hash) => ({
        height: Number(hash.split('-')[1]),
        hash,
        time: 1000,
        size: 1024,
        nTx: 1,
      })),
    };

    const partial = await fetchNodeStatsTick(partialClient, new Map(), () => false, 5);
    expect(partial.error).toBeUndefined();
    expect(partial.blockchain?.blocks).toBe(2);
    expect(partial.peers).toEqual([]);

    const deadClient: NodeStatsRpcClient = {
      getBlockChainInfo: vi.fn().mockRejectedValue(new Error('ECONNREFUSED')),
      getNetworkInfo: vi.fn().mockRejectedValue(new Error('ECONNREFUSED')),
      getNetTotals: vi.fn().mockRejectedValue(new Error('ECONNREFUSED')),
      getMempoolInfo: vi.fn().mockRejectedValue(new Error('ECONNREFUSED')),
      getRawPeerInfo: vi.fn().mockRejectedValue(new Error('ECONNREFUSED')),
      getBlockHash: vi.fn(),
      getBlockSummary: vi.fn(),
    };

    const dead = await fetchNodeStatsTick(deadClient, new Map(), () => false, 5);
    expect(dead.error).toContain('ECONNREFUSED');
  });
});
