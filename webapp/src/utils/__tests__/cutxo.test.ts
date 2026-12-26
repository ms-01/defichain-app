import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BigNumber } from 'bignumber.js';
import store from '../../app/rootStore';
import lruCache from '../lruCache';
import { mockAxios } from '../testUtils/mockUtils';
import { construct } from '../cutxo';
import {
  listUnspentOne,
  listUnspentTwo,
  walletCreateFundedPsbt,
  walletProcessPsbt,
  decodeRawTransaction,
  finalizePsbt,
  expected,
} from './testData.json';

describe('cutxo', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(lruCache, 'get').mockReturnValue(undefined);
    const baseState = store.getState();
    vi.spyOn(store, 'getState').mockImplementation(() => ({
      ...baseState,
      app: {
        ...baseState.app,
        activeNetwork: 'test',
        rpcConfig: {
          rpcuser: 'testuser',
          rpcpassword: 'testpassword',
          rpcconnect: '127.0.0.1',
          test: { rpcport: '19554', rpcconnect: '127.0.0.1' },
        },
      },
    }));
  });

  const makePostMock = (
    listUnspentResp: any,
    failFirstPsbt: boolean = false
  ) => {
    let psbtCalls = 0;
    return vi.fn((_url: string, body: any) => {
      switch (body?.method) {
        case 'getbestblockhash':
          return Promise.resolve({
            data: { result: '0'.repeat(64), error: null, id: '1' },
          });
        case 'listunspent':
          return Promise.resolve({ data: listUnspentResp });
        case 'walletcreatefundedpsbt':
          psbtCalls += 1;
          if (failFirstPsbt && psbtCalls === 1) {
            return Promise.reject({ message: 'Transaction too large' });
          }
          return Promise.resolve({ data: walletCreateFundedPsbt });
        case 'walletprocesspsbt':
          return Promise.resolve({ data: walletProcessPsbt });
        case 'finalizepsbt':
          return Promise.resolve({ data: finalizePsbt });
        case 'decoderawtransaction':
          return Promise.resolve({ data: decodeRawTransaction });
        default:
          return Promise.reject(
            new Error(`Unexpected RPC method: ${body?.method}`)
          );
      }
    });
  };

  it('consolidates UTXOs in one pass without generating a new address', async () => {
    const post = makePostMock(listUnspentOne, false);
    mockAxios(post);

    const test = await construct({
      maximumAmount: new BigNumber(1000),
      maximumCount: new BigNumber(650),
      feeRate: new BigNumber(0.1),
    });

    expect(
      post.mock.calls.some((call) => call[1]?.method === 'getnewaddress')
    ).toBe(false);
    expect(test).toEqual(expected.cutxo.one_time_inside_loop);
  });

  it('retries with smaller UTXO slice on Transaction too large without generating a new address', async () => {
    const post = makePostMock(listUnspentTwo, true);
    mockAxios(post);

    const test = await construct({
      maximumAmount: new BigNumber(1000),
      maximumCount: new BigNumber(650),
      feeRate: new BigNumber(0.1),
    });

    expect(
      post.mock.calls.some((call) => call[1]?.method === 'getnewaddress')
    ).toBe(false);
    expect(test).toEqual(expected.cutxo.multiple_time_inside_loop);
  });
});
