import * as service from '../service';
import * as Utility from '../../../utils/utility';
import store from '../../../app/rootStore';
import { setStats } from '../../RpcConfiguration/reducer';
import { mockAxios } from '../../../utils/testUtils/mockUtils';

describe('SyncStatus page service unit test', () => {
  let getTotalBlocksSpy: any;
  let dispatchSpy: any;

  const mockRpcState = () =>
    vi.spyOn(store, 'getState').mockReturnValue({
      app: {
        activeNetwork: 'main',
        rpcConfig: {
          rpcuser: 'testuser',
          rpcpassword: 'testpassword',
          rpcconnect: '127.0.0.1',
          main: {
            rpcport: 8555,
          },
        },
      },
    } as any);

  const mockRpcPost = (
    handlers: Record<string, () => Promise<any>>
  ): ReturnType<typeof vi.fn> => {
    const post = vi.fn().mockImplementation((_url: string, body: any) => {
      const method = body?.method;
      if (handlers[method]) {
        return handlers[method]();
      }
      return Promise.reject(new Error(`Unexpected RPC method: ${method}`));
    });
    mockAxios(post);
    return post;
  };

  beforeEach(() => {
    mockRpcState();
    getTotalBlocksSpy = vi.spyOn(Utility, 'getTotalBlocks');
    dispatchSpy = vi.spyOn(store, 'dispatch');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('getPeerSyncTargetHeight', () => {
    it('ignores peers below 4.2.7 even when they report a higher startingheight', () => {
      const peers = [
        { subver: '/DeFiChain:4.2.6/', startingheight: 999999 },
        { subver: '/DeFiChain:4.2.5/', startingheight: 999998 },
        { subver: '/DeFiChain:3.2.10/', startingheight: 950000 },
        { subver: '/DeFiChain:4.2.7/', startingheight: 557100 },
        { subver: '/DeFiChain:4.2.8/', startingheight: 557147 },
        { subver: '/DeFiChain:4.3.0/', startingheight: 557120 },
      ];

      expect(service.getPeerSyncTargetHeight(peers)).toBe(557147);
    });

    it('returns 0 when no peers satisfy >= 4.2.7 in the same major line', () => {
      const peers = [
        { subver: '/DeFiChain:4.2.6/', startingheight: 999999 },
        { subver: '/DeFiChain:4.2.7-beta9/', startingheight: 999998 },
        { subver: '/DeFiChain:5.0.0/', startingheight: 999997 },
        { subver: '', startingheight: 999996 },
        { subver: 'malformed', startingheight: 999995 },
        { startingheight: 999994 },
      ];

      expect(service.getPeerSyncTargetHeight(peers)).toBe(0);
    });

    it('ignores non-finite, zero, negative, or missing startingheight values', () => {
      const peers = [
        { subver: '/DeFiChain:4.2.7/', startingheight: NaN },
        { subver: '/DeFiChain:4.2.7/', startingheight: Infinity },
        { subver: '/DeFiChain:4.2.7/', startingheight: -10 },
        { subver: '/DeFiChain:4.2.7/', startingheight: 0 },
        { subver: '/DeFiChain:4.2.7/' },
        { subver: '/DeFiChain:4.2.7/', startingheight: 420000 },
      ];

      expect(service.getPeerSyncTargetHeight(peers)).toBe(420000);
    });

    it('returns 0 for empty or invalid peer list', () => {
      expect(service.getPeerSyncTargetHeight([])).toBe(0);
      expect(service.getPeerSyncTargetHeight(null as any)).toBe(0);
    });
  });

  describe('resolveSyncTarget', () => {
    it('prefers nodeHeaders over oceanBlocks and peerHeight', () => {
      expect(
        service.resolveSyncTarget({
          nodeHeaders: 500000,
          oceanBlocks: 600000,
          peerHeight: 700000,
        })
      ).toBe(500000);
    });

    it('falls back to oceanBlocks when nodeHeaders is unavailable or 0', () => {
      expect(
        service.resolveSyncTarget({
          nodeHeaders: 0,
          oceanBlocks: 600000,
          peerHeight: 700000,
        })
      ).toBe(600000);
    });

    it('falls back to peerHeight when nodeHeaders and oceanBlocks are unavailable', () => {
      expect(
        service.resolveSyncTarget({
          nodeHeaders: 0,
          oceanBlocks: 0,
          peerHeight: 557147,
        })
      ).toBe(557147);
    });

    it('returns 0 when no valid sync target is available', () => {
      expect(
        service.resolveSyncTarget({
          nodeHeaders: NaN,
          oceanBlocks: -1,
          peerHeight: 0,
        })
      ).toBe(0);
    });
  });

  const blockchainInfoResponse = (blocks: number, headers: number) =>
    Promise.resolve({
      data: {
        result: {
          blocks,
          headers,
          initialblockdownload: false,
        },
      },
    });

  describe('getBlockSyncInfo', () => {
    it('prefers node headers when Ocean is unreachable and old peers report higher heights', async () => {
      const post = mockRpcPost({
        getblockchaininfo: () => blockchainInfoResponse(557147, 557147),
        getpeerinfo: () =>
          Promise.resolve({
            data: {
              result: [
                { subver: '/DeFiChain:4.2.6/', startingheight: 999999 },
                { subver: '/DeFiChain:4.2.7/', startingheight: 557147 },
              ],
            },
          }),
      });
      getTotalBlocksSpy.mockRejectedValue(new Error('Ocean unreachable'));

      const result = await service.getBlockSyncInfo();

      expect(result).toEqual({
        latestSyncedBlock: 557147,
        latestBlock: 557147,
        syncedPercentage: '100.00',
      });
      expect(
        post.mock.calls.some((call) => call[1]?.method === 'getpeerinfo')
      ).toBe(false);
    });

    it('falls back to >= 4.2.7 peer startingheight when Ocean is unreachable and node headers are 0', async () => {
      const post = mockRpcPost({
        getblockchaininfo: () => blockchainInfoResponse(557100, 0),
        getpeerinfo: () =>
          Promise.resolve({
            data: {
              result: [
                { subver: '/DeFiChain:4.2.6/', startingheight: 999999 },
                { subver: '/DeFiChain:4.2.5/', startingheight: 888888 },
                { subver: '/DeFiChain:4.2.7/', startingheight: 557147 },
                { subver: '/DeFiChain:4.2.8/', startingheight: 557200 },
              ],
            },
          }),
      });
      getTotalBlocksSpy.mockRejectedValue(new Error('Ocean unreachable'));

      const result = await service.getBlockSyncInfo();

      expect(result).toEqual({
        latestSyncedBlock: 557100,
        latestBlock: 557200,
        syncedPercentage: '99.98',
      });
      expect(
        post.mock.calls.filter((call) => call[1]?.method === 'getpeerinfo')
          .length
      ).toBe(1);
    });

    it('falls back to getLatestSyncedBlock and filtered peers if getBlockChainInfo fails', async () => {
      mockRpcPost({
        getblockchaininfo: () => Promise.reject(new Error('RPC error')),
        getblockcount: () => Promise.resolve({ data: { result: 557147 } }),
        getpeerinfo: () =>
          Promise.resolve({
            data: {
              result: [
                { subver: '/DeFiChain:4.2.6/', startingheight: 999999 },
                { subver: '/DeFiChain:4.2.7/', startingheight: 557147 },
              ],
            },
          }),
      });
      getTotalBlocksSpy.mockRejectedValue(new Error('Ocean unreachable'));

      const result = await service.getBlockSyncInfo();

      expect(result).toEqual({
        latestSyncedBlock: 557147,
        latestBlock: 557147,
        syncedPercentage: '100.00',
      });
    });

    it('still dispatches setStats when Ocean is reachable while preferring node headers', async () => {
      const statsData = { count: { blocks: 600000 } };
      const post = mockRpcPost({
        getblockchaininfo: () => blockchainInfoResponse(557147, 557147),
      });
      getTotalBlocksSpy.mockResolvedValue({ data: statsData });

      const result = await service.getBlockSyncInfo();

      expect(dispatchSpy).toHaveBeenCalledWith(setStats(statsData));
      expect(result).toEqual({
        latestSyncedBlock: 557147,
        latestBlock: 557147,
        syncedPercentage: '100.00',
      });
      expect(
        post.mock.calls.some((call) => call[1]?.method === 'getpeerinfo')
      ).toBe(false);
    });

    it('uses Ocean count.blocks when node headers are 0 and Ocean is reachable', async () => {
      const statsData = { count: { blocks: 557200 } };
      const post = mockRpcPost({
        getblockchaininfo: () => blockchainInfoResponse(557100, 0),
      });
      getTotalBlocksSpy.mockResolvedValue({ data: statsData });

      const result = await service.getBlockSyncInfo();

      expect(dispatchSpy).toHaveBeenCalledWith(setStats(statsData));
      expect(result).toEqual({
        latestSyncedBlock: 557100,
        latestBlock: 557200,
        syncedPercentage: '99.98',
      });
      expect(
        post.mock.calls.some((call) => call[1]?.method === 'getpeerinfo')
      ).toBe(false);
    });

    it('returns 0.00 syncedPercentage when latestBlock is 0 instead of NaN or Infinity', async () => {
      mockRpcPost({
        getblockchaininfo: () => blockchainInfoResponse(100, 0),
        getpeerinfo: () =>
          Promise.resolve({
            data: {
              result: [{ subver: '/DeFiChain:4.2.6/', startingheight: 999999 }],
            },
          }),
      });
      getTotalBlocksSpy.mockRejectedValue(new Error('Ocean unreachable'));

      const result = await service.getBlockSyncInfo();

      expect(result).toEqual({
        latestSyncedBlock: 100,
        latestBlock: 0,
        syncedPercentage: '0.00',
      });
    });
  });
});
