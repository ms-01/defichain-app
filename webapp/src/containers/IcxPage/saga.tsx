import { PayloadAction } from '@reduxjs/toolkit';
import { call, put, takeLatest } from 'redux-saga/effects';
import * as log from '../../utils/electronLogger';
import { getErrorMessage, remapNodeError } from '../../utils/utility';
import {
  CreateIcxOrderPayload,
  IcxBootstrapData,
  IcxHtlcItem,
  MakeIcxOfferPayload,
} from './interfaces';
import {
  closeIcxOrderRequest,
  createIcxOrderRequest,
  fetchIcxFailure,
  fetchIcxHtlcsFailure,
  fetchIcxHtlcsRequest,
  fetchIcxHtlcsSuccess,
  fetchIcxRequest,
  fetchIcxSuccess,
  icxActionFailure,
  icxActionSuccess,
  makeIcxOfferRequest,
} from './reducer';
import {
  handleCloseIcxOrder,
  handleCreateIcxOrder,
  handleFetchIcxData,
  handleFetchIcxHtlcsByOffer,
  handleMakeIcxOffer,
} from './service';

export function* fetchIcx() {
  try {
    const data: IcxBootstrapData = yield call(handleFetchIcxData);
    yield put(fetchIcxSuccess(data));
  } catch (e) {
    const message = remapNodeError(getErrorMessage(e));
    yield put(fetchIcxFailure(message));
    log.error(message);
  }
}

export function* createIcxOrder(action: PayloadAction<CreateIcxOrderPayload>) {
  try {
    const txid: string = yield call(handleCreateIcxOrder, action.payload);
    yield put(icxActionSuccess(txid));
    yield put(fetchIcxRequest());
  } catch (e) {
    const message = remapNodeError(getErrorMessage(e));
    yield put(icxActionFailure(message));
    log.error(message);
  }
}

export function* makeIcxOffer(action: PayloadAction<MakeIcxOfferPayload>) {
  try {
    const txid: string = yield call(handleMakeIcxOffer, action.payload);
    yield put(icxActionSuccess(txid));
    yield put(fetchIcxRequest());
  } catch (e) {
    const message = remapNodeError(getErrorMessage(e));
    yield put(icxActionFailure(message));
    log.error(message);
  }
}

export function* closeIcxOrder(action: PayloadAction<string>) {
  try {
    const txid: string = yield call(handleCloseIcxOrder, action.payload);
    yield put(icxActionSuccess(txid));
    yield put(fetchIcxRequest());
  } catch (e) {
    const message = remapNodeError(getErrorMessage(e));
    yield put(icxActionFailure(message));
    log.error(message);
  }
}

export function* fetchIcxHtlcs(action: PayloadAction<string>) {
  try {
    const htlcs: IcxHtlcItem[] = yield call(
      handleFetchIcxHtlcsByOffer,
      action.payload
    );
    yield put(fetchIcxHtlcsSuccess(htlcs));
  } catch (e) {
    const message = remapNodeError(getErrorMessage(e));
    yield put(fetchIcxHtlcsFailure(message));
    log.error(message);
  }
}

function* icxSaga() {
  yield takeLatest(fetchIcxRequest.type, fetchIcx);
  yield takeLatest(createIcxOrderRequest.type, createIcxOrder);
  yield takeLatest(makeIcxOfferRequest.type, makeIcxOffer);
  yield takeLatest(closeIcxOrderRequest.type, closeIcxOrder);
  yield takeLatest(fetchIcxHtlcsRequest.type, fetchIcxHtlcs);
}

export default icxSaga;
