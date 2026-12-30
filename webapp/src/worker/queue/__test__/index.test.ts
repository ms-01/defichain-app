import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import axios from 'axios';
import {
  FORCE_KILL_QUEUE_AND_SHUTDOWN,
  ON_CLOSE_RPC_CLIENT,
} from '@defi_types/ipcEvents';
import store from '../../../app/rootStore';
import {
  enqueueHistoryRpc,
  getHistoryQueueStats,
  resetHistoryQueueForTests,
} from '../../../utils/accountHistoryQueue';
import { shutDownNode, triggerNodeShutdown } from '../index';

describe('worker/queue shutDownNode & triggerNodeShutdown', () => {
  const mockPost = vi.fn();
  const mockIpcSend = vi.fn();
  const mockIpcOn = vi.fn();
  const mockIpcRemoveAllListeners = vi.fn();
  let originalRequire: any;

  beforeEach(() => {
    vi.clearAllMocks();
    resetHistoryQueueForTests();

    originalRequire = (window as any).require;
    (window as any).require = vi.fn(() => ({
      ipcRenderer: {
        send: mockIpcSend,
        on: mockIpcOn,
        removeAllListeners: mockIpcRemoveAllListeners,
      },
    }));

    vi.spyOn(axios, 'create').mockReturnValue({
      post: mockPost,
    } as any);

    const baseState = store.getState();
    vi.spyOn(store, 'getState').mockReturnValue({
      ...baseState,
      app: {
        ...baseState.app,
        isRunning: true,
        rpcConfig: {
          ...baseState.app.rpcConfig,
          rpcconnect: '127.0.0.1',
          rpcport: '8554',
          rpcuser: 'u',
          rpcpassword: 'p',
        },
      },
      wallet: {
        ...baseState.wallet,
        isWalletEncrypted: true,
        isWalletUnlocked: true,
      },
    } as any);
  });

  afterEach(() => {
    (window as any).require = originalRequire;
    vi.restoreAllMocks();
  });

  it('ignores walletlock errors (e.g. HTTP 404 with no wallet loaded) and still calls stop() cleanly', async () => {
    const dispatchSpy = vi.spyOn(store, 'dispatch');
    mockPost.mockImplementation(async (_path: string, body: any) => {
      if (body.method === 'walletlock') {
        throw {
          message: 'Request failed with status code 404',
          response: { status: 404 },
        };
      }
      if (body.method === 'stop') {
        return { data: { result: 'DeFi Blockchain server stopping' } };
      }
      return { data: { result: null } };
    });

    const result = await shutDownNode();

    const calledMethods = mockPost.mock.calls.map((c) => c[1].method);
    expect(calledMethods).toEqual(['walletlock', 'stop']);
    expect(result).toBe('DeFi Blockchain server stopping');
    expect(mockIpcSend).not.toHaveBeenCalledWith(FORCE_KILL_QUEUE_AND_SHUTDOWN);
    expect(dispatchSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'wallet/unlockWalletSuccess',
        payload: false,
      })
    );
  });

  it('never sends FORCE_KILL_QUEUE_AND_SHUTDOWN when rpcClient.stop() fails', async () => {
    mockPost.mockImplementation(async (_path: string, body: any) => {
      if (body.method === 'walletlock') {
        return { data: { result: null } };
      }
      throw {
        message: 'Request failed with status code 404',
        response: { status: 404, data: { error: { code: -18 } } },
      };
    });

    await expect(shutDownNode()).resolves.toBeUndefined();
    expect(mockIpcSend).not.toHaveBeenCalledWith(FORCE_KILL_QUEUE_AND_SHUTDOWN);
  });

  it('does not permanently lock accountHistoryQueue during node restart (shutDownNode default)', async () => {
    mockPost.mockResolvedValue({
      data: { result: 'DeFi Blockchain server stopping' },
    });

    await shutDownNode();

    expect(getHistoryQueueStats().shutdownRequested).toBe(false);
    const value = await enqueueHistoryRpc('after-restart', async () => 'ok');
    expect(value).toBe('ok');
  });

  it('marks accountHistoryQueue as shutting down on app exit (triggerNodeShutdown)', async () => {
    mockPost.mockResolvedValue({
      data: { result: 'DeFi Blockchain server stopping' },
    });

    await triggerNodeShutdown(true);

    expect(getHistoryQueueStats().shutdownRequested).toBe(true);
    expect(mockIpcSend).toHaveBeenCalledWith(ON_CLOSE_RPC_CLIENT);
    expect(mockIpcSend).not.toHaveBeenCalledWith(FORCE_KILL_QUEUE_AND_SHUTDOWN);
  });
});
