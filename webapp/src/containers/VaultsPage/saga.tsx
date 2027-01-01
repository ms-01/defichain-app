import { call, put, select, takeLatest } from 'redux-saga/effects';
import { PayloadAction } from '@reduxjs/toolkit';
import * as log from '../../utils/electronLogger';
import { invalidateWalletCaches } from '../../utils/rpc-client';
import { getErrorMessage, remapNodeError } from '../../utils/utility';
import {
  CreateVaultPayload,
  PendingVaultAction,
  VaultActionPayload,
  VaultsBootstrapData,
} from './interfaces';
import {
  createVaultRequest,
  executeVaultActionRequest,
  fetchVaultsFailure,
  fetchVaultsRequest,
  fetchVaultsSuccess,
  recordPendingVaultAction,
  vaultActionFailure,
  vaultActionSuccess,
} from './reducer';
import {
  handleCreateVault,
  handleExecuteVaultAction,
  handleFetchVaultsData,
  handleGetCurrentBlockHeight,
  handleGetPendingMempoolTxIds,
} from './service';

export function* fetchVaults(): Generator<any, void, any> {
  try {
    const data: VaultsBootstrapData = yield call(handleFetchVaultsData);
    const pendingActions: Record<string, PendingVaultAction[]> = yield select(
      (state: any) => state?.vaults?.pendingActions || {}
    );
    const pendingTxIds = Object.values(pendingActions)
      .flat()
      .map((entry) => entry?.txId)
      .filter((txId): txId is string => Boolean(txId));
    const activeMempoolTxIds: string[] | undefined =
      pendingTxIds.length > 0
        ? yield call(handleGetPendingMempoolTxIds, pendingTxIds)
        : undefined;
    yield put(
      fetchVaultsSuccess(
        activeMempoolTxIds !== undefined
          ? { ...data, activeMempoolTxIds }
          : data
      )
    );
  } catch (e) {
    const message = remapNodeError(getErrorMessage(e));
    yield put(fetchVaultsFailure(message));
    log.error(message);
  }
}

export function* createVault(action: PayloadAction<CreateVaultPayload>) {
  try {
    const txid: string = yield call(handleCreateVault, action.payload);
    invalidateWalletCaches();
    yield put(vaultActionSuccess(txid));
    yield put(fetchVaultsRequest());
  } catch (e) {
    const message = remapNodeError(getErrorMessage(e));
    yield put(vaultActionFailure(message));
    log.error(message);
  }
}

export function* executeVaultAction(
  action: PayloadAction<VaultActionPayload>
): Generator<any, void, any> {
  try {
    const liveBlockHeight: number = yield call(handleGetCurrentBlockHeight);
    const txid: string = yield call(handleExecuteVaultAction, action.payload);
    invalidateWalletCaches();
    const storeBlockHeight: number = yield select(
      (state: any) =>
        Math.max(
          Number(state?.vaults?.currentBlockHeight || 0),
          Number(state?.blockchain?.blockCount || 0),
          Number(state?.syncstatus?.latestSyncedBlock || 0)
        )
    );
    const blockHeight =
      liveBlockHeight > 0 ? liveBlockHeight : storeBlockHeight;
    yield put(
      recordPendingVaultAction({
        vaultId: action.payload.vaultId,
        kind: action.payload.kind,
        symbol: action.payload.symbol,
        amount: action.payload.amount,
        loanSchemeId: action.payload.loanSchemeId,
        txId: txid,
        blockHeight,
        createdAt: Date.now(),
      })
    );
    yield put(vaultActionSuccess(txid));
    yield put(fetchVaultsRequest());
  } catch (e) {
    const message = remapNodeError(getErrorMessage(e));
    yield put(vaultActionFailure(message));
    log.error(message);
  }
}

function* vaultsSaga() {
  yield takeLatest(fetchVaultsRequest.type, fetchVaults);
  yield takeLatest(createVaultRequest.type, createVault);
  yield takeLatest(executeVaultActionRequest.type, executeVaultAction);
}

export default vaultsSaga;
