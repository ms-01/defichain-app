import { describe, expect, it } from 'vitest';
import { call, put } from 'redux-saga/effects';
import { fetchAuctions, placeAuctionBid } from '../saga';
import {
  fetchAuctionsFailure,
  fetchAuctionsRequest,
  fetchAuctionsSuccess,
  placeAuctionBidFailure,
  placeAuctionBidRequest,
  placeAuctionBidSuccess,
} from '../reducer';
import { handleFetchAuctionsData, handlePlaceAuctionBid } from '../service';

describe('AuctionsPage sagas', () => {
  it('fetchAuctions dispatches success with bootstrap data', () => {
    const gen = fetchAuctions();
    expect(gen.next().value).toEqual(call(handleFetchAuctionsData));

    const payload = {
      auctions: [],
      history: [],
      historyUnavailableReason: '',
      currentBlockHeight: 2000,
      tokenBalances: { DUSD: '500.00000000' },
    };
    expect(gen.next(payload).value).toEqual(put(fetchAuctionsSuccess(payload)));
    expect(gen.next().done).toBe(true);
  });

  it('fetchAuctions dispatches failure on RPC error', () => {
    const gen = fetchAuctions();
    gen.next();
    expect(gen.throw(new Error('RPC timeout')).value).toEqual(
      put(fetchAuctionsFailure('RPC timeout'))
    );
    expect(gen.next().done).toBe(true);
  });

  it('placeAuctionBid dispatches txid and refreshes auctions', () => {
    const action = placeAuctionBidRequest({
      vaultId: 'v1',
      batchIndex: 0,
      amount: '105.00000000',
      symbol: 'DUSD',
    });
    const gen = placeAuctionBid(action);
    expect(gen.next().value).toEqual(
      call(handlePlaceAuctionBid, action.payload)
    );
    expect(gen.next('txBid77').value).toEqual(
      put(placeAuctionBidSuccess('txBid77'))
    );
    expect(gen.next().value).toEqual(put(fetchAuctionsRequest()));
    expect(gen.next().done).toBe(true);
  });

  it('placeAuctionBid dispatches failure on error without refreshing', () => {
    const action = placeAuctionBidRequest({
      vaultId: 'v1',
      batchIndex: 0,
      amount: '10',
      symbol: 'DUSD',
    });
    const gen = placeAuctionBid(action);
    gen.next();
    expect(gen.throw(new Error('First bid should include liquidation penalty')).value).toEqual(
      put(placeAuctionBidFailure('First bid should include liquidation penalty'))
    );
    expect(gen.next().done).toBe(true);
  });
});
