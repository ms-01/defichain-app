import { describe, expect, it } from 'vitest';
import vaultsReducer, {
  clearVaultActionFeedback,
  createVaultRequest,
  executeVaultActionRequest,
  fetchVaultsFailure,
  fetchVaultsRequest,
  fetchVaultsSuccess,
  initialState,
  setVaultScopeFilter,
  setVaultSearchQuery,
  setVaultStateFilter,
  vaultActionFailure,
  vaultActionSuccess,
} from '../reducer';
import { parseVaultItem } from '../service';

describe('VaultsPage reducer', () => {
  it('handles fetch lifecycle', () => {
    const loading = vaultsReducer(initialState, fetchVaultsRequest());
    expect(loading.isLoadingVaults).toBe(true);
    expect(loading.vaultsLoadError).toBe('');

    const sampleVault = parseVaultItem({
      vaultId: 'a'.repeat(64),
      loanSchemeId: 'MIN150',
      ownerAddress: 'dOwner',
      state: 'active',
    });

    const loaded = vaultsReducer(
      loading,
      fetchVaultsSuccess({
        vaults: [sampleVault],
        loanSchemes: [],
        collateralTokens: [],
        loanTokens: [],
        walletAddresses: ['dOwner'],
        tokenBalances: { DFI: '100.00000000' },
      })
    );
    expect(loaded.isLoadingVaults).toBe(false);
    expect(loaded.isVaultsLoaded).toBe(true);
    expect(loaded.vaults).toHaveLength(1);
    expect(loaded.tokenBalances.DFI).toBe('100.00000000');

    const failed = vaultsReducer(
      loading,
      fetchVaultsFailure('RPC unavailable')
    );
    expect(failed.isLoadingVaults).toBe(false);
    expect(failed.vaultsLoadError).toBe('RPC unavailable');
  });

  it('updates filters and search query', () => {
    let state = vaultsReducer(initialState, setVaultScopeFilter('all'));
    state = vaultsReducer(state, setVaultStateFilter('mayLiquidate'));
    state = vaultsReducer(state, setVaultSearchQuery('DUSD'));
    expect(state.scopeFilter).toBe('all');
    expect(state.stateFilter).toBe('mayLiquidate');
    expect(state.searchQuery).toBe('DUSD');
  });

  it('tracks create and vault action submission feedback', () => {
    const submittingCreate = vaultsReducer(
      initialState,
      createVaultRequest({ loanSchemeId: 'MIN150' })
    );
    expect(submittingCreate.isSubmittingAction).toBe(true);

    const succeeded = vaultsReducer(
      submittingCreate,
      vaultActionSuccess('tx123')
    );
    expect(succeeded.isSubmittingAction).toBe(false);
    expect(succeeded.actionTxId).toBe('tx123');
    expect(succeeded.actionError).toBe('');

    const submittingAction = vaultsReducer(
      succeeded,
      executeVaultActionRequest({
        kind: 'deposit',
        vaultId: 'v1',
        symbol: 'DFI',
        amount: '10',
      })
    );
    expect(submittingAction.isSubmittingAction).toBe(true);
    expect(submittingAction.actionTxId).toBe('');

    const failed = vaultsReducer(
      submittingAction,
      vaultActionFailure('Insufficient funds')
    );
    expect(failed.isSubmittingAction).toBe(false);
    expect(failed.actionError).toBe('Insufficient funds');

    const cleared = vaultsReducer(failed, clearVaultActionFeedback());
    expect(cleared.actionError).toBe('');
    expect(cleared.actionTxId).toBe('');
  });
});
