import * as service from '../service';
import {
  getBalance,
  getBalances,
  getNewAddress,
  listtransaction,
  walletInfo,
  expected,
  handleRemoveReceiveTxns,
} from './testData.json';
import * as log from '../../../utils/electronLogger';
import {
  mockPersistentStore,
  mockAxios,
} from '../../../utils/testUtils/mockUtils';
import { MAINNET } from '../../../constants';
import BigNumber from 'bignumber.js';
import moment from 'moment';
import store from '../../../app/rootStore';
import lruCache from '../../../utils/lruCache';
import * as appService from '../../../app/service';
import { fetchWalletMapSuccess } from '../reducer';
describe('Wallet page service unit test', () => {
  beforeEach(() => {
    lruCache.clear();
  });
  it('should check for handleGetPaymentRequest', async () => {
    store.dispatch(
      fetchWalletMapSuccess({
        paymentRequests: [],
      } as any)
    );
    const data = await service.handleGetPaymentRequest();
    expect(data).toEqual([]);
  });

  it('should check for handleRemoveReceiveTxns', () => {
    store.dispatch(
      fetchWalletMapSuccess({
        paymentRequests: handleRemoveReceiveTxns.localStorageData,
      } as any)
    );
    const data = service.handleRemoveReceiveTxns(handleRemoveReceiveTxns.uuid);
    expect(data).toBeInstanceOf(Array);
    expect(data).toEqual(expected.handleRemoveReceiveTxns);
  });

  it('should check for handelFetchWalletTxns', async () => {
    const post = vi
      .fn()
      .mockResolvedValueOnce({
        data: { result: 'bestblockhash' },
      })
      .mockResolvedValueOnce({
        data: listtransaction,
      })
      .mockResolvedValueOnce({
        data: walletInfo,
      });
    mockAxios(post);
    const test = await service.handelFetchWalletTxns(1, 0);
    const formattedTime = moment
      .unix(listtransaction.result[0].time)
      .format('MMM D YYYY, hh:mm a');
    const formattedTimeReceived = moment
      .unix(listtransaction.result[0].timereceived)
      .format('MMM D YYYY, hh:mm a');
    expect(test).toEqual({
      ...expected.handelFetchWalletTxns,
      walletTxns: expected.handelFetchWalletTxns.walletTxns.map((tx) => ({
        ...tx,
        time: formattedTime,
        timeReceived: formattedTimeReceived,
      })),
    });
    expect(post).toHaveBeenCalledTimes(3);
  });

  it('should check for handleFetchPendingBalance', async () => {
    const post = vi
      .fn()
      .mockResolvedValueOnce({
        data: { result: 'bestblockhash' },
      })
      .mockResolvedValueOnce({
        data: getBalances,
      });
    mockAxios(post);
    const test = await service.handleFetchPendingBalance();
    expect(test).toEqual(expected.handleFetchPendingBalance);
    expect(post).toHaveBeenCalledTimes(2);
  });

  it('should check for getNewAddress', async () => {
    const post = vi.fn().mockResolvedValueOnce({
      data: getNewAddress,
    });
    const label = 'test';
    mockAxios(post);
    const test = await service.getNewAddress(label, false);
    expect(test).toBe(expected.getNewAddress);
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('should check for error in getNewAddress', async () => {
    try {
      const post = vi
        .fn()
        .mockImplementationOnce(() => Promise.reject('Error'));
      const label = 'test';
      mockAxios(post);
      const test = await service.getNewAddress(label, false);
    } catch (err) {
      expect(err).toBeTruthy();
    }
  });

  it('should check for error if invalid data is comming from getNewAddress', async () => {
    const spy = vi.spyOn(log, 'error');
    const testData = Object.assign({}, getNewAddress);
    (testData as any).result = null;
    try {
      const post = vi.fn().mockResolvedValueOnce({
        data: testData,
      });
      const label = 'test';
      mockAxios(post);
      const test = await service.getNewAddress(label, false);
    } catch (err) {
      expect(spy).toHaveBeenCalled();
      expect(err).toBeTruthy();
    }
  });

  it('should check for error sendToAddress', async () => {
    try {
      const post = vi.fn().mockRejectedValueOnce('Error');
      const toAddress = 'bcrt1qw2grcyqu9jfdwgrggtpasq0vdtwvecty4vf4jk';
      const amount = new BigNumber(10);
      mockAxios(post);
      const test = await service.sendToAddress(toAddress, amount);
    } catch (err) {
      expect(err).toBeTruthy();
    }
  });

  it('should check for error handleFetchPendingBalance', async () => {
    const spy = vi.spyOn(log, 'error');
    const testBalancesData = Object.assign({}, getBalances);
    delete (testBalancesData as any).result.mine.immature;
    try {
      const post = vi
        .fn()
        .mockResolvedValueOnce({ data: { result: 'bestblockhash' } })
        .mockResolvedValueOnce({ data: testBalancesData });
      mockAxios(post);
      const test = await service.handleFetchPendingBalance();
    } catch (err) {
      expect(spy).toHaveBeenCalled();
      expect(err).toBeTruthy();
    }
  });

  it('should check for error handleFetchWalletBalance', async () => {
    const testBalance = Object.assign({}, getBalance);
    delete (testBalance as any).result;
    const spy = vi.spyOn(log, 'error');
    try {
      const post = vi
        .fn()
        .mockResolvedValueOnce({ data: { result: 'bestblockhash' } })
        .mockResolvedValueOnce({ data: { error: null, id: 'curltest' } });
      mockAxios(post);
      const test = await service.handleFetchWalletBalance();
    } catch (err) {
      expect(spy).toHaveBeenCalled();
      expect(err).toBeTruthy();
    }
  });

  it('should check for error handleFetchWalletBalance', async () => {
    try {
      const post = vi.fn().mockRejectedValueOnce('error');
      mockAxios(post);
      const test = await service.handleFetchWalletBalance();
    } catch (err) {
      expect(err).toBeTruthy();
    }
  });

  it('should check if list of transaction is throwing error handelFetchWalletTxns', async () => {
    try {
      const post = vi
        .fn()
        .mockRejectedValueOnce('Error')
        .mockResolvedValueOnce({
          data: walletInfo,
        });
      mockAxios(post);
      const test = await service.handelFetchWalletTxns(1, 0);
    } catch (err) {
      expect(err).toBeTruthy();
    }
  });

  it('should check if get balance is throwing error handelFetchWalletTxns', async () => {
    try {
      const post = vi
        .fn()
        .mockResolvedValueOnce({
          data: listtransaction,
        })
        .mockRejectedValueOnce('Error');
      mockAxios(post);
      const test = await service.handelFetchWalletTxns(1, 0);
    } catch (err) {
      expect(err).toBeTruthy();
    }
  });

  it('should check if list data is not valid is throwing error handelFetchWalletTxns', async () => {
    const spy = vi.spyOn(log, 'error');
    const testListTransaction = Object.assign({}, listtransaction);
    delete (testListTransaction as any).result[0].address;
    try {
      const post = vi
        .fn()
        .mockResolvedValueOnce({
          data: testListTransaction,
        })
        .mockResolvedValueOnce({
          data: walletInfo,
        });
      mockAxios(post);
      const test = await service.handelFetchWalletTxns(1, 0);
    } catch (err) {
      expect(spy).toHaveBeenCalled();
      expect(err).toBeTruthy();
    }
  });

  it('should check if get wallet data is not valid is throwing error handelFetchWalletTxns', async () => {
    const spy = vi.spyOn(log, 'error');
    const testWalletInfo = Object.assign({}, walletInfo);
    delete (testWalletInfo as any).result.balance;
    try {
      const post = vi
        .fn()
        .mockResolvedValueOnce({
          data: listtransaction,
        })
        .mockResolvedValueOnce({
          data: testWalletInfo,
        });
      mockAxios(post);
      const test = await service.handelFetchWalletTxns(1, 0);
    } catch (err) {
      expect(spy).toHaveBeenCalled();
      expect(err).toBeTruthy();
    }
  });

  describe('estimateSendFee', () => {
    let getStateSpy;

    beforeEach(() => {
      getStateSpy = vi.spyOn(store, 'getState').mockReturnValue({
        app: {
          rpcConfig: {
            rpcuser: 'testuser',
            rpcpassword: 'testpassword',
            rpcconnect: '127.0.0.1',
            regtest: { rpcport: 19554 },
          },
          activeNetwork: 'regtest',
        },
      } as any);
    });

    afterEach(() => {
      getStateSpy.mockRestore();
      vi.restoreAllMocks();
    });

    it('should estimate fee with subtractFeeFromOutputs=[] for partial-balance sends', async () => {
      const post = vi.fn().mockImplementation((_url, body) => {
        if (body.method === 'getbalance') {
          return Promise.resolve({ data: getBalance });
        }
        return Promise.resolve({
          data: {
            result: {
              psbt: 'cHNidP8=',
              fee: 0.00002218,
              changepos: 1,
            },
            error: null,
            id: 'test',
          },
        });
      });
      mockAxios(post);
      const amount = new BigNumber(1);
      const fee = await service.estimateSendFee('df1qrecipient', amount, false);
      expect(fee).toEqual(new BigNumber(0.00002218));
      expect(post).toHaveBeenCalledWith(
        '/',
        expect.objectContaining({
          method: 'walletcreatefundedpsbt',
          params: [
            [],
            [{ df1qrecipient: '1.00000000' }],
            0,
            { subtractFeeFromOutputs: [] },
          ],
        })
      );
    });

    it('should estimate fee with subtractFeeFromOutputs=[0] for full-balance sends', async () => {
      const post = vi.fn().mockImplementation((_url, body) => {
        if (body.method === 'getbalance') {
          return Promise.resolve({ data: getBalance });
        }
        return Promise.resolve({
          data: {
            result: {
              psbt: 'cHNidP8=',
              fee: 0.00002218,
              changepos: -1,
            },
            error: null,
            id: 'test',
          },
        });
      });
      mockAxios(post);
      const amount = new BigNumber(49.9);
      const fee = await service.estimateSendFee('df1qrecipient', amount, true);
      expect(fee).toEqual(new BigNumber(0.00002218));
      expect(post).toHaveBeenCalledWith(
        '/',
        expect.objectContaining({
          method: 'walletcreatefundedpsbt',
          params: [
            [],
            [{ df1qrecipient: '49.90000000' }],
            0,
            { subtractFeeFromOutputs: [0] },
          ],
        })
      );
    });

    it('should return null when amount exceeds regular UTXO DFI balance', async () => {
      const post = vi.fn().mockImplementation((_url, body) => {
        if (body.method === 'getbalance') {
          return Promise.resolve({ data: getBalance });
        }
        return Promise.reject(new Error('should not be called'));
      });
      mockAxios(post);
      const amount = new BigNumber(50.9);
      const fee = await service.estimateSendFee('df1qrecipient', amount, true);
      expect(fee).toBeNull();
      expect(post).not.toHaveBeenCalledWith(
        '/',
        expect.objectContaining({ method: 'walletcreatefundedpsbt' })
      );
    });

    it('should return null and log error when RPC fails', async () => {
      const spy = vi.spyOn(log, 'error');
      const post = vi.fn().mockImplementation((_url, body) => {
        if (body.method === 'getbalance') {
          return Promise.resolve({ data: getBalance });
        }
        return Promise.reject(new Error('Insufficient funds'));
      });
      mockAxios(post);
      const fee = await service.estimateSendFee(
        'df1qrecipient',
        new BigNumber(1),
        false
      );
      expect(fee).toBeNull();
      expect(spy).toHaveBeenCalled();
    });
  });
});
