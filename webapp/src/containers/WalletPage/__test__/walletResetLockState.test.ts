import { describe, it, expect } from 'vitest';
import reducer, {
  initialState,
  fetchWalletReset,
  setWalletEncrypted,
  unlockWalletSuccess,
  setLockedUntil,
  unlockWalletFailure,
} from '../reducer';

describe('WalletPage reducer fetchWalletReset lock state cleanup', () => {
  it('clears isWalletUnlocked, isWalletEncrypted, lockedUntil, and unlock error on fetchWalletReset', () => {
    let state = reducer(initialState, setWalletEncrypted(true));
    state = reducer(state, unlockWalletSuccess(true));
    state = reducer(state, setLockedUntil(Date.now() + 60_000));
    state = reducer(state, unlockWalletFailure('bad passphrase'));
    // Re-set unlocked to true to verify reset clears all fields simultaneously
    state = reducer(state, unlockWalletSuccess(true));

    expect(state.isWalletEncrypted).toBe(true);
    expect(state.isWalletUnlocked).toBe(true);
    expect(state.lockedUntil).toBeGreaterThan(0);

    const resetState = reducer(state, fetchWalletReset());
    expect(resetState.isWalletUnlocked).toBe(false);
    expect(resetState.isWalletEncrypted).toBe(false);
    expect(resetState.lockedUntil).toBe(0);
    expect(resetState.isErrorUnlockWallet).toBe('');
  });
});
