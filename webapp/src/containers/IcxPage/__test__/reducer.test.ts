import { describe, expect, it } from 'vitest';
import reducer, {
  clearIcxActionFeedback,
  closeIcxOrderRequest,
  createIcxOrderRequest,
  fetchIcxFailure,
  fetchIcxRequest,
  fetchIcxSuccess,
  icxActionFailure,
  icxActionSuccess,
  initialState,
  makeIcxOfferRequest,
  setIcxActiveTab,
  setIcxSelectedPair,
} from '../reducer';
import { buildEmptySpvStatus } from '../service';

describe('IcxPage reducer', () => {
  it('returns initial state', () => {
    expect(reducer(undefined, { type: '@@INIT' })).toEqual(initialState);
  });

  it('handles fetchIcxRequest', () => {
    const next = reducer(
      { ...initialState, icxLoadError: 'old error' },
      fetchIcxRequest()
    );
    expect(next.isLoadingIcx).toBe(true);
    expect(next.icxLoadError).toBe('');
  });

  it('handles fetchIcxSuccess', () => {
    const next = reducer(
      { ...initialState, isLoadingIcx: true },
      fetchIcxSuccess({
        icxEnabled: false,
        statusSource: 'governance',
        statusError: '',
        orders: [],
        htlcs: [],
        ordersError: '',
        htlcsError: '',
        currentBlockHeight: 42,
        availableTokens: ['DFI', 'BTC'],
        spv: buildEmptySpvStatus(),
      })
    );
    expect(next.isLoadingIcx).toBe(false);
    expect(next.isIcxLoaded).toBe(true);
    expect(next.icxEnabled).toBe(false);
    expect(next.statusSource).toBe('governance');
    expect(next.currentBlockHeight).toBe(42);
  });

  it('handles fetchIcxFailure by forcing disabled and unavailable', () => {
    const next = reducer(
      {
        ...initialState,
        isLoadingIcx: true,
        icxEnabled: true,
        statusSource: 'governance',
      },
      fetchIcxFailure('network down')
    );
    expect(next.isLoadingIcx).toBe(false);
    expect(next.isIcxLoaded).toBe(true);
    expect(next.icxEnabled).toBe(false);
    expect(next.statusSource).toBe('unavailable');
    expect(next.icxLoadError).toBe('network down');
  });

  it('switches active tab and selected pair', () => {
    let next = reducer(initialState, setIcxActiveTab('htlcs'));
    expect(next.activeTab).toBe('htlcs');
    next = reducer(next, setIcxSelectedPair('DFI/BTC'));
    expect(next.selectedPair).toBe('DFI/BTC');
  });

  it('handles action request/success/failure/clear', () => {
    let next = reducer(
      initialState,
      createIcxOrderRequest({
        direction: 'INTERNAL',
        tokenSymbol: 'DFI',
        ownerAddress: 'df1q',
        receivePubkey: '02abc',
        amountFrom: '10',
        orderPrice: '0.0001',
      })
    );
    expect(next.isSubmittingAction).toBe(true);

    next = reducer(next, icxActionSuccess('tx-123'));
    expect(next.isSubmittingAction).toBe(false);
    expect(next.actionTxId).toBe('tx-123');

    next = reducer(
      next,
      makeIcxOfferRequest({ orderTx: 'o1', amount: '5', ownerAddress: 'df1q' })
    );
    expect(next.isSubmittingAction).toBe(true);
    next = reducer(next, icxActionFailure('failed'));
    expect(next.actionError).toBe('failed');

    next = reducer(next, closeIcxOrderRequest('o1'));
    expect(next.isSubmittingAction).toBe(true);
    next = reducer(next, clearIcxActionFeedback());
    expect(next.actionTxId).toBe('');
    expect(next.actionError).toBe('');
  });
});
