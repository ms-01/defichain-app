import RpcClient from '../../utils/rpc-client';
import {
  BlockchainStatsInfo,
  BlockIntervalPoint,
  BlockTelemetryPoint,
  MempoolStatsInfo,
  NetTotalsInfo,
  NetworkStatsInfo,
  NodeStatsRpcClient,
  NodeStatsTickResult,
  PeerStatsItem,
  PeerSummary,
  PeerVersionBucket,
} from './types';

export const RECENT_BLOCKS_WINDOW = 30;
export const MAX_LIVE_SAMPLES = 120;
export const TARGET_BLOCK_TIME_SEC = 30;

/**
 * Formats a BIP-14 peer/node subversion string (e.g. "/DeFiChain:4.2.7/",
 * "/DeFiChain:4.2.6.1/", "/DeFiChain:4.2.7-beta9/", "/DeFiChain:4.2.7(foo)/")
 * into the compact `vX.Y.Z[.W][-pre]` display format (`v4.2.7`, `v4.2.6.1`).
 * Non-DeFiChain clients have surrounding slashes stripped.
 */
export const formatNodeSubversion = (subver?: string): string => {
  const raw = (subver || '').trim();
  if (!raw) return 'unknown';
  const dfiMatch =
    /DeFiChain:\s*v?(\d+\.\d+\.\d+(?:\.\d+)?(?:-[0-9A-Za-z.-]+)?)/i.exec(raw);
  if (dfiMatch) {
    return `v${dfiMatch[1]}`;
  }
  const stripped = raw.replace(/^\/+|\/+$/g, '').trim();
  if (!stripped) return 'unknown';
  const plainVersion = /^v?(\d+\.\d+\.\d+(?:\.\d+)?(?:-[0-9A-Za-z.-]+)?)$/i.exec(
    stripped
  );
  if (plainVersion) {
    return `v${plainVersion[1]}`;
  }
  return stripped;
};

/**
 * Checks whether a peer subversion string (e.g. "/DeFiChain:4.2.7/" or "v4.2.7")
 * represents v4.2.7 or newer.
 */
export const isModernPeerSubver = (subver: string): boolean => {
  const match =
    /(?:DeFiChain:\s*|^)v?(\d+)\.(\d+)\.(\d+)/i.exec((subver || '').trim());
  if (!match) return false;
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  if (major !== 4) return major > 4;
  if (minor !== 2) return minor > 2;
  return patch >= 7;
};

/**
 * Computes non-negative RX/TX KB/s rates from two consecutive `getnettotals`
 * snapshots. Handles counter resets and zero/negative time deltas gracefully.
 */
export const computeNetworkRates = (
  prev: NetTotalsInfo | null,
  curr: NetTotalsInfo | null
): { rxKBps: number; txKBps: number } => {
  if (!prev || !curr) {
    return { rxKBps: 0, txKBps: 0 };
  }
  const dtSec = (curr.timemillis - prev.timemillis) / 1000;
  if (!Number.isFinite(dtSec) || dtSec <= 0) {
    return { rxKBps: 0, txKBps: 0 };
  }
  const dRecv = curr.totalbytesrecv - prev.totalbytesrecv;
  const dSent = curr.totalbytessent - prev.totalbytessent;
  return {
    rxKBps: dRecv > 0 ? dRecv / 1024 / dtSec : 0,
    txKBps: dSent > 0 ? dSent / 1024 / dtSec : 0,
  };
};

/**
 * Computes an accurate sync percentage for the Node & Network KPI card.
 *
 * `getblockchaininfo.verificationprogress` is an estimate derived from
 * hardcoded `chainTxData` and can stall below 100% (e.g. 97.84%) even when the
 * node has reached the tip (`blocks >= headers` and `initialblockdownload === false`).
 */
export const computeBlockchainSyncPct = (
  blockchain: BlockchainStatsInfo | null | undefined
): number => {
  if (!blockchain) {
    return 0;
  }
  const blocks = Number(blockchain.blocks ?? 0);
  const headers = Number(blockchain.headers ?? 0);
  const inIbd = blockchain.initialblockdownload === true;

  if (headers > 0) {
    if (blocks >= headers && !inIbd) {
      return 100;
    }
    const heightPct = (blocks / headers) * 100;
    if (Number.isFinite(heightPct)) {
      if (blocks >= headers) {
        return inIbd ? 99.99 : 100;
      }
      return Math.max(0, Math.min(99.99, heightPct));
    }
  }

  const vp = Number(blockchain.verificationprogress ?? 0) * 100;
  if (!Number.isFinite(vp) || vp <= 0) {
    return 0;
  }
  return Math.min(100, vp);
};

/**
 * Computes blocks/min sync speed between two consecutive `getblockchaininfo`
 * snapshots.
 */
export const computeSyncBlocksPerMin = (
  prevHeight: number | null,
  prevMs: number | null,
  currHeight: number | null,
  currMs: number
): number => {
  if (
    prevHeight === null ||
    prevMs === null ||
    currHeight === null ||
    currMs <= prevMs
  ) {
    return 0;
  }
  const deltaBlocks = currHeight - prevHeight;
  if (deltaBlocks <= 0) return 0;
  const dtMin = (currMs - prevMs) / 60000;
  return dtMin > 0 ? deltaBlocks / dtMin : 0;
};

/**
 * Aggregates peer subversions into sorted distribution buckets.
 */
export const computePeerVersionBuckets = (
  peers: PeerStatsItem[]
): PeerVersionBucket[] => {
  if (!Array.isArray(peers) || peers.length === 0) {
    return [];
  }
  const counts = new Map<string, number>();
  for (const peer of peers) {
    const label = formatNodeSubversion(peer?.subver);
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const total = peers.length;
  return Array.from(counts.entries())
    .map(([subver, count]) => ({
      subver,
      count,
      sharePct: (count / total) * 100,
      isModern: isModernPeerSubver(subver),
    }))
    .sort((a, b) => b.count - a.count || a.subver.localeCompare(b.subver));
};

/**
 * Summarizes connected peer counts, median ping (ms), and total traffic.
 */
export const computePeerSummary = (peers: PeerStatsItem[]): PeerSummary => {
  if (!Array.isArray(peers) || peers.length === 0) {
    return {
      total: 0,
      inbound: 0,
      outbound: 0,
      medianPingMs: null,
      totalRecvBytes: 0,
      totalSentBytes: 0,
    };
  }
  let inbound = 0;
  let outbound = 0;
  let totalRecvBytes = 0;
  let totalSentBytes = 0;
  const pingsMs: number[] = [];

  for (const p of peers) {
    if (p.inbound) inbound += 1;
    else outbound += 1;
    totalRecvBytes += Number(p.bytesrecv) || 0;
    totalSentBytes += Number(p.bytessent) || 0;
    if (typeof p.pingtime === 'number' && Number.isFinite(p.pingtime) && p.pingtime >= 0) {
      pingsMs.push(p.pingtime * 1000);
    }
  }

  pingsMs.sort((a, b) => a - b);
  let medianPingMs: number | null = null;
  if (pingsMs.length > 0) {
    const mid = Math.floor(pingsMs.length / 2);
    medianPingMs =
      pingsMs.length % 2 === 1
        ? pingsMs[mid]
        : (pingsMs[mid - 1] + pingsMs[mid]) / 2;
  }

  return {
    total: peers.length,
    inbound,
    outbound,
    medianPingMs,
    totalRecvBytes,
    totalSentBytes,
  };
};

/**
 * Converts sorted ascending recent block summaries into per-block interval,
 * size (KB), and tx-count telemetry points.
 */
export const computeBlockTelemetry = (
  blocks: BlockTelemetryPoint[]
): {
  points: BlockIntervalPoint[];
  avgBlockTimeSec: number | null;
  avgSizeKb: number | null;
  avgTxPerBlock: number | null;
} => {
  if (!Array.isArray(blocks) || blocks.length === 0) {
    return {
      points: [],
      avgBlockTimeSec: null,
      avgSizeKb: null,
      avgTxPerBlock: null,
    };
  }
  const sorted = [...blocks].sort((a, b) => a.height - b.height);
  const points: BlockIntervalPoint[] = [];
  let intervalSum = 0;
  let intervalCount = 0;
  let sizeSum = 0;
  let txSum = 0;

  for (let i = 0; i < sorted.length; i++) {
    const curr = sorted[i];
    const sizeKb = (Number(curr.size) || 0) / 1024;
    const nTx = Number(curr.nTx) || 0;
    sizeSum += sizeKb;
    txSum += nTx;

    if (i > 0) {
      const prev = sorted[i - 1];
      const heightDiff = curr.height - prev.height;
      const rawDiff = curr.time - prev.time;
      const intervalSec =
        heightDiff > 0 && rawDiff >= 0 ? rawDiff / heightDiff : 0;
      intervalSum += intervalSec;
      intervalCount += 1;
      points.push({
        height: curr.height,
        intervalSec,
        sizeKb,
        nTx,
      });
    } else {
      points.push({
        height: curr.height,
        intervalSec: TARGET_BLOCK_TIME_SEC,
        sizeKb,
        nTx,
      });
    }
  }

  return {
    points,
    avgBlockTimeSec: intervalCount > 0 ? intervalSum / intervalCount : null,
    avgSizeKb: sizeSum / sorted.length,
    avgTxPerBlock: txSum / sorted.length,
  };
};

export const formatBytes = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let val = bytes;
  let idx = 0;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return idx === 0 ? `${Math.round(val)} ${units[idx]}` : `${val.toFixed(2)} ${units[idx]}`;
};

export const formatRateKBps = (kbps: number): string => {
  if (!Number.isFinite(kbps) || kbps <= 0) return '0.0 KB/s';
  if (kbps >= 1024) {
    return `${(kbps / 1024).toFixed(2)} MB/s`;
  }
  return `${kbps.toFixed(1)} KB/s`;
};

export const formatDurationShort = (seconds: number): string => {
  if (!Number.isFinite(seconds) || seconds < 0) return '0s';
  const s = Math.floor(seconds);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m`;
  return `${s}s`;
};

const normalizePeers = (rawPeers: any[]): PeerStatsItem[] =>
  rawPeers
    .filter((p) => p && typeof p === 'object')
    .map((p, idx) => ({
      id: typeof p.id === 'number' ? p.id : idx,
      addr: String(p.addr ?? ''),
      subver: String(p.subver ?? ''),
      version: Number(p.version ?? 0),
      inbound: Boolean(p.inbound),
      synced_blocks: Number(p.synced_blocks ?? -1),
      synced_headers: Number(p.synced_headers ?? -1),
      pingtime: typeof p.pingtime === 'number' ? p.pingtime : undefined,
      bytesrecv: Number(p.bytesrecv ?? 0),
      bytessent: Number(p.bytessent ?? 0),
      conntime: Number(p.conntime ?? 0),
    }));

/**
 * Performs one lightweight, non-blocking telemetry tick using O(1) RAM RPCs
 * plus incremental cached block summaries for the most recent blocks.
 */
export const fetchNodeStatsTick = async (
  rpcClient: NodeStatsRpcClient = new RpcClient(),
  cachedBlocks: Map<number, BlockTelemetryPoint> = new Map(),
  isCancelled: () => boolean = () => false,
  blockWindow = RECENT_BLOCKS_WINDOW
): Promise<NodeStatsTickResult> => {
  const capturedAtMs = Date.now();
  if (isCancelled()) {
    return {
      capturedAtMs,
      blockchain: null,
      network: null,
      netTotals: null,
      mempool: null,
      peers: [],
      recentBlocks: [],
    };
  }

  const [bcRes, netRes, totalsRes, mempoolRes, peersRes] =
    await Promise.allSettled([
      rpcClient.getBlockChainInfo(),
      rpcClient.getNetworkInfo(),
      rpcClient.getNetTotals(),
      rpcClient.getMempoolInfo(),
      rpcClient.getRawPeerInfo(),
    ]);

  const blockchain: BlockchainStatsInfo | null =
    bcRes.status === 'fulfilled' && bcRes.value ? bcRes.value : null;
  const network: NetworkStatsInfo | null =
    netRes.status === 'fulfilled' && netRes.value ? netRes.value : null;
  const netTotals: NetTotalsInfo | null =
    totalsRes.status === 'fulfilled' && totalsRes.value ? totalsRes.value : null;
  const mempool: MempoolStatsInfo | null =
    mempoolRes.status === 'fulfilled' && mempoolRes.value
      ? mempoolRes.value
      : null;
  const peers: PeerStatsItem[] =
    peersRes.status === 'fulfilled' && Array.isArray(peersRes.value)
      ? normalizePeers(peersRes.value)
      : [];

  if (!blockchain && !network && !netTotals && !mempool) {
    const firstErr =
      bcRes.status === 'rejected'
        ? bcRes.reason
        : netRes.status === 'rejected'
        ? netRes.reason
        : null;
    return {
      capturedAtMs,
      blockchain: null,
      network: null,
      netTotals: null,
      mempool: null,
      peers: [],
      recentBlocks: [],
      error:
        firstErr?.message ??
        (typeof firstErr === 'string' ? firstErr : 'Node RPC unavailable'),
    };
  }

  const recentBlocks: BlockTelemetryPoint[] = [];
  if (blockchain && typeof blockchain.blocks === 'number' && blockchain.blocks > 0) {
    const tipHeight = blockchain.blocks;
    const minHeight = Math.max(1, tipHeight - blockWindow + 1);

    // Prune stale heights below window (or above tip after reorg/rewind)
    for (const h of Array.from(cachedBlocks.keys())) {
      if (h < minHeight || h > tipHeight) {
        cachedBlocks.delete(h);
      }
    }

    // Invalidate tip cache entry if bestblockhash changed (reorg safeguard)
    const cachedTip = cachedBlocks.get(tipHeight);
    if (
      cachedTip &&
      blockchain.bestblockhash &&
      cachedTip.hash !== blockchain.bestblockhash
    ) {
      cachedBlocks.clear();
    }

    // Fetch missing block summaries serially (abortable) so we never spike RPC load
    for (let h = minHeight; h <= tipHeight; h++) {
      if (isCancelled()) {
        break;
      }
      const existing = cachedBlocks.get(h);
      if (existing) {
        recentBlocks.push(existing);
        continue;
      }
      try {
        const hash = await rpcClient.getBlockHash(h);
        if (isCancelled()) break;
        const summary = await rpcClient.getBlockSummary(hash);
        if (summary) {
          cachedBlocks.set(h, summary);
          recentBlocks.push(summary);
        }
      } catch {
        // Skip failed block height without aborting the entire tick
      }
    }
  }

  return {
    capturedAtMs,
    blockchain,
    network,
    netTotals,
    mempool,
    peers,
    recentBlocks,
  };
};
