import queue from 'async/queue';

import { QUEUE_CONCURRENCY } from '../../constants';
import { ipcRendererFunc, isElectron } from '../../utils/isElectron';
import * as log from '../../utils/electronLogger';
import RpcClient from '../../utils/rpc-client';
import store from '../../app/rootStore';
import {
  isAppClosing,
  killQueue,
} from '../../containers/RpcConfiguration/reducer';
import {
  ON_CLOSE_RPC_CLIENT,
  STOP_NODE_AND_QUEUE,
} from '@defi_types/ipcEvents';
import { LOGGING_SHUT_DOWN } from '@defi_types/loggingMethodSource';
import { unlockWalletSuccess } from '../../containers/WalletPage/reducer';
import { closeAllPopovers } from '../../containers/PopOver/reducer';
import LruCache from '../../utils/lruCache';
import { cancelPendingHistoryQueries } from '../../utils/accountHistoryQueue';

const worker = (task, callback) => {
  task
    .methodName(...task.params)
    .then((result) => {
      callback(null, result);
    })
    .catch((e) => {
      log.error(JSON.stringify(e), 'queueWorker');
      callback(e);
    });
};

const q = queue(worker, QUEUE_CONCURRENCY);
q.error((e, task) => {
  log.error(JSON.stringify(e), `${task?.methodName ?? 'queueWorker'}`);
});

const isRunning = () => {
  const {
    app: { isRunning },
  } = store.getState();
  return isRunning;
};

let shutdownPromise: Promise<any> | null = null;

/**
 * @description - method that is triggered when the app is closed
 * @param shouldCallMainProcess - boolean to check if it needs to trigger main process closing
 */
export const triggerNodeShutdown = async (
  shouldCallMainProcess = true
): Promise<any> => {
  if (shutdownPromise) {
    return shutdownPromise;
  }
  shutdownPromise = (async () => {
    const ipcRenderer = ipcRendererFunc();
    log.info('Removing all node and Queue listeners..', LOGGING_SHUT_DOWN);
    cancelPendingHistoryQueries(true);
    store.dispatch(isAppClosing({ isAppClosing: true }));
    store.dispatch(closeAllPopovers());
    ipcRenderer.removeAllListeners(STOP_NODE_AND_QUEUE);
    if (isRunning()) {
      await shutDownNode(true);
    }
    if (shouldCallMainProcess) {
      return ipcRenderer.send(ON_CLOSE_RPC_CLIENT);
    }
  })().finally(() => {
    shutdownPromise = null;
  });
  return shutdownPromise;
};

if (isElectron()) {
  const ipcRenderer = ipcRendererFunc();
  ipcRenderer.on(STOP_NODE_AND_QUEUE, async () => {
    try {
      return triggerNodeShutdown();
    } catch (error) {
      ipcRenderer.send(ON_CLOSE_RPC_CLIENT);
      log.error(error);
    }
  });
}

const lockWalletOnShutdownNode = async (rpcClient: RpcClient) => {
  const {
    wallet: { isWalletEncrypted, isWalletUnlocked },
  } = store.getState();
  if (isWalletUnlocked && isWalletEncrypted) {
    log.info('Locking wallet...', LOGGING_SHUT_DOWN);
    try {
      await rpcClient.walletlock();
    } catch (err: any) {
      log.info(
        `Ignoring walletlock error during node shutdown: ${
          err?.message ?? JSON.stringify(err)
        }`,
        LOGGING_SHUT_DOWN
      );
    }
  }
  store.dispatch(unlockWalletSuccess(false));
};

export const shutDownNode = async (isAppExit = false) => {
  try {
    cancelPendingHistoryQueries(isAppExit);
    LruCache.clear();
    log.info('Starting node shutdown...', LOGGING_SHUT_DOWN);
    store.dispatch(killQueue());
    await q.kill();
    const rpcClient = new RpcClient();
    await lockWalletOnShutdownNode(rpcClient);
    const result = await rpcClient.stop();
    log.info(
      `Node shutdown successfully ${JSON.stringify(result)}`,
      LOGGING_SHUT_DOWN
    );
    return result;
  } catch (err: any) {
    log.error(
      `RPC stop during node shutdown returned an error; deferring to DefiProcessManager.stop() without force-kill: ${JSON.stringify(
        err
      )}`,
      LOGGING_SHUT_DOWN
    );
  }
};

export default q;
