import RpcClient from '../../utils/rpc-client';
import { getTotalBlocks } from '../../utils/utility';
import * as log from '../../utils/electronLogger';
import { ipcRendererFunc } from '../../utils/isElectron';
import { ON_SNAPSHOT_DATA_REQUEST } from '../../../../typings/ipcEvents';
import store from '../../app/rootStore';
import { onSnapshotDataSuccess } from '../../app/snapshot.ipcRenderer';
import { setStats } from '../RpcConfiguration/reducer';
import { isCompatibleNodeVersion } from '../../../../electron-app/src/utils/nodeVersion';

export const MIN_SYNC_TARGET_PEER_VERSION = '4.2.7';

export const getPeerSyncTargetHeight = (
  peers: Array<{ subver?: string; startingheight?: number }>,
  minVersion = MIN_SYNC_TARGET_PEER_VERSION
): number => {
  if (!Array.isArray(peers) || peers.length === 0) {
    return 0;
  }
  const heights = peers
    .filter(
      (peer) =>
        typeof peer?.subver === 'string' &&
        isCompatibleNodeVersion(peer.subver, minVersion) &&
        typeof peer?.startingheight === 'number' &&
        Number.isFinite(peer.startingheight) &&
        peer.startingheight > 0
    )
    .map((peer) => peer.startingheight as number);

  return heights.length > 0 ? Math.max(...heights) : 0;
};

export const resolveSyncTarget = ({
  nodeHeaders,
  oceanBlocks,
  peerHeight,
}: {
  nodeHeaders?: number;
  oceanBlocks?: number;
  peerHeight?: number;
}): number => {
  if (
    typeof nodeHeaders === 'number' &&
    Number.isFinite(nodeHeaders) &&
    nodeHeaders > 0
  ) {
    return nodeHeaders;
  }
  if (
    typeof oceanBlocks === 'number' &&
    Number.isFinite(oceanBlocks) &&
    oceanBlocks > 0
  ) {
    return oceanBlocks;
  }
  if (
    typeof peerHeight === 'number' &&
    Number.isFinite(peerHeight) &&
    peerHeight > 0
  ) {
    return peerHeight;
  }
  return 0;
};

export const getBlockSyncInfo = async () => {
  const rpcClient = new RpcClient();
  let latestSyncedBlock = 0;
  let nodeHeaders = 0;
  let oceanBlocks = 0;
  let peerHeight = 0;

  try {
    const blockchainInfo = await rpcClient.getBlockChainInfo();
    if (
      typeof blockchainInfo?.blocks === 'number' &&
      Number.isFinite(blockchainInfo.blocks) &&
      blockchainInfo.blocks >= 0
    ) {
      latestSyncedBlock = blockchainInfo.blocks;
    } else {
      latestSyncedBlock = await rpcClient.getLatestSyncedBlock();
    }
    if (
      typeof blockchainInfo?.headers === 'number' &&
      Number.isFinite(blockchainInfo.headers) &&
      blockchainInfo.headers > 0
    ) {
      nodeHeaders = blockchainInfo.headers;
    }
  } catch (e) {
    log.error(e, 'getBlockSyncInfo:getBlockChainInfo');
    latestSyncedBlock = await rpcClient.getLatestSyncedBlock();
  }

  if (nodeHeaders > 0) {
    // Local node already provided authoritative header height; fetch optional
    // Ocean stats asynchronously so unreachable/slow external endpoints never
    // stall the sync indicator.
    getTotalBlocks()
      .then((latestBlockInfoArr) => {
        if (latestBlockInfoArr?.data) {
          store.dispatch(setStats(latestBlockInfoArr.data));
        }
      })
      .catch((e) => {
        log.error(e, 'getBlockSyncInfo');
      });
  } else {
    try {
      const latestBlockInfoArr = await getTotalBlocks();
      oceanBlocks = latestBlockInfoArr?.data?.count?.blocks ?? 0;
      store.dispatch(setStats(latestBlockInfoArr.data));
    } catch (e) {
      log.error(e, 'getBlockSyncInfo');
    }
  }

  const shouldQueryPeers =
    nodeHeaders <= 0 &&
    !(
      typeof oceanBlocks === 'number' &&
      Number.isFinite(oceanBlocks) &&
      oceanBlocks > 0
    );

  if (shouldQueryPeers) {
    const peers: any = await rpcClient.getPeerInfo();
    peerHeight = getPeerSyncTargetHeight(peers);
  }

  const latestBlock = resolveSyncTarget({
    nodeHeaders,
    oceanBlocks,
    peerHeight,
  });

  const syncedPercentage =
    latestBlock <= 0
      ? '0.00'
      : (() => {
          const percentage = (latestSyncedBlock / latestBlock) * 100;
          return percentage > 100
            ? Math.min(100, percentage).toFixed(2)
            : Math.max(0, percentage).toFixed(2);
        })();

  return { latestSyncedBlock, latestBlock, syncedPercentage };
};

export const snapshotDownloadRequest = (): void => {
  const { popover } = store.getState();
  if (popover?.snapshotDownloadData?.remoteSize === 0) {
    const ipcRenderer = ipcRendererFunc();
    ipcRenderer.send(ON_SNAPSHOT_DATA_REQUEST);
  } else {
    onSnapshotDataSuccess(popover?.snapshotDownloadData);
  }
};
