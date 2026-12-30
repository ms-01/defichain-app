export interface BlockchainStatsInfo {
  chain: string;
  blocks: number;
  headers: number;
  verificationprogress: number;
  size_on_disk: number;
  pruned: boolean;
  initialblockdownload?: boolean;
  bestblockhash?: string;
}

export interface NetworkStatsInfo {
  version: number;
  subversion: string;
  protocolversion: number;
  connections: number;
  networkactive?: boolean;
}

export interface NetTotalsInfo {
  totalbytesrecv: number;
  totalbytessent: number;
  timemillis: number;
}

export interface MempoolStatsInfo {
  loaded?: boolean;
  size: number;
  bytes: number;
  usage: number;
  maxmempool: number;
  mempoolminfee: number;
}

export interface PeerStatsItem {
  id: number;
  addr: string;
  subver: string;
  version: number;
  inbound: boolean;
  synced_blocks: number;
  synced_headers: number;
  pingtime?: number;
  bytesrecv: number;
  bytessent: number;
  conntime: number;
}

export interface PeerVersionBucket {
  subver: string;
  count: number;
  sharePct: number;
  isModern: boolean;
}

export interface PeerSummary {
  total: number;
  inbound: number;
  outbound: number;
  medianPingMs: number | null;
  totalRecvBytes: number;
  totalSentBytes: number;
}

export interface BlockTelemetryPoint {
  height: number;
  hash: string;
  time: number;
  size: number;
  nTx: number;
}

export interface BlockIntervalPoint {
  height: number;
  intervalSec: number;
  sizeKb: number;
  nTx: number;
}

export interface LiveSamplePoint {
  timestampMs: number;
  rxKBps: number;
  txKBps: number;
  mempoolTxs: number;
  mempoolUsageMb: number;
  blocksPerMin: number;
}

export interface NodeStatsTickResult {
  capturedAtMs: number;
  blockchain: BlockchainStatsInfo | null;
  network: NetworkStatsInfo | null;
  netTotals: NetTotalsInfo | null;
  mempool: MempoolStatsInfo | null;
  peers: PeerStatsItem[];
  recentBlocks: BlockTelemetryPoint[];
  error?: string;
}

export interface NodeStatsRpcClient {
  getBlockChainInfo: () => Promise<any>;
  getNetworkInfo: () => Promise<any>;
  getNetTotals: () => Promise<any>;
  getMempoolInfo: () => Promise<any>;
  getRawPeerInfo: () => Promise<any[]>;
  getBlockHash: (height: number) => Promise<string>;
  getBlockSummary: (blockHash: string) => Promise<BlockTelemetryPoint | null>;
}
