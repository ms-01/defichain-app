import axios from 'axios';
import BigNumber from 'bignumber.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import store from '../../../app/rootStore';
import lruCache from '../../../utils/lruCache';
import * as service from '../service';

const makeRpcState = (baseState: any) => ({
  ...baseState,
  app: {
    ...baseState.app,
    activeNetwork: 'test',
    rpcConfig: {
      rpcuser: 'testuser',
      rpcpassword: 'testpassword',
      rpcconnect: '127.0.0.1',
      test: { rpcport: 19554, rpcconnect: '127.0.0.1' },
    },
  },
});

describe('Convert service helpers', () => {
  let postMock: ReturnType<typeof vi.fn<(url: string, body: any) => Promise<any>>>;
  let accountsResponse: any[];
  let blockCounter = 0;

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(lruCache, 'get').mockReturnValue(undefined);
    blockCounter += 1;
    const blockHash = blockCounter.toString(16).padStart(64, '0');
    const baseState = store.getState();
    const mockState = makeRpcState(baseState);
    vi.spyOn(store, 'getState').mockImplementation(() => mockState);
    accountsResponse = [
      {
        key: 'bcrt1qaddr1@0',
        owner: { addresses: ['bcrt1qaddr1'] },
        amount: { '0': 5 },
      },
    ];
    postMock = vi.fn((_url: string, body: any) => {
      const ok = (result: any) =>
        Promise.resolve({ data: { result, error: null, id: body.id || '1' } });
      switch (body.method) {
        case 'getbestblockhash':
          return ok(blockHash);
        case 'getbalance':
          return ok(10);
        case 'listreceivedbyaddress':
          return ok([
            {
              address: 'bcrt1qaddr1',
              label: 'Main',
              amount: 10,
              confirmations: 1,
            },
          ]);
        case 'getnewaddress':
          return ok('bcrt1qconvert000000000000000000000000000000');
        case 'listaccounts': {
          const opts = body.params?.[0] || {};
          if (opts.including_start === false) {
            return ok([]);
          }
          return ok(accountsResponse);
        }
        case 'gettoken':
          return ok({
            '0': {
              symbol: 'DFI',
              symbolKey: 'DFI',
              name: 'Default Defi token',
              isDAT: true,
              isLPS: false,
            },
          });
        case 'listtokens': {
          const opts = body.params?.[0] || {};
          if (opts.including_start === false) {
            return ok({});
          }
          return ok({
            '0': {
              symbol: 'DFI',
              symbolKey: 'DFI',
              name: 'Default Defi token',
              isDAT: true,
              isLPS: false,
            },
          });
        }
        case 'getaddressinfo':
          return ok({
            address: body.params?.[0],
            ismine: true,
            solvable: true,
            iswatchonly: false,
          });
        case 'utxostoaccount':
          return ok('a'.repeat(64));
        case 'accounttoutxos':
          return ok('b'.repeat(64));
        case 'sendtokenstoaddress':
          return ok('c'.repeat(64));
        case 'gettransaction':
          return ok({
            blockhash: '0'.repeat(64),
            confirmations: 1,
          });
        default:
          return ok(null);
      }
    });
    vi.spyOn(axios, 'create').mockReturnValue({
      post: postMock,
      interceptors: {
        request: { use: vi.fn() },
        response: { use: vi.fn() },
      },
    } as any);
  });

  const callsFor = (method: string) =>
    postMock.mock.calls.filter((call) => call[1]?.method === method);

  it('convertUtxosToAccount uses existing wallet address and never calls getnewaddress', async () => {
    const txid = await service.convertUtxosToAccount(new BigNumber('3.25'));
    expect(txid).toBe('a'.repeat(64));
    expect(callsFor('getnewaddress')).toHaveLength(0);
    expect(callsFor('utxostoaccount')).toHaveLength(1);
    expect(callsFor('utxostoaccount')[0][1].params).toEqual([
      {
        bcrt1qaddr1: '3.25000000@DFI',
      },
    ]);
  });

  it('convertUtxosToAccount uses explicit targetAddress without calling getnewaddress', async () => {
    const txid = await service.convertUtxosToAccount(
      new BigNumber('1.5'),
      'bcrt1qexplicit0000000000000000000000000000'
    );
    expect(txid).toBe('a'.repeat(64));
    expect(callsFor('getnewaddress')).toHaveLength(0);
    expect(callsFor('utxostoaccount')[0][1].params).toEqual([
      {
        bcrt1qexplicit0000000000000000000000000000: '1.50000000@DFI',
      },
    ]);
  });

  it('convertUtxosToAccount throws clearly when wallet has no existing address', async () => {
    const origImpl = postMock.getMockImplementation()!;
    accountsResponse = [];
    postMock.mockImplementation((url: string, body: any) => {
      if (body.method === 'listreceivedbyaddress') {
        return Promise.resolve({
          data: { result: [], error: null, id: body.id || '1' },
        });
      }
      return origImpl(url, body);
    });

    await expect(
      service.convertUtxosToAccount(new BigNumber('1'))
    ).rejects.toThrow(/wallet address is required/i);
    expect(callsFor('getnewaddress')).toHaveLength(0);
    expect(callsFor('utxostoaccount')).toHaveLength(0);
  });

  it('convertUtxosToAccount skips unsolvable addresses and rejects explicit unsolvable target before utxostoaccount', async () => {
    const origImpl = postMock.getMockImplementation()!;
    postMock.mockImplementation((url: string, body: any) => {
      if (body.method === 'listreceivedbyaddress') {
        return Promise.resolve({
          data: {
            result: [
              { address: 'dUnsolvableAddr', label: 'imp', amount: 0, confirmations: 1 },
              { address: 'bcrt1qsolvable1', label: 'imp', amount: 0, confirmations: 1 },
            ],
            error: null,
            id: body.id || '1',
          },
        });
      }
      if (body.method === 'getaddressinfo') {
        const addr = body.params?.[0];
        return Promise.resolve({
          data: {
            result: {
              address: addr,
              ismine: true,
              solvable: addr !== 'dUnsolvableAddr',
              iswatchonly: false,
            },
            error: null,
            id: body.id || '1',
          },
        });
      }
      return origImpl(url, body);
    });

    const txid = await service.convertUtxosToAccount(new BigNumber('2'));
    expect(txid).toBe('a'.repeat(64));
    expect(callsFor('utxostoaccount')).toHaveLength(1);
    expect(callsFor('utxostoaccount')[0][1].params).toEqual([
      { bcrt1qsolvable1: '2.00000000@DFI' },
    ]);

    await expect(
      service.convertUtxosToAccount(new BigNumber('2'), 'dUnsolvableAddr')
    ).rejects.toThrow(/solvable=false/i);
    expect(callsFor('utxostoaccount')).toHaveLength(1);
  });

  it('estimateConvertFee never calls getnewaddress even when no address exists', async () => {
    const origImpl = postMock.getMockImplementation()!;
    accountsResponse = [];
    postMock.mockImplementation((url: string, body: any) => {
      if (body.method === 'listreceivedbyaddress') {
        return Promise.resolve({
          data: { result: [], error: null, id: body.id || '1' },
        });
      }
      return origImpl(url, body);
    });

    const fee = await service.estimateConvertFee(new BigNumber('10'));
    expect(fee.toFixed(4)).toBe('0.0001');
    expect(callsFor('getnewaddress')).toHaveLength(0);
  });

  it('convertAccountToUtxos converts directly when a single address covers amount', async () => {
    const txid = await service.convertAccountToUtxos(new BigNumber('2.5'));
    expect(txid).toBe('b'.repeat(64));
    expect(callsFor('sendtokens')).toHaveLength(0);
    expect(callsFor('accounttoutxos')).toHaveLength(1);
    expect(callsFor('accounttoutxos')[0][1].params).toEqual([
      'bcrt1qaddr1',
      { bcrt1qaddr1: '2.50000000@DFI' },
      [],
    ]);
  });

  it('convertAccountToUtxos consolidates when DFI is split across addresses', async () => {
    accountsResponse = [
      {
        key: 'bcrt1qaddr1@0',
        owner: { addresses: ['bcrt1qaddr1'] },
        amount: { '0': 3 },
      },
      {
        key: 'bcrt1qaddr2@0',
        owner: { addresses: ['bcrt1qaddr2'] },
        amount: { '0': 2 },
      },
    ];
    const onConsolidating = vi.fn();
    const txid = await service.convertAccountToUtxos(
      new BigNumber('4'),
      onConsolidating
    );
    expect(onConsolidating).toHaveBeenCalledTimes(1);
    expect(callsFor('sendtokenstoaddress')).toHaveLength(1);
    expect(callsFor('accounttoutxos')).toHaveLength(1);
    expect(txid).toBe('b'.repeat(64));
  });

  it('convertAccountToUtxos propagates consolidation errors instead of swallowing them', async () => {
    accountsResponse = [
      {
        key: 'bcrt1qaddr1@0',
        owner: { addresses: ['bcrt1qaddr1'] },
        amount: { '0': 3 },
      },
      {
        key: 'bcrt1qaddr2@0',
        owner: { addresses: ['bcrt1qaddr2'] },
        amount: { '0': 2 },
      },
    ];
    const origImpl = postMock.getMockImplementation()!;
    postMock.mockImplementation((url: string, body: any) => {
      if (body.method === 'sendtokenstoaddress') {
        return Promise.reject(
          new Error('Consolidation failed: insufficient fee')
        );
      }
      return origImpl(url, body);
    });

    await expect(
      service.convertAccountToUtxos(new BigNumber('4'))
    ).rejects.toThrow('Consolidation failed: insufficient fee');
    expect(callsFor('accounttoutxos')).toHaveLength(0);
  });

  it('convertAccountToUtxos throws when amount exceeds account balance', async () => {
    await expect(
      service.convertAccountToUtxos(new BigNumber('10'))
    ).rejects.toThrow('Insufficient DFI in account');
    expect(callsFor('accounttoutxos')).toHaveLength(0);
  });
});
