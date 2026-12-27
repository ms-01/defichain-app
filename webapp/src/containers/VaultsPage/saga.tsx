import { call, put, takeLatest } from 'redux-saga/effects';
import { PayloadAction } from '@reduxjs/toolkit';
import * as log from '../../utils/electronLogger';
import { getErrorMessage, remapNodeError } from '../../utils/utility';
import {
  CreateVaultPayload,
  VaultActionPayload,
  VaultsBootstrapData,
} from './interfaces';
import {
  createVaultRequest,
  executeVaultActionRequest,
  fetchVaultsFailure,
  fetchVaultsRequest,
  fetchVaultsSuccess,
  vaultActionFailure,
  vaultActionSuccess,
} from './reducer';
import {
  handleCreateVault,
  handleExecuteVaultAction,
  handleFetchVaultsData,
} from './service';

export function* fetchVaults() {
  try {
    const data: VaultsBootstrapData = yield call(handleFetchVaultsData);
    yield put(fetchVaultsSuccess(data));
  } catch (e) {
    const message = remapNodeError(getErrorMessage(e));
    yield put(fetchVaultsFailure(message));
    log.error(message);
  }
}

export function* createVault(action: PayloadAction<CreateVaultPayload>) {
  try {
    const txid: string = yield call(handleCreateVault, action.payload);
    yield put(vaultActionSuccess(txid));
    yield put(fetchVaultsRequest());
  } catch (e) {
    const message = remapNodeError(getErrorMessage(e));
    yield put(vaultActionFailure(message));
    log.error(message);
  }
}

export function* executeVaultAction(action: PayloadAction<VaultActionPayload>) {
  try {
    const txid: string = yield call(handleExecuteVaultAction, action.payload);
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
