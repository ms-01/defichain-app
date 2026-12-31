import { describe, expect, it } from 'vitest';
import { call, put } from 'redux-saga/effects';
import { createVault, executeVaultAction, fetchVaults } from '../saga';
import {
  createVaultRequest,
  executeVaultActionRequest,
  fetchVaultsFailure,
  fetchVaultsRequest,
  fetchVaultsSuccess,
  recordPendingVaultAction,
  vaultActionFailure,
  vaultActionSuccess,
} from '../reducer';
import {
  handleCreateVault,
  handleExecuteVaultAction,
  handleFetchVaultsData,
} from '../service';

describe('VaultsPage sagas', () => {
  it('fetchVaults dispatches success with bootstrap data', () => {
    const gen = fetchVaults();
    expect(gen.next().value).toEqual(call(handleFetchVaultsData));

    const payload = {
      vaults: [],
      loanSchemes: [],
      collateralTokens: [],
      loanTokens: [],
      walletAddresses: [],
      tokenBalances: {},
    };
    expect(gen.next(payload).value).toEqual(put(fetchVaultsSuccess(payload)));
    expect(gen.next().done).toBe(true);
  });

  it('fetchVaults dispatches failure on RPC error', () => {
    const gen = fetchVaults();
    gen.next();
    expect(gen.throw(new Error('node offline')).value).toEqual(
      put(fetchVaultsFailure('node offline'))
    );
    expect(gen.next().done).toBe(true);
  });

  it('createVault dispatches txid and triggers vaults refresh', () => {
    const action = createVaultRequest({
      loanSchemeId: 'MIN150',
      ownerAddress: 'dOwner1',
    });
    const gen = createVault(action);
    expect(gen.next().value).toEqual(call(handleCreateVault, action.payload));
    expect(gen.next('txVault123').value).toEqual(
      put(vaultActionSuccess('txVault123'))
    );
    expect(gen.next().value).toEqual(put(fetchVaultsRequest()));
    expect(gen.next().done).toBe(true);
  });

  it('createVault dispatches action failure on error without refreshing', () => {
    const action = createVaultRequest({ loanSchemeId: 'MIN150' });
    const gen = createVault(action);
    gen.next();
    expect(gen.throw(new Error('Insufficient funds')).value).toEqual(
      put(vaultActionFailure('Insufficient funds'))
    );
    expect(gen.next().done).toBe(true);
  });

  it('executeVaultAction records pending action, dispatches txid and triggers vaults refresh', () => {
    const action = executeVaultActionRequest({
      kind: 'takeLoan',
      vaultId: 'v1',
      symbol: 'DUSD',
      amount: '100',
    });
    const gen = executeVaultAction(action);
    expect(gen.next().value).toEqual(
      call(handleExecuteVaultAction, action.payload)
    );
    const selectEffect: any = gen.next('txLoan99').value;
    expect(selectEffect?.type).toBe('SELECT');
    const pendingEffect: any = gen.next(1050).value;
    expect(pendingEffect?.type).toBe('PUT');
    expect(pendingEffect?.payload?.action?.type).toBe(
      recordPendingVaultAction.type
    );
    expect(pendingEffect?.payload?.action?.payload).toMatchObject({
      vaultId: 'v1',
      kind: 'takeLoan',
      symbol: 'DUSD',
      amount: '100',
      txId: 'txLoan99',
      blockHeight: 1050,
    });
    expect(gen.next().value).toEqual(put(vaultActionSuccess('txLoan99')));
    expect(gen.next().value).toEqual(put(fetchVaultsRequest()));
    expect(gen.next().done).toBe(true);
  });

  it('executeVaultAction dispatches failure on rejection', () => {
    const action = executeVaultActionRequest({
      kind: 'closeVault',
      vaultId: 'v1',
      address: 'dOwner1',
    });
    const gen = executeVaultAction(action);
    gen.next();
    expect(gen.throw(new Error('Vault has active loans')).value).toEqual(
      put(vaultActionFailure('Vault has active loans'))
    );
    expect(gen.next().done).toBe(true);
  });
});
