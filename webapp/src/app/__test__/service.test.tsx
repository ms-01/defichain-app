import * as service from '../service';
import {
  mockIpcRenderer,
  mockisElectron,
  mockAxios,
} from '../../utils/testUtils/mockUtils';
import HttpStatus from 'http-status-codes';
import testData from './testData.json';
import * as RpcService from '../../containers/RpcConfiguration/service';
import store from '../rootStore';
import lruCache from '../../utils/lruCache';

describe('App Service', () => {
  let ipc;
  let isElectron;
  beforeEach(() => {
    ipc = mockIpcRenderer();
    isElectron = mockisElectron();
  });
  afterEach(() => {
    ipc.mockRestore();
    isElectron.mockRestore();
  });
  afterAll(vi.clearAllMocks);
  it('should check for getRpcConfig', () => {
    const sendSync = vi.fn().mockReturnValue(testData.getRpcConfig);
    isElectron.mockReturnValue(true);
    ipc.mockReturnValue({
      sendSync,
    });
    const data = service.getRpcConfig();
    expect(data).toEqual(testData.getRpcConfig);
    expect(sendSync).toHaveBeenCalledTimes(1);
    expect(ipc).toHaveBeenCalledTimes(1);
  });
  it('should check for if iselectron is false', async () => {
    const data = await service.getRpcConfig();
    expect(data).toEqual({
      success: true,
      data: {},
    });
  });

  it('should check for stopNode', () => {
    const sendSync = vi.fn().mockReturnValue(testData.getRpcConfig);
    isElectron.mockReturnValue(true);
    ipc.mockReturnValue({
      sendSync,
    });
    const data = service.stopNode();
    expect(data).toEqual(testData.getRpcConfig);
    expect(sendSync).toHaveBeenCalledTimes(1);
    expect(ipc).toHaveBeenCalledTimes(1);
  });
  it('should check for stopNode if iselectron is false', async () => {
    const data = await service.stopNode();
    expect(data).toEqual({
      success: true,
      data: {},
    });
  });

  it('should check for importWallet', async () => {
    const post = vi.fn().mockResolvedValue({
      status: HttpStatus.OK,
    });
    mockAxios(post);
    await service.importWallet(["m/44'/0'/0'/0/1"]);
    expect(post).toHaveBeenCalledTimes(3);
  });

  it('should check for importWallet', async () => {
    const post = vi.fn().mockRejectedValue({});
    mockAxios(post);
    try {
      await service.importWallet(["m/44'/0'/0'/0/1"]);
    } catch (err) {
      expect(err).toEqual({});
      expect(post).toHaveBeenCalledTimes(1);
    }
  });

  it('start node', () => {
    const res = {
      success: true,
    };
    const send = vi.fn();
    const spyon = vi
      .spyOn(RpcService, 'isBlockchainStarted')
      .mockImplementation(async () => {});
    const on = vi.fn((action, callback) => callback(null, res));
    ipc.mockReturnValue({
      send,
      on,
    });
    service.startNode({});
    expect(send).toHaveBeenCalledTimes(1);
    expect(on).toHaveBeenCalledTimes(1);
    expect(spyon).toHaveBeenCalledTimes(1);
  });

  it('start node is false', () => {
    const res = {
      success: false,
    };
    const send = vi.fn();
    const spyon = vi
      .spyOn(RpcService, 'isBlockchainStarted')
      .mockImplementation(async () => {});
    const on = vi.fn((action, callback) => callback(null, res));
    ipc.mockReturnValue({
      send,
      on,
    });
    service.startNode({});
    expect(send).toHaveBeenCalledTimes(1);
    expect(on).toHaveBeenCalledTimes(1);
    expect(spyon).toHaveBeenCalledTimes(1);
  });

  describe('onSetAppNodeVersionRequest', () => {
    let getStateSpy;
    beforeEach(() => {
      lruCache.clear();
      getStateSpy = vi.spyOn(store, 'getState').mockReturnValue({
        app: {
          activeNetwork: 'main',
          rpcConfig: {
            rpcuser: 'user',
            rpcpassword: 'password',
            rpcconnect: '127.0.0.1',
            main: { rpcport: 8554 },
          },
        },
      } as any);
    });
    afterEach(() => {
      getStateSpy.mockRestore();
    });

    it('preserves prerelease suffix from subversion string', async () => {
      isElectron.mockReturnValue(true);
      const post = vi.fn().mockResolvedValue({
        data: { result: { subversion: '/DeFiChain:4.2.7-beta9/' } },
      });
      mockAxios(post);
      const version = await service.onSetAppNodeVersionRequest();
      expect(version).toBe('4.2.7-beta9');
    });

    it('returns standard release version cleanly', async () => {
      isElectron.mockReturnValue(true);
      const post = vi.fn().mockResolvedValue({
        data: { result: { subversion: '/DeFiChain:4.2.7/' } },
      });
      mockAxios(post);
      const version = await service.onSetAppNodeVersionRequest();
      expect(version).toBe('4.2.7');
    });

    it('strips a leading v prefix before a digit without dropping prerelease suffix', async () => {
      isElectron.mockReturnValue(true);
      const post = vi.fn().mockResolvedValue({
        data: { result: { subversion: '/DeFiChain:v4.2.7-beta9/' } },
      });
      mockAxios(post);
      const version = await service.onSetAppNodeVersionRequest();
      expect(version).toBe('4.2.7-beta9');
    });

    it('returns empty string when subversion is missing or not in electron', async () => {
      isElectron.mockReturnValue(true);
      const post = vi.fn().mockResolvedValue({
        data: { result: {} },
      });
      mockAxios(post);
      expect(await service.onSetAppNodeVersionRequest()).toBe('');

      isElectron.mockReturnValue(false);
      expect(await service.onSetAppNodeVersionRequest()).toBe('');
    });
  });
});
