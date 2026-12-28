import { describe, expect, it } from 'vitest';
import { call, put } from 'redux-saga/effects';
import {
  closeIcxOrder,
  createIcxOrder,
  fetchIcx,
  makeIcxOffer,
} from '../saga';
import {
  closeIcxOrderRequest,
  createIcxOrderRequest,
  fetchIcxFailure,
  fetchIcxRequest,
  fetchIcxSuccess,
  icxActionFailure,
  icxActionSuccess,
  makeIcxOfferRequest,
} from '../reducer';
import {
  buildEmptySpvStatus,
  handleCloseIcxOrder,
  handleCreateIcxOrder,
  handleFetchIcxData,
  handleMakeIcxOffer,
} from '../service';

describe('IcxPage saga', () => {
  it('dispatches fetchIcxSuccess on success', () => {
    const gen = fetchIcx();
    expect(gen.next().value).toEqual(call(handleFetchIcxData));

    const payload = {
      icxEnabled: false,
      statusSource: 'governance' as const,
      statusError: '',
      orders: [],
      htlcs: [],
      ordersError: '',
      htlcsError: '',
      currentBlockHeight: 0,
      availableTokens: ['DFI'],
      spv: buildEmptySpvStatus(),
    };

    expect(gen.next(payload).value).toEqual(put(fetchIcxSuccess(payload)));
    expect(gen.next().done).toBe(true);
  });

  it('dispatches fetchIcxFailure on error', () => {
    const gen = fetchIcx();
    expect(gen.next().value).toEqual(call(handleFetchIcxData));
    expect(gen.throw(new Error('boom')).value).toEqual(
      put(fetchIcxFailure('boom'))
    );
    expect(gen.next().done).toBe(true);
  });

  it('handles createIcxOrder success and failure', () => {
    const payload = {
      direction: 'INTERNAL' as const,
      tokenSymbol: 'DFI',
      ownerAddress: 'df1q',
      receivePubkey: '02abc',
      amountFrom: '10',
      orderPrice: '0.0001',
    };
    const gen = createIcxOrder(createIcxOrderRequest(payload));
    expect(gen.next().value).toEqual(call(handleCreateIcxOrder, payload));
    expect(gen.next('tx-1').value).toEqual(put(icxActionSuccess('tx-1')));
    expect(gen.next().value).toEqual(put(fetchIcxRequest()));
    expect(gen.next().done).toBe(true);

    const errGen = createIcxOrder(createIcxOrderRequest(payload));
    expect(errGen.next().value).toEqual(call(handleCreateIcxOrder, payload));
    expect(errGen.throw(new Error('disabled')).value).toEqual(
      put(icxActionFailure('disabled'))
    );
  });

  it('handles makeIcxOffer and closeIcxOrder', () => {
    const offerPayload = {
      orderTx: 'o1',
      amount: '5',
      ownerAddress: 'df1q',
    };
    const offerGen = makeIcxOffer(makeIcxOfferRequest(offerPayload));
    expect(offerGen.next().value).toEqual(
      call(handleMakeIcxOffer, offerPayload)
    );
    expect(offerGen.next('tx-offer').value).toEqual(
      put(icxActionSuccess('tx-offer'))
    );

    const closeGen = closeIcxOrder(closeIcxOrderRequest('o1'));
    expect(closeGen.next().value).toEqual(call(handleCloseIcxOrder, 'o1'));
    expect(closeGen.next('tx-close').value).toEqual(
      put(icxActionSuccess('tx-close'))
    );
  });
});
