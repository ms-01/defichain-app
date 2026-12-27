import { beforeEach, describe, expect, it, vi } from 'vitest';
import { call, delay, put } from 'redux-saga/effects';
import lruCache from '../../../utils/lruCache';
import {
  hotSwitchToLoadedWallet,
  hotSwitchToWalletFile,
  hotUnloadAllWallets,
} from '../service';
import {
  handleCreateWalletStart,
  restoreWalletStep,
} from '../saga';
import {
  createWalletSuccess,
  fetchWalletReset,
  restoreWalletSuccess,
  setIsWalletCreatedRequest,
  setWalletEncrypted,
} from '../reducer';
import {
  closeErrorModal,
  encryptWalletSuccess,
  restartModal,
} from '../../PopOver/reducer';
import { shutDownNode } from '../../../worker/queue';
import { restartNodeSync } from '../../../utils/isElectron';

describe('Wallet hot-switch helpers', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('hotUnloadAllWallets unloads all loaded wallets and clears lruCache', async () => {
    const clearSpy = vi.spyOn(lruCache, 'clear');
    const rpcClient = {
      listWallets: vi
        .fn()
        .mockResolvedValueOnce(['', '/wallets/new-hd'])
        .mockResolvedValueOnce([]),
      loadWallet: vi.fn(),
      unloadWallet: vi.fn().mockResolvedValue(undefined),
    };

    const ok = await hotUnloadAllWallets(rpcClient);

    expect(ok).toBe(true);
    expect(rpcClient.unloadWallet).toHaveBeenCalledTimes(2);
    expect(rpcClient.unloadWallet).toHaveBeenNthCalledWith(1, '');
    expect(rpcClient.unloadWallet).toHaveBeenNthCalledWith(2, '/wallets/new-hd');
    expect(clearSpy).toHaveBeenCalledTimes(1);
  });

  it('hotUnloadAllWallets returns false if unloadWallet throws', async () => {
    const rpcClient = {
      listWallets: vi.fn().mockResolvedValueOnce(['']),
      loadWallet: vi.fn(),
      unloadWallet: vi.fn().mockRejectedValue(new Error('RPC error')),
    };

    const ok = await hotUnloadAllWallets(rpcClient);
    expect(ok).toBe(false);
  });

  it('hotSwitchToLoadedWallet unloads all other wallets and clears lruCache', async () => {
    const clearSpy = vi.spyOn(lruCache, 'clear');
    const rpcClient = {
      listWallets: vi
        .fn()
        .mockResolvedValueOnce(['', '/wallets/new-hd'])
        .mockResolvedValueOnce(['/wallets/new-hd']),
      loadWallet: vi.fn(),
      unloadWallet: vi.fn().mockResolvedValue(undefined),
    };

    const ok = await hotSwitchToLoadedWallet(
      '/wallets/new-hd',
      rpcClient
    );

    expect(ok).toBe(true);
    expect(rpcClient.unloadWallet).toHaveBeenCalledTimes(1);
    expect(rpcClient.unloadWallet).toHaveBeenCalledWith('');
    expect(clearSpy).toHaveBeenCalledTimes(1);
  });

  it('hotSwitchToLoadedWallet returns false if target wallet is not loaded or unload fails', async () => {
    const rpcNotLoaded = {
      listWallets: vi.fn().mockResolvedValue(['']),
      loadWallet: vi.fn(),
      unloadWallet: vi.fn(),
    };
    expect(
      await hotSwitchToLoadedWallet('/missing/wallet', rpcNotLoaded)
    ).toBe(false);

    const rpcUnloadError = {
      listWallets: vi.fn().mockResolvedValue(['', '/new']),
      loadWallet: vi.fn(),
      unloadWallet: vi.fn().mockRejectedValue(new Error('busy')),
    };
    expect(await hotSwitchToLoadedWallet('/new', rpcUnloadError)).toBe(false);
  });

  it('hotSwitchToWalletFile loads target directory and unloads previous wallet', async () => {
    const clearSpy = vi.spyOn(lruCache, 'clear');
    const rpcClient = {
      listWallets: vi
        .fn()
        .mockResolvedValueOnce([''])
        .mockResolvedValueOnce(['', '/wallets/w2'])
        .mockResolvedValueOnce(['/wallets/w2']),
      loadWallet: vi
        .fn()
        .mockRejectedValueOnce(new Error('not found'))
        .mockResolvedValueOnce({ name: '/wallets/w2', warning: '' }),
      unloadWallet: vi.fn().mockResolvedValue(undefined),
    };

    const ok = await hotSwitchToWalletFile('/wallets/w2/wallet.dat', rpcClient);

    expect(ok).toBe(true);
    expect(rpcClient.loadWallet).toHaveBeenNthCalledWith(
      1,
      '/wallets/w2/wallet.dat'
    );
    expect(rpcClient.loadWallet).toHaveBeenNthCalledWith(2, '/wallets/w2');
    expect(rpcClient.unloadWallet).toHaveBeenCalledWith('');
    expect(clearSpy).toHaveBeenCalledTimes(1);
  });

  it('hotSwitchToWalletFile returns true immediately when target is already sole loaded wallet', async () => {
    const rpcClient = {
      listWallets: vi.fn().mockResolvedValue(['/wallets/w1']),
      loadWallet: vi.fn(),
      unloadWallet: vi.fn(),
    };

    const ok = await hotSwitchToWalletFile('/wallets/w1/wallet.dat', rpcClient);
    expect(ok).toBe(true);
    expect(rpcClient.loadWallet).not.toHaveBeenCalled();
    expect(rpcClient.unloadWallet).not.toHaveBeenCalled();
  });

  it('hotSwitchToWalletFile returns false when loadwallet fails so caller falls back to restart', async () => {
    const rpcClient = {
      listWallets: vi.fn().mockResolvedValue(['']),
      loadWallet: vi.fn().mockRejectedValue(new Error('corrupt wallet')),
      unloadWallet: vi.fn(),
    };

    const ok = await hotSwitchToWalletFile('/bad/wallet.dat', rpcClient);
    expect(ok).toBe(false);
    expect(rpcClient.unloadWallet).not.toHaveBeenCalled();
  });
});

describe('Wallet hot-switch saga flows', () => {
  it('handleCreateWalletStart skips node restart when hotSwitchToLoadedWallet succeeds', () => {
    const gen: any = handleCreateWalletStart({
      payload: { passphrase: 'secret' },
    });

    expect(gen.next().value.type).toBe('CALL'); // createNewWallet
    expect(
      gen.next({ success: true, walletName: '/wallets/hd1' }).value
    ).toEqual(call(hotSwitchToLoadedWallet, '/wallets/hd1'));

    expect(gen.next(true).value).toEqual(put(fetchWalletReset()));
    expect(gen.next().value).toEqual(put(setIsWalletCreatedRequest(true)));
    expect(gen.next().value.type).toBe('CALL'); // enableMenuResetWalletBtn
    expect(gen.next().value).toEqual(put(encryptWalletSuccess()));
    expect(gen.next().value).toEqual(put(setWalletEncrypted(true)));
    expect(gen.next().value).toEqual(put(createWalletSuccess()));
    // Refreshes wallet data without ever calling shutDownNode or restartNodeSync
    const restEffects: any[] = [];
    let step = gen.next();
    while (!step.done) {
      restEffects.push(step.value);
      step = gen.next();
    }
    expect(restEffects).not.toContainEqual(put(restartModal()));
    expect(restEffects).not.toContainEqual(call(shutDownNode));
    expect(restEffects).not.toContainEqual(call(restartNodeSync));
  });

  it('handleCreateWalletStart falls back to node restart when hotSwitchToLoadedWallet returns false', () => {
    const gen: any = handleCreateWalletStart({
      payload: { passphrase: 'secret' },
    });

    gen.next(); // createNewWallet
    expect(
      gen.next({ success: true, walletName: '/wallets/hd1' }).value
    ).toEqual(call(hotSwitchToLoadedWallet, '/wallets/hd1'));
    expect(gen.next(false).value).toEqual(put(restartModal()));
    expect(gen.next().value).toEqual(delay(0));
    expect(gen.next().value).toEqual(call(shutDownNode));
    expect(gen.throw(new Error('shutdown failed')).value).toEqual(
      put(closeErrorModal())
    );
  });

  it('restoreWalletStep hot-switches without restarting when targetWalletPath succeeds', () => {
    const gen: any = restoreWalletStep('/wallets/recent/wallet.dat');

    expect(gen.next().value).toEqual(
      call(hotSwitchToWalletFile, '/wallets/recent/wallet.dat')
    );
    expect(gen.next(true).value.type).toBe('CALL'); // enableMenuResetWalletBtn
    expect(gen.next().value).toEqual(put(fetchWalletReset()));
    expect(gen.next().value.type).toBe('CALL'); // checkWalletEncryption
    expect(gen.next(true).value).toEqual(put(setWalletEncrypted(true)));

    const restEffects: any[] = [];
    let step = gen.next();
    while (!step.done) {
      restEffects.push(step.value);
      step = gen.next();
    }
    expect(restEffects).toContainEqual(put({ type: restoreWalletSuccess.type }));
    expect(restEffects).not.toContainEqual(put(restartModal()));
    expect(restEffects).not.toContainEqual(call(shutDownNode));
  });
});
