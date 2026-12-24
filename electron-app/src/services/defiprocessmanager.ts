import * as log from './electronLogger';
import * as fs from 'fs';
import * as http from 'http';
import * as net from 'net';
import * as path from 'path';
import { spawn } from 'child_process';
import {
  APP_DIR,
  NODE_FILE_NAME,
  NODE_FILE_PATH,
  NODE_LOG_FILE_NAME,
  CONFIG_FILE_NAME,
  PID_FILE_NAME,
  STOP_NODE_INTERVAL,
  REINDEX_ERROR_STRING,
  ACCOUNT_HISTORY_REINDEX_ERROR_STRING,
  NODE_SYNTAX_ERROR,
} from '../constants';
import {
  checkPathExists,
  getFileData,
  getProcesses,
  responseMessage,
  createResponseMessage,
  sleep,
  stopProcesses,
  getIniData,
  deletePeersFile,
  deleteBlocksAndRevFiles,
  deleteBanlist,
} from '../utils';
import {
  START_DEFI_CHAIN_REPLY,
  STARTUP_STATUS_UPDATE,
} from '@defi_types/ipcEvents';
import {
  DEFAULT_FALLBACK_FEE,
  DEFAULT_RPC_ALLOW_IP,
  MAJOR_VERSION,
  MINOR_VERSION,
  REINDEX_NODE_UPDATE,
} from '@defi_types/settings';
import packageInfo from '../../../package.json';
import { WalletMap } from '../../../typings/walletMap';
import semverDiff from 'semver/functions/diff';
import {
  createOrGetWalletMap,
  overwriteConfigFile,
} from '../controllers/wallets';
import { CONFIG_ENABLED, RPCConfigItem } from '../../../typings/rpcConfig';
import { isCompatibleNodeVersion } from '../utils/nodeVersion';
import { REGTEST_SECTION_ALIAS } from '../configFormat';

export { isCompatibleNodeVersion };

const DEBUG_LOG_TAIL_BYTES = 32 * 1024;

export function extractDebugLogError(content: string): string {
  if (!content) return '';
  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(-80);

  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    if (
      /unable to bind|failed to listen|error:|inconsistent chainstate|permission denied|read-only file system|disk space|out of memory/i.test(
        line
      )
    ) {
      return line.replace(/^\d{4}-\d{2}-\d{2}T\S+\s+/, '');
    }
  }
  return '';
}

export function formatNodeStartupError(
  rawMessage: string,
  exitCode?: number | null
): string {
  const detail = (rawMessage || '').trim();
  if (/unable to bind|failed to listen/i.test(detail)) {
    const portMatch = detail.match(/:(\d+)/);
    const portHint = portMatch ? ` (port ${portMatch[1]})` : '';
    return `Another DeFiChain node is already running or the network port${portHint} is already in use. Close the other instance or configure a different port / listen=0 in defi.conf. Details: ${detail}`;
  }
  if (/permission denied|read-only file system|eacces/i.test(detail)) {
    return `Cannot write to the DeFiChain data directory. Please check folder permissions. Details: ${detail}`;
  }
  if (detail) {
    const codeSuffix =
      typeof exitCode === 'number' && exitCode !== 0
        ? ` (exit code ${exitCode})`
        : '';
    return `${detail}${codeSuffix}`;
  }
  return `DeFiChain node exited unexpectedly${
    typeof exitCode === 'number' ? ` with code ${exitCode}` : ''
  }. Check Logs → Open debug.log for details.`;
}

export interface ShutdownStatus {
  phase: 'waiting_for_rpc' | 'stopping' | 'exiting';
  detail?: string;
  blockHeight?: number;
}

export type StartupPhase =
  | 'starting'
  | 'loading'
  | 'rewinding'
  | 'verifying'
  | 'rescanning'
  | 'ready';

export interface StartupStatus {
  phase?: StartupPhase;
  detail?: string;
  blockHeight?: number;
  targetHeight?: number;
  blocksUndone?: number;
}

const SHUTDOWN_LOG_THROTTLE_MS = 30000;
const STARTUP_PROGRESS_INTERVAL_MS = 5000;

export function extractStartupProgress(content: string): StartupStatus {
  if (!content) return {};
  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(-120);

  let fallbackBlockHeight: number | undefined;

  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i].replace(/^\d{4}-\d{2}-\d{2}T\S+\s+/, '');

    if (/done loading/i.test(line)) {
      return { phase: 'ready', detail: line };
    }

    const rewindMatch = line.match(
      /rewinding the chain:\s*(\d+)\s+blocks?\s+undone,\s*now\s+at\s+height\s+(\d+),\s*target\s+height\s+(\d+)/i
    );
    if (rewindMatch) {
      const blocksUndone = parseInt(rewindMatch[1], 10);
      const blockHeight = parseInt(rewindMatch[2], 10);
      const targetHeight = parseInt(rewindMatch[3], 10);
      if (
        Number.isFinite(blocksUndone) &&
        Number.isFinite(blockHeight) &&
        Number.isFinite(targetHeight)
      ) {
        return {
          phase: 'rewinding',
          detail: line,
          blocksUndone,
          blockHeight,
          targetHeight,
        };
      }
    }

    if (fallbackBlockHeight === undefined) {
      const heightMatch =
        line.match(/\bheight[=\s:]+(\d+)/i) ||
        line.match(/\bdisconnect(?:ing)?\s+block\s+(\d+)/i);
      if (heightMatch) {
        const parsed = parseInt(heightMatch[1], 10);
        if (Number.isFinite(parsed)) {
          fallbackBlockHeight = parsed;
        }
      }
    }

    if (/rewinding/i.test(line)) {
      return {
        phase: 'rewinding',
        detail: line,
        ...(fallbackBlockHeight !== undefined
          ? { blockHeight: fallbackBlockHeight }
          : {}),
      };
    }
    if (/verifying blocks/i.test(line)) {
      return {
        phase: 'verifying',
        detail: line,
        ...(fallbackBlockHeight !== undefined
          ? { blockHeight: fallbackBlockHeight }
          : {}),
      };
    }
    if (/rescanning/i.test(line)) {
      return {
        phase: 'rescanning',
        detail: line,
        ...(fallbackBlockHeight !== undefined
          ? { blockHeight: fallbackBlockHeight }
          : {}),
      };
    }
    if (/loading block index/i.test(line)) {
      return {
        phase: 'loading',
        detail: line,
        ...(fallbackBlockHeight !== undefined
          ? { blockHeight: fallbackBlockHeight }
          : {}),
      };
    }
    if (/init message:/i.test(line)) {
      return {
        phase: 'starting',
        detail: line,
        ...(fallbackBlockHeight !== undefined
          ? { blockHeight: fallbackBlockHeight }
          : {}),
      };
    }
  }

  return fallbackBlockHeight !== undefined
    ? { blockHeight: fallbackBlockHeight }
    : {};
}

export function extractShutdownProgress(content: string): {
  blockHeight?: number;
  detail?: string;
} {
  if (!content) return {};
  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(-120);

  let blockHeight: number | undefined;
  let detail: string | undefined;

  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i].replace(/^\d{4}-\d{2}-\d{2}T\S+\s+/, '');
    if (blockHeight === undefined) {
      const heightMatch =
        line.match(/\bheight[=\s:]+(\d+)/i) ||
        line.match(/\brewind(?:ing)?\b.*?\bblock\s+(\d+)/i) ||
        line.match(/\bdisconnect(?:ing)?\s+block\s+(\d+)/i);
      if (heightMatch) {
        const parsed = parseInt(heightMatch[1], 10);
        if (Number.isFinite(parsed)) {
          blockHeight = parsed;
        }
      }
    }
    if (
      !detail &&
      /rewinding|loading block index|verifying blocks|rescanning|init message:|done loading|stopping/i.test(
        line
      )
    ) {
      detail = line;
    }
    if (blockHeight !== undefined && detail) {
      break;
    }
  }

  return { blockHeight, detail };
}

function readDebugLogTail(dataDir: string): string {
  try {
    const logPath = path.join(dataDir, NODE_LOG_FILE_NAME);
    if (!fs.existsSync(logPath)) return '';
    const stat = fs.statSync(logPath);
    const start = Math.max(0, stat.size - DEBUG_LOG_TAIL_BYTES);
    const length = stat.size - start;
    if (length <= 0) return '';
    const fd = fs.openSync(logPath, 'r');
    try {
      const buf = Buffer.alloc(length);
      fs.readSync(fd, buf, 0, length, start);
      return buf.toString('utf8');
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return '';
  }
}

function readLastDebugLogError(dataDir: string): string {
  return extractDebugLogError(readDebugLogTail(dataDir));
}

function readShutdownProgress(dataDir: string): {
  blockHeight?: number;
  detail?: string;
} {
  return extractShutdownProgress(readDebugLogTail(dataDir));
}

function readStartupProgress(dataDir: string): StartupStatus {
  return extractStartupProgress(readDebugLogTail(dataDir));
}

function getRpcConnectionFromConf(conf: any): {
  host: string;
  port: number;
  user: string;
  password: string;
} | null {
  const user = conf?.rpcuser;
  const password = conf?.rpcpassword;
  const isTestnet = conf?.testnet === CONFIG_ENABLED || conf?.testnet === '1';
  const isRegtest = conf?.regtest === CONFIG_ENABLED || conf?.regtest === '1';
  const section = isTestnet
    ? conf?.test
    : isRegtest
    ? conf?.[REGTEST_SECTION_ALIAS]
    : conf?.main;
  const port = Number(
    section?.rpcport ?? conf?.rpcport ?? (isRegtest ? 19554 : 8554)
  );
  const host = section?.rpcconnect ?? conf?.rpcconnect ?? '127.0.0.1';

  if (!user || !password || !port || Number.isNaN(port)) {
    return null;
  }
  return { host, port, user, password };
}

const checkIfNodeVersionChanged = (
  ainVersion: string,
  walletMap: WalletMap
) => {
  try {
    if (walletMap) {
      log.info(
        `Current Node: ${walletMap.nodeVersion} New Node: ${ainVersion}`
      );
      const isNodeVersionNull = walletMap.nodeVersion == null;
      const diff = !isNodeVersionNull
        ? semverDiff(walletMap.nodeVersion, ainVersion)
        : '';
      const isMajorOrMinorUpdate = [MAJOR_VERSION, MINOR_VERSION].includes(
        diff
      );
      return isNodeVersionNull || isMajorOrMinorUpdate;
    } else {
      return false;
    }
  } catch (error) {
    log.error(error);
  }
};

const checkIfSPVSyncNeeded = (config: RPCConfigItem, walletMap: WalletMap) => {
  try {
    let isSyncNeeded = false;
    const activeConfig =
      config.testnet === CONFIG_ENABLED ? config.test : config.main;
    if (activeConfig?.spv === CONFIG_ENABLED) {
      if (walletMap) {
        isSyncNeeded = !walletMap.hasSyncSPV;
      }
    }
    return isSyncNeeded;
  } catch (error) {
    log.error(error);
  }
};
export function isMatchingNetwork(chain: string, conf: any): boolean {
  const normalized = (chain || '').toLowerCase();
  if (conf?.regtest === CONFIG_ENABLED || conf?.regtest === '1' || conf?.regtest === 1) {
    return normalized === 'regtest';
  }
  if (conf?.testnet === CONFIG_ENABLED || conf?.testnet === '1' || conf?.testnet === 1) {
    return normalized === 'test' || normalized === 'testnet';
  }
  return normalized === 'main' || normalized === 'mainnet';
}

function isLocalTcpPortOpen(
  host: string,
  port: number,
  timeoutMs = 500
): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;
    const done = (result: boolean) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(result);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
    socket.connect(port, host);
  });
}

function callLocalRpc(
  host: string,
  port: number,
  user: string,
  password: string,
  method: string,
  timeoutMs = 2000
): Promise<any> {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify({ jsonrpc: '1.0', id: 'probe', method, params: [] });
    const auth = Buffer.from(`${user}:${password}`).toString('base64');
    const req = http.request(
      {
        hostname: host,
        port,
        path: '/',
        method: 'POST',
        timeout: timeoutMs,
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
          Authorization: `Basic ${auth}`,
        },
      },
      (res) => {
        let raw = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => (raw += chunk));
        res.on('end', () => {
          try {
            const parsed = JSON.parse(raw);
            if (parsed.error) {
              const err: any = new Error(parsed.error.message || 'RPC error');
              err.code = parsed.error.code;
              return reject(err);
            }
            if ((res.statusCode || 500) >= 400) {
              return reject(new Error(`HTTP ${res.statusCode}`));
            }
            resolve(parsed.result);
          } catch (err) {
            reject(err);
          }
        });
      }
    );
    req.on('timeout', () => {
      req.destroy(new Error('RPC probe timed out'));
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

export default class DefiProcessManager {
  static isReindexReq: boolean;
  static isStartedNode: boolean = false;
  static isExternalNode: boolean = false;
  static spawnedPid: number | null = null;
  static startInFlight: Promise<any> | null = null;
  static stopInFlight: Promise<any> | null = null;
  static startupProgressTimer: ReturnType<typeof setInterval> | null = null;

  static stopStartupProgressMonitor() {
    if (this.startupProgressTimer) {
      clearInterval(this.startupProgressTimer);
      this.startupProgressTimer = null;
    }
  }

  static startStartupProgressMonitor(event?: Electron.IpcMainEvent) {
    this.stopStartupProgressMonitor();
    if (!event?.sender) return;

    let lastPayload = '';
    const poll = () => {
      if (!event?.sender || event.sender.isDestroyed()) {
        this.stopStartupProgressMonitor();
        return;
      }
      const status = readStartupProgress(APP_DIR);
      const serialized = JSON.stringify(status);
      if (serialized !== lastPayload && Object.keys(status).length > 0) {
        lastPayload = serialized;
        event.sender.send(STARTUP_STATUS_UPDATE, status);
      }
      if (status.phase === 'ready') {
        this.stopStartupProgressMonitor();
      }
    };

    poll();
    this.startupProgressTimer = setInterval(poll, STARTUP_PROGRESS_INTERVAL_MS);
    this.startupProgressTimer.unref?.();
  }

  static async isAppOwnedNodeRunning(): Promise<boolean> {
    if (this.spawnedPid === null) {
      return false;
    }
    try {
      const processLists: any = await getProcesses({ pid: this.spawnedPid });
      if (Array.isArray(processLists) && processLists.length > 0) {
        return true;
      }
      this.spawnedPid = null;
      this.isStartedNode = false;
      return false;
    } catch (error) {
      log.error(error);
      return true;
    }
  }

  static async probeExistingNode(
    conf: any,
    expectedVersion: string
  ): Promise<{ compatible: boolean; reason?: string; version?: string; chain?: string; detail?: string }> {
    const rpc = getRpcConnectionFromConf(conf);
    if (!rpc) {
      return { compatible: false, reason: 'missing_credentials' };
    }
    const { host, port, user, password } = rpc;
    try {
      const [netInfo, chainInfo] = await Promise.all([
        callLocalRpc(host, port, user, password, 'getnetworkinfo'),
        callLocalRpc(host, port, user, password, 'getblockchaininfo'),
      ]);
      const versionStr = String(netInfo?.subversion || netInfo?.version || '');
      const chainStr = String(chainInfo?.chain || '');
      if (!isMatchingNetwork(chainStr, conf)) {
        return { compatible: false, reason: 'network_mismatch', version: versionStr, chain: chainStr };
      }
      if (!isCompatibleNodeVersion(versionStr, expectedVersion)) {
        return { compatible: false, reason: 'version_mismatch', version: versionStr, chain: chainStr };
      }
      return { compatible: true, version: versionStr, chain: chainStr };
    } catch (err: any) {
      if (err?.code === -28) {
        return { compatible: false, reason: 'loading', detail: err.message };
      }
      return { compatible: false, reason: 'unreachable' };
    }
  }

  static start(params: any, event: Electron.IpcMainEvent): Promise<any> {
    const METHOD_NAME = 'start';
    if (this.startInFlight) {
      this.logger(
        'Node start already in progress — ignoring duplicate start invocation',
        METHOD_NAME,
        false
      );
      return this.startInFlight;
    }

    const run = this._startInternal(params, event);
    this.startInFlight = run;
    run.finally(() => {
      if (this.startInFlight === run) {
        this.startInFlight = null;
      }
    });
    return run;
  }

  private static async _startInternal(
    params: any,
    event: Electron.IpcMainEvent
  ) {
    const METHOD_NAME = 'start';
    //* Enable/disable node checking for specific releases
    const enableNodeChecking = true;
    this.logger('Starting node connection...', METHOD_NAME, false);
    try {
      //* App wallet configurations
      const walletMap: WalletMap = createOrGetWalletMap();
      const existingConf = this.getConfiguration();
      const targetVersion = packageInfo.config.ainVersion;

      // Never reclassify or duplicate a defid process spawned by this wallet instance
      if (await this.isAppOwnedNodeRunning()) {
        this.isExternalNode = false;
        this.isStartedNode = true;
        const NODE_RUNNING = 'Node already running';
        this.logger(
          `App-owned node already running (pid=${this.spawnedPid}) — keeping ownership`,
          METHOD_NAME,
          false
        );
        if (event) {
          event.sender.send(
            START_DEFI_CHAIN_REPLY,
            createResponseMessage(true, {
              message: NODE_RUNNING,
              conf: existingConf,
              walletMap,
              externalNode: false,
            })
          );
        }
        return responseMessage(true, {
          message: NODE_RUNNING,
          externalNode: false,
        });
      }

      this.isExternalNode = false;

      // Reuse an already-running compatible local node instead of spawning a second defid
      if (!params?.isReindexReq && !this.isReindexReq && existingConf) {
        const probe = await this.probeExistingNode(existingConf, targetVersion);
        if (probe.compatible) {
          if (this.spawnedPid !== null || this.isStartedNode) {
            this.isExternalNode = false;
            this.logger(
              `Keeping app-owned local node (${probe.version}, chain=${probe.chain})`,
              METHOD_NAME,
              false
            );
          } else {
            this.isExternalNode = true;
            this.isStartedNode = false;
            this.logger(
              `Reusing compatible external local node (${probe.version}, chain=${probe.chain})`,
              METHOD_NAME,
              false
            );
          }
          if (event) {
            event.sender.send(
              START_DEFI_CHAIN_REPLY,
              createResponseMessage(true, {
                message: this.isExternalNode
                  ? 'Connected to existing local node'
                  : 'Node already running',
                conf: existingConf,
                walletMap,
                externalNode: this.isExternalNode,
              })
            );
          }
          return responseMessage(true, {
            message: this.isExternalNode
              ? 'Connected to existing local node'
              : 'Node already running',
            externalNode: this.isExternalNode,
          });
        }
        if (
          probe.reason === 'loading' ||
          probe.reason === 'network_mismatch' ||
          probe.reason === 'version_mismatch'
        ) {
          let msg: string;
          if (probe.reason === 'loading') {
            msg = `A local DeFiChain node is already running and still initializing (${probe.detail || 'loading'}). DeFi Wallet will not start a second node. Please wait and click Retry.`;
          } else if (probe.reason === 'version_mismatch') {
            msg = `A local DeFiChain node is already running with version ${probe.version || 'unknown'} (chain=${probe.chain || 'unknown'}), but this wallet requires at least ${targetVersion}. DeFi Wallet will not attach to it or start a second node. Please stop the running node and click Retry, or update it to ${targetVersion} or newer.`;
          } else {
            msg = `A local DeFiChain node is already running on a different network (chain=${probe.chain || 'unknown'}, version=${probe.version || 'unknown'}). DeFi Wallet will not start a second node.`;
          }
          this.logger(msg, METHOD_NAME, true);
          if (event) {
            event.sender.send(
              START_DEFI_CHAIN_REPLY,
              createResponseMessage(false, { message: msg, walletMap })
            );
          }
          return responseMessage(false, { message: msg });
        }
      }

      // Never spawn a second defid if the local P2P port is already occupied by another node
      const isTestnetP2P = existingConf?.testnet === CONFIG_ENABLED || existingConf?.testnet === '1';
      const isRegtestP2P = existingConf?.regtest === CONFIG_ENABLED || existingConf?.regtest === '1';
      const p2pSection = isTestnetP2P
        ? existingConf?.test
        : isRegtestP2P
        ? existingConf?.[REGTEST_SECTION_ALIAS]
        : existingConf?.main;
      const p2pPort = Number(
        p2pSection?.port ??
          existingConf?.port ??
          (isRegtestP2P ? 19555 : isTestnetP2P ? 18555 : 8555)
      );
      if (await isLocalTcpPortOpen('127.0.0.1', p2pPort)) {
        const msg = `A DeFiChain node is already running on port ${p2pPort}, but its RPC interface could not be reached with the credentials in defi.conf. DeFi Wallet will not start a second node. Wait for the existing node to finish loading, configure matching RPC settings in defi.conf, or stop the other node.`;
        this.logger(msg, METHOD_NAME, true);
        if (event) {
          event.sender.send(
            START_DEFI_CHAIN_REPLY,
            createResponseMessage(false, { message: msg, walletMap })
          );
        }
        return responseMessage(false, { message: msg });
      }

      //* Set config array for initial RPC call
      const configArray = [
        `-conf=${CONFIG_FILE_NAME}`,
        `-rpcallowip=${DEFAULT_RPC_ALLOW_IP}`,
        `-fallbackfee=${DEFAULT_FALLBACK_FEE}`,
        `-pid=${PID_FILE_NAME}`,
        `-acindex`,
        `-spv`,
      ];

      const needsReIndex = params?.isReindexReq || this.isReindexReq;

      //* Delete peers file to cleanup nonfunctional peers only when re-index is present
      //* Delete block and rev files for high memory usage
      if (needsReIndex) {
        this.logger('Adding -reindex in configArray', METHOD_NAME, false);
        configArray.push('-reindex');
        configArray.push('-zapwallettxes');
        if (params?.isDeletePeersAndBlocksreq) {
          deletePeersFile();
          deleteBanlist();
          deleteBlocksAndRevFiles();
        }
        this.isReindexReq = false;
      }

      //* Check if SPV Sync is needed
      if (checkIfSPVSyncNeeded(this.getConfiguration(), walletMap)) {
        this.logger('Adding -spv_resync in configArray', METHOD_NAME, false);
        configArray.push('-spv_resync');
        configArray.push('-zapwallettxes');
        walletMap.hasSyncSPV = true;
      }

      //* Check if Node changes
      const ainVersion = packageInfo.config.ainVersion;
      if (
        checkIfNodeVersionChanged(ainVersion, walletMap) &&
        !params?.skipVersionCheck &&
        enableNodeChecking
      ) {
        this.logger(REINDEX_NODE_UPDATE, METHOD_NAME, false);
        return event.sender.send(
          START_DEFI_CHAIN_REPLY,
          createResponseMessage(false, {
            message: REINDEX_NODE_UPDATE,
            isReindexReq: true,
            nodeVersion: ainVersion,
            walletMap,
          })
        );
      } else {
        walletMap.nodeVersion = ainVersion;
      }

      //* Check if defi.pid process is existing
      if (checkPathExists(PID_FILE_NAME)) {
        try {
          const pid = getFileData(PID_FILE_NAME);
          const processLists: any = await getProcesses({
            pid: parseInt(pid, 10),
          });
          if (processLists.length) {
            const NODE_RUNNING = 'Node already running';
            this.logger(NODE_RUNNING, METHOD_NAME, false);
            if (event)
              event.sender.send(
                START_DEFI_CHAIN_REPLY,
                createResponseMessage(true, {
                  message: NODE_RUNNING,
                  conf: this.getConfiguration(),
                  walletMap,
                })
              );
            return responseMessage(true, { message: NODE_RUNNING });
          }
        } catch (error) {
          log.error(error);
        }
      }

      const execPath =
        this.getConfiguration()?.nodepath ??
        path.resolve(path.join(NODE_FILE_PATH, NODE_FILE_NAME));

      if (!checkPathExists(execPath)) {
        throw new Error(`${execPath} file not available`);
      }

      let nodeStarted = false;
      let lastStderrMessage = '';
      const child = spawn(execPath, configArray);
      const spawnedChildPid = child.pid ?? null;
      this.spawnedPid = spawnedChildPid;
      this.isStartedNode = true;
      this.isExternalNode = false;
      this.logger(
        `Node start initiated (pid=${spawnedChildPid ?? 'unknown'})`,
        METHOD_NAME,
        false
      );
      this.startStartupProgressMonitor(event);

      child.on('error', (err) => {
        if (spawnedChildPid === null || this.spawnedPid === spawnedChildPid) {
          this.stopStartupProgressMonitor();
          this.spawnedPid = null;
          this.isStartedNode = false;
        }
        const message = formatNodeStartupError(
          err?.message || String(err),
          null
        );
        this.logger(message, METHOD_NAME, true);
        if (event) {
          event.sender.send(
            START_DEFI_CHAIN_REPLY,
            createResponseMessage(false, {
              message,
              isReindexReq: this.isReindexReq,
              walletMap,
            })
          );
        }
      });

      //* When node receives data
      child.stdout.on('data', (data) => {
        if (!nodeStarted) {
          nodeStarted = true;
          this.logger('Node started', METHOD_NAME, false);
          if (event) {
            this.logger('Sending node started to client', METHOD_NAME, false);
            return event.sender.send(
              START_DEFI_CHAIN_REPLY,
              createResponseMessage(true, {
                message: 'Node started',
                conf: this.getConfiguration(),
                walletMap,
              })
            );
          }
        }
      });

      //* When node receives any error messages
      child.stderr.on('data', (err) => {
        const regex = new RegExp(REINDEX_ERROR_STRING, 'gi');
        const regex1 = new RegExp(ACCOUNT_HISTORY_REINDEX_ERROR_STRING, 'gi');
        const regex2 = new RegExp(NODE_SYNTAX_ERROR, 'gi');
        const regexCheck = [regex, regex1, regex2];

        const errorString = err?.toString('utf8').trim();
        if (!errorString) return;

        const shouldReindex = regexCheck.some((reg: RegExp) =>
          reg.test(errorString)
        );
        //* Checks the error message from node if a re-index is needed
        if (shouldReindex) {
          this.isReindexReq = shouldReindex;
        }

        // Non-fatal warnings (e.g. legacy plaintext rpcauth notice) should be logged, not treated as startup failure
        const lines = errorString
          .split(/\r?\n/)
          .map((l: string) => l.trim())
          .filter(Boolean);
        const onlyWarnings =
          !shouldReindex &&
          lines.length > 0 &&
          lines.every((l: string) => /^warning:/i.test(l));
        if (onlyWarnings) {
          this.logger(`Node warning: ${errorString}`, METHOD_NAME, false);
          return;
        }

        lastStderrMessage = errorString;
        this.logger(
          `Error on node connection: ${errorString}`,
          METHOD_NAME,
          true
        );
        if (event)
          return event.sender.send(
            START_DEFI_CHAIN_REPLY,
            createResponseMessage(false, {
              message: errorString,
              isReindexReq: this.isReindexReq,
              walletMap,
            })
          );
      });

      //* When node closes
      child.on('close', (code) => {
        if (spawnedChildPid === null || this.spawnedPid === spawnedChildPid) {
          this.stopStartupProgressMonitor();
          this.spawnedPid = null;
          this.isStartedNode = false;
        }
        this.logger(`Node is closed with code ${code}`, METHOD_NAME, false);
        const debugLogErr = readLastDebugLogError(APP_DIR);
        const shouldReport = code !== 0 || Boolean(debugLogErr && !nodeStarted);
        if (shouldReport && event) {
          const raw = lastStderrMessage || debugLogErr;
          const message = formatNodeStartupError(raw, code);
          this.logger(message, METHOD_NAME, true);
          return event.sender.send(
            START_DEFI_CHAIN_REPLY,
            createResponseMessage(false, {
              message,
              isReindexReq: this.isReindexReq,
              walletMap,
            })
          );
        }
      });
    } catch (err) {
      log.error(err);
      if (event)
        event.sender.send(
          START_DEFI_CHAIN_REPLY,
          createResponseMessage(false, err)
        );
      return responseMessage(false, err);
    }
  }

  static logger(message: string, method: string, isError: boolean = false) {
    const logType = isError ? log.error : log.info;
    logType(`[${method}] - ${message}`);
  }

  static getConfiguration() {
    return getIniData(CONFIG_FILE_NAME);
  }

  /**
   *
   * @description - Sends RPC stop (retrying while the node reports -28 / loading/rewind) and waits for the node process to exit cleanly.
   */
  static stop(onStatus?: (status: ShutdownStatus) => void): Promise<any> {
    this.stopStartupProgressMonitor();
    if (this.isExternalNode) {
      log.info('[Stop Node] Connected to external local node — leaving it running');
      return Promise.resolve(
        responseMessage(true, {
          message: 'External node left running',
        })
      );
    }
    if (this.stopInFlight) {
      log.info('[Stop Node] Shutdown already in progress — waiting for existing stop loop');
      return this.stopInFlight;
    }

    const emit = (status: ShutdownStatus) => {
      try {
        onStatus?.(status);
      } catch (err) {
        log.error(err);
      }
    };

    const run = (async () => {
      try {
        log.info('[Stop Node] Start DeFiProcessManager shutdown...');
        let pidRaw = '';
        try {
          if (checkPathExists(PID_FILE_NAME)) {
            pidRaw = String(getFileData(PID_FILE_NAME) ?? '').trim();
          }
        } catch {
          pidRaw = '';
        }
        let parsedPid = parseInt(pidRaw, 10);
        if ((!pidRaw || Number.isNaN(parsedPid)) && this.spawnedPid !== null) {
          parsedPid = this.spawnedPid;
          log.info(
            `[Stop Node] PID file missing or invalid — falling back to spawnedPid=${parsedPid}`
          );
        }
        if (Number.isNaN(parsedPid)) {
          log.info(
            '[Stop Node] No valid PID file found — treating node as already stopped'
          );
          this.isStartedNode = false;
          this.spawnedPid = null;
          emit({ phase: 'exiting' });
          return responseMessage(true, {
            message: 'Node is already stopped',
          });
        }

        const rpc = getRpcConnectionFromConf(this.getConfiguration());
        if (!rpc) {
          log.info(
            '[Stop Node] Warning: Missing RPC credentials in defi.conf — waiting for node exit without sending RPC stop'
          );
        }

        let stopSent = false;
        let lastWaitLogAt = 0;
        let lastWaitDetail = '';
        let lastMissingCredsWarned = !rpc;

        while (true) {
          const processLists: any = await getProcesses({ pid: parsedPid });
          if (Array.isArray(processLists) && processLists.length === 0) {
            this.isStartedNode = false;
            this.spawnedPid = null;
            emit({ phase: 'exiting' });
            return responseMessage(true, {
              message: 'Node is successfully terminated',
            });
          }

          if (!stopSent && rpc) {
            try {
              await callLocalRpc(
                rpc.host,
                rpc.port,
                rpc.user,
                rpc.password,
                'stop'
              );
              stopSent = true;
              log.info('[Stop Node] RPC stop accepted by node');
              emit({
                phase: 'stopping',
                detail: 'Shutting down node cleanly...',
              });
            } catch (err: any) {
              const now = Date.now();
              const progress = readShutdownProgress(APP_DIR);
              if (err?.code === -28) {
                const detail = err.message || progress.detail || 'Loading block index...';
                if (
                  detail !== lastWaitDetail ||
                  now - lastWaitLogAt >= SHUTDOWN_LOG_THROTTLE_MS
                ) {
                  lastWaitDetail = detail;
                  lastWaitLogAt = now;
                  const heightInfo =
                    progress.blockHeight !== undefined
                      ? ` (height=${progress.blockHeight})`
                      : '';
                  log.info(
                    `[Stop Node] Node is still initializing (-28): ${detail}${heightInfo}. Will send stop automatically once ready.`
                  );
                }
                emit({
                  phase: 'waiting_for_rpc',
                  detail,
                  blockHeight: progress.blockHeight,
                });
              } else {
                const errMsg = err?.message || String(err);
                if (
                  errMsg !== lastWaitDetail ||
                  now - lastWaitLogAt >= SHUTDOWN_LOG_THROTTLE_MS
                ) {
                  lastWaitDetail = errMsg;
                  lastWaitLogAt = now;
                  log.info(
                    `[Stop Node] Warning: RPC stop not accepted yet (${errMsg}); continuing to wait without force-killing.`
                  );
                }
                emit({
                  phase: 'waiting_for_rpc',
                  detail:
                    progress.detail ||
                    'Waiting for node RPC to become ready...',
                  blockHeight: progress.blockHeight,
                });
              }
            }
          } else if (!stopSent && !lastMissingCredsWarned) {
            lastMissingCredsWarned = true;
            log.info(
              '[Stop Node] Warning: Cannot send RPC stop without credentials; waiting for node exit.'
            );
          }

          await sleep(STOP_NODE_INTERVAL);
        }
      } catch (err) {
        log.error(err);
        return responseMessage(false, err);
      }
    })();

    this.stopInFlight = run;
    run.finally(() => {
      if (this.stopInFlight === run) {
        this.stopInFlight = null;
      }
    });

    return run;
  }

  static async restart(args: any, event: Electron.IpcMainEvent) {
    log.info('[Restart Node] Starting');
    const stopResponse = await this.stop();
    log.info('[Restart Node] Stop completed');
    if (args && args.updatedConf && Object.keys(args.updatedConf).length) {
      overwriteConfigFile(args.updatedConf);
    }
    log.info('[Restart Node] Restarting DefiProcessManager');
    const startResponse = await this.start(args || {}, event);
    log.info('[Restart Node] Start completed');
    if (
      stopResponse &&
      startResponse &&
      stopResponse.success &&
      startResponse.success
    ) {
      return responseMessage(true, {
        message: 'Restart Node Success',
      });
    } else {
      return responseMessage(true, {
        message: 'Restart Node Failure',
      });
    }
  }

  static async forceClose() {
    if (this.isExternalNode) {
      log.info('[Force Close] Connected to external local node — leaving it running');
      return responseMessage(true, {
        message: 'External node left running',
      });
    }
    try {
      log.info('Force Close DeFi Process Manager');
      const pid = getFileData(PID_FILE_NAME);
      const processLists: any = await getProcesses({
        pid: parseInt(pid, 10),
      });

      if (Array.isArray(processLists)) {
        await Promise.all(processLists.map((item) => stopProcesses(item.pid)));
        this.isStartedNode = false;
        this.spawnedPid = null;
        return responseMessage(true, {
          message: 'Node is successfully terminated',
        });
      }
    } catch (err) {
      log.info(err);
      return responseMessage(false, {
        message: err.message,
      });
    }
  }
}
