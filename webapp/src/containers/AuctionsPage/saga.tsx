import { call, put, takeLatest } from 'redux-saga/effects';
import { PayloadAction } from '@reduxjs/toolkit';
import * as log from '../../utils/electronLogger';
import { getErrorMessage, remapNodeError } from '../../utils/utility';
import {
  AuctionsBootstrapData,
  PlaceAuctionBidPayload,
} from './interfaces';
import {
  fetchAuctionsFailure,
  fetchAuctionsRequest,
  fetchAuctionsSuccess,
  placeAuctionBidFailure,
  placeAuctionBidRequest,
  placeAuctionBidSuccess,
} from './reducer';
import {
  handleFetchAuctionsData,
  handlePlaceAuctionBid,
} from './service';

export function* fetchAuctions() {
  try {
    const data: AuctionsBootstrapData = yield call(handleFetchAuctionsData);
    yield put(fetchAuctionsSuccess(data));
  } catch (e) {
    const message = remapNodeError(getErrorMessage(e));
    yield put(fetchAuctionsFailure(message));
    log.error(message);
  }
}

export function* placeAuctionBid(
  action: PayloadAction<PlaceAuctionBidPayload>
) {
  try {
    const txid: string = yield call(handlePlaceAuctionBid, action.payload);
    yield put(placeAuctionBidSuccess(txid));
    yield put(fetchAuctionsRequest());
  } catch (e) {
    const message = remapNodeError(getErrorMessage(e));
    yield put(placeAuctionBidFailure(message));
    log.error(message);
  }
}

function* auctionsSaga() {
  yield takeLatest(fetchAuctionsRequest.type, fetchAuctions);
  yield takeLatest(placeAuctionBidRequest.type, placeAuctionBid);
}

export default auctionsSaga;
